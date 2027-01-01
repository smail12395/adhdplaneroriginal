import test from "node:test";
import assert from "node:assert/strict";

process.env.NODE_ENV = "production";
process.env.JWT_ACCESS_SECRET = "test-access-secret";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret";
process.env.GOOGLE_CLIENT_ID = "test-client-id";
process.env.GOOGLE_CLIENT_SECRET = "test-client-secret";
process.env.GOOGLE_REDIRECT_URI = "http://localhost:4000/api/v1/auth/google/callback";
process.env.CLIENT_ORIGIN = "http://localhost:5173";
process.env.FRONTEND_URL = "http://localhost:5173";

const { startDesktopFlow, completeDesktopFlow } = await import("./desktopOAuth.js");
const { DesktopOAuthFlow } = await import("../models/DesktopOAuthFlow.js");
const { DesktopHandoff } = await import("../models/DesktopHandoff.js");
const { authService } = await import("./authService.js");

const state = "s".repeat(43);
const codeVerifier = "v".repeat(43);
const desktopRedirectUri = "https://adhdplaneroriginal-h9b2.vercel.app/api/v1/auth/google/desktop-callback";
const loopbackCallback = "http://127.0.0.1:43117/callback";

test("desktop callback rejects flows without a stored verifier", async (t) => {
  t.mock.method(DesktopOAuthFlow, "create", async (flow) => flow);
  const flow = {
    _id: "flow4",
    desktopCallback: loopbackCallback
  };
  t.mock.method(DesktopOAuthFlow, "findOneAndUpdate", () => ({
    lean: async () => flow
  }));

  await assert.rejects(
    () => completeDesktopFlow({ code: "google-code", state, requestHost: "adhdplaneroriginal-h9b2.vercel.app" }),
    (error) => {
      assert.equal(error.message, "Invalid or expired OAuth state");
      assert.equal(error.flowHasVerifier, false);
      return true;
    }
  );
});

test("desktop flow stores its redirect URI and exchanges the code with it", async (t) => {
  let createdFlow;
  t.mock.method(DesktopOAuthFlow, "create", async (flow) => {
    createdFlow = flow;
    return flow;
  });

  const authorizationUrl = await startDesktopFlow({
    state,
    codeVerifier,
    desktopCallback: loopbackCallback,
    requestHost: "adhdplaneroriginal-h9b2.vercel.app"
  });

  const authorization = new URL(authorizationUrl);
  assert.equal(
    authorization.searchParams.get("redirect_uri"),
    desktopRedirectUri
  );
  assert.equal(authorization.searchParams.get("code_challenge_method"), "S256");
  assert.equal(createdFlow.redirectUri, desktopRedirectUri);
  assert.equal(createdFlow.desktopCallback, loopbackCallback);

  const flow = {
    _id: "flow1",
    codeVerifier,
    desktopCallback: loopbackCallback,
    redirectUri: desktopRedirectUri
  };
  t.mock.method(DesktopOAuthFlow, "findOneAndUpdate", () => ({
    lean: async () => flow
  }));

  const exchangeCalls = [];
  t.mock.method(authService, "exchangeGoogleCode", async (...args) => {
    exchangeCalls.push(args);
    return {
      sub: "google-desktop-test",
      email: "desktop-test@example.com",
      name: "Desktop Test",
      email_verified: true,
      picture: null
    };
  });
  t.mock.method(authService, "findOrCreateGoogleUser", async () => ({ _id: "user1" }));
  t.mock.method(DesktopHandoff, "create", async () => ({}));

  const completed = await completeDesktopFlow({
    code: "google-code",
    state,
    requestHost: "ignored.example.com"
  });

  assert.equal(exchangeCalls.length, 1);
  assert.equal(exchangeCalls[0][0], "google-code");
  assert.equal(exchangeCalls[0][1], codeVerifier);
  assert.equal(exchangeCalls[0][2].createSession, false);
  assert.equal(exchangeCalls[0][2].redirectUri, desktopRedirectUri);
  assert.equal(completed.callback, loopbackCallback);
  assert.ok(completed.handoff);
});

test("desktop exchange failure carries the redirect URI and Google error", async (t) => {
  t.mock.method(DesktopOAuthFlow, "create", async (flow) => flow);
  const flow = {
    _id: "flow3",
    codeVerifier,
    desktopCallback: loopbackCallback,
    redirectUri: desktopRedirectUri
  };
  t.mock.method(DesktopOAuthFlow, "findOneAndUpdate", () => ({
    lean: async () => flow
  }));

  const googleError = Object.assign(new Error("invalid_grant"), {
    errors: [{
      error: "invalid_grant",
      error_description: "Bad Request",
      error_uri: "https://developers.google.com/identity/protocols/oauth2/errorCodes#invalid_grant"
    }]
  });
  t.mock.method(authService, "exchangeGoogleCode", async () => {
    throw googleError;
  });

  await assert.rejects(
    () => completeDesktopFlow({ code: "google-code", state, requestHost: "ignored.example.com" }),
    (error) => {
      assert.equal(error.redirectUri, desktopRedirectUri);
      assert.equal(error.flowHasVerifier, true);
      assert.deepEqual(error.googleError, {
        error: "invalid_grant",
        error_description: "Bad Request",
        error_uri: "https://developers.google.com/identity/protocols/oauth2/errorCodes#invalid_grant"
      });
      return true;
    }
  );
});

test("desktop callback falls back to the request host for flows without a stored URI", async (t) => {
  t.mock.method(DesktopOAuthFlow, "create", async (flow) => flow);
  const flow = {
    _id: "flow2",
    codeVerifier,
    desktopCallback: loopbackCallback
  };
  t.mock.method(DesktopOAuthFlow, "findOneAndUpdate", () => ({
    lean: async () => flow
  }));

  const exchangeCalls = [];
  t.mock.method(authService, "exchangeGoogleCode", async (...args) => {
    exchangeCalls.push(args);
    return {
      sub: "google-desktop-legacy",
      email: "legacy@example.com",
      name: "Legacy Desktop",
      email_verified: true,
      picture: null
    };
  });
  t.mock.method(authService, "findOrCreateGoogleUser", async () => ({ _id: "user2" }));
  t.mock.method(DesktopHandoff, "create", async () => ({}));

  await completeDesktopFlow({
    code: "google-code-2",
    state,
    requestHost: "adhdplaneroriginal-h9b2.vercel.app"
  });

  assert.equal(exchangeCalls.length, 1);
  assert.equal(
    exchangeCalls[0][2].redirectUri,
    "https://adhdplaneroriginal-h9b2.vercel.app/api/v1/auth/google/desktop-callback"
  );
});