import crypto from "node:crypto";
import { env } from "../config/env.js";
import { DesktopOAuthFlow } from "../models/DesktopOAuthFlow.js";
import { DesktopHandoff } from "../models/DesktopHandoff.js";
import { authService } from "./authService.js";

const FLOW_TTL_MS = 10 * 60 * 1000;
const HANDOFF_TTL_MS = 60 * 1000;

function base64url(buffer) {
  return buffer.toString("base64url");
}

function sha256Base64Url(value) {
  return crypto.createHash("sha256").update(value).digest("base64url");
}

function challenge(verifier) {
  return sha256Base64Url(verifier);
}

function pickGoogleError(value) {
  const pick = (item) => ({
    error: typeof item.error === "string" ? item.error : undefined,
    error_description: typeof item.error_description === "string" ? item.error_description : undefined,
    error_uri: typeof item.error_uri === "string" ? item.error_uri : undefined
  });

  if (Array.isArray(value)) {
    const first = value.find((item) => item && typeof item === "object");
    return first ? pick(first) : null;
  }

  if (value && typeof value === "object" && ("error" in value || "error_description" in value)) {
    return pick(value);
  }

  return null;
}

function describeGoogleError(error) {
  const candidates = [error?.errors, error?.data, error?.response?.data, error?.error];
  for (const candidate of candidates) {
    const described = pickGoogleError(candidate);
    if (described) return described;
  }
  return null;
}

function badRequest(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

function unavailable() {
  const error = new Error("Google OAuth configuration is incomplete");
  error.statusCode = 503;
  return error;
}

const DESKTOP_CALLBACK_PATH = "/api/v1/auth/google/desktop-callback";

/**
 * The desktop flow must not reuse the web callback: that callback has no PKCE
 * verifier and would reject the desktop authorization code. Resolve a dedicated
 * desktop callback on the API host that received the desktop-start request, so
 * h9b2 and gfiz each get their own redirect URI. An explicit
 * GOOGLE_DESKTOP_REDIRECT_URI wins (useful for custom domains).
 */
export function resolveGoogleDesktopRedirectUri({
  requestHost,
  nodeEnv = env.nodeEnv,
  override = env.googleDesktopRedirectUri,
  webRedirectUri = env.googleRedirectUri
} = {}) {
  if (override) return override;

  const host = String(requestHost || "").trim().replace(/[\s/\\]/g, "");
  if (host) {
    const protocol = nodeEnv === "production" ? "https" : "http";
    return `${protocol}://${host}${DESKTOP_CALLBACK_PATH}`;
  }

  try {
    const url = new URL(webRedirectUri);
    url.pathname = DESKTOP_CALLBACK_PATH;
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch {
    return "";
  }
}

function assertState(state) {
  if (typeof state !== "string" || !/^[A-Za-z0-9_-]{43,128}$/.test(state)) {
    throw badRequest("Invalid state");
  }
  return state;
}

function assertVerifier(verifier) {
  if (typeof verifier !== "string" || !/^[A-Za-z0-9_-]{43,128}$/.test(verifier)) {
    throw badRequest("Invalid code verifier");
  }
  return verifier;
}

function assertDesktopCallback(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw badRequest("Invalid desktop callback");
  }
  if (url.protocol !== "http:") throw badRequest("Desktop callback must use http");
  if (!["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)) {
    throw badRequest("Desktop callback must be a loopback address");
  }
  if (url.pathname !== "/callback") throw badRequest("Desktop callback path must be /callback");
  if (url.search || url.hash) throw badRequest("Desktop callback must not contain a query or fragment");
  const port = Number(url.port);
  if (!port || port < 1 || port > 65535) throw badRequest("Invalid desktop callback port");
  return url.toString();
}

/**
 * Start a desktop OAuth flow. The desktop holds the PKCE verifier and state;
 * the backend persists them (hashed state, verifier server-side) so the flow
 * survives Vercel serverless invocations. The browser never sees the verifier.
 */
export async function startDesktopFlow({ state, codeVerifier, desktopCallback, requestHost }) {
  assertState(state);
  assertVerifier(codeVerifier);
  const callback = assertDesktopCallback(desktopCallback);
  const redirectUri = resolveGoogleDesktopRedirectUri({ requestHost });
  if (!env.googleClientId || !env.googleClientSecret || !redirectUri) {
    throw unavailable();
  }

  await DesktopOAuthFlow.create({
    stateHash: sha256Base64Url(state),
    codeVerifier,
    desktopCallback: callback,
    redirectUri,
    expiresAt: new Date(Date.now() + FLOW_TTL_MS)
  });

  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", env.googleClientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  url.searchParams.set("code_challenge", challenge(codeVerifier));
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("access_type", "online");
  url.searchParams.set("prompt", "select_account");
  return url.toString();
}

/**
 * Validate and consume the OAuth flow exactly once, complete the Google code
 * exchange, find/create the existing or new user, and mint a single-use
 * handoff for the desktop loopback. No tokens are placed in the handoff.
 */
export async function completeDesktopFlow({ code, state, requestHost }) {
  assertState(state);
  if (typeof code !== "string" || !code) throw badRequest("Missing authorization code");

  const flow = await DesktopOAuthFlow.findOneAndUpdate(
    {
      stateHash: sha256Base64Url(state),
      usedAt: null,
      expiresAt: { $gt: new Date() }
    },
    { $set: { usedAt: new Date() } },
    { new: true }
  ).lean();

  if (!flow) throw badRequest("Invalid or expired OAuth state");
  const hasVerifier = typeof flow.codeVerifier === "string" && /^[A-Za-z0-9_-]{43,128}$/.test(flow.codeVerifier);
  if (!hasVerifier) {
    const error = badRequest("Invalid or expired OAuth state");
    error.flowHasVerifier = false;
    throw error;
  }

  const redirectUri = flow.redirectUri || resolveGoogleDesktopRedirectUri({ requestHost });
  let profile;
  try {
    profile = await authService.exchangeGoogleCode(code, flow.codeVerifier, {
      createSession: false,
      redirectUri
    });
  } catch (error) {
    // Keep the exchange diagnostics free of the authorization code, PKCE
    // verifier, and tokens; the redirect URI and Google error are enough to
    // tell a stale deployment, a URI mismatch, or a verifier problem apart.
    error.redirectUri = redirectUri;
    error.googleError = describeGoogleError(error);
    error.flowHasVerifier = hasVerifier;
    throw error;
  }
  const user = await authService.findOrCreateGoogleUser(profile, { issueSession: false });

  const handoff = base64url(crypto.randomBytes(32));
  await DesktopHandoff.create({
    handoffHash: sha256Base64Url(handoff),
    userId: user._id || user.id,
    expiresAt: new Date(Date.now() + HANDOFF_TTL_MS)
  });

  return { callback: flow.desktopCallback, handoff };
}

/** Atomically consume a handoff; returns the userId or null. */
export async function consumeDesktopHandoff(handoff) {
  if (typeof handoff !== "string" || !handoff) return null;
  const record = await DesktopHandoff.findOneAndUpdate(
    {
      handoffHash: sha256Base64Url(handoff),
      usedAt: null,
      expiresAt: { $gt: new Date() }
    },
    { $set: { usedAt: new Date() } },
    { new: true }
  ).lean();
  return record ? record.userId : null;
}