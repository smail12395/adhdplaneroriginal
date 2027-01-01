import jwt from "jsonwebtoken";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { User } from "../models/User.js";
import { RefreshToken } from "../models/RefreshToken.js";
import { env } from "../config/env.js";
import { OAuth2Client } from "google-auth-library";
import { hashRefreshToken } from "../utils/tokenHash.js";

const oauth2Client = new OAuth2Client(env.googleClientId || undefined);

function getGoogleRedirectUri() {
  try {
    const parsed = new URL(env.googleRedirectUri);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    // Fall back to the local callback in development.
  }

  return env.nodeEnv === "production"
    ? ""
    : "http://localhost:4000/api/v1/auth/google/callback";
}

function getGoogleOAuthClient(redirectUri = getGoogleRedirectUri()) {
  if (!env.googleClientId || !env.googleClientSecret || !redirectUri) {
    const error = new Error("Google OAuth configuration is incomplete");
    error.statusCode = 503;
    throw error;
  }
  return new OAuth2Client(
    env.googleClientId,
    env.googleClientSecret,
    redirectUri
  );
}

/**
 * Parse a duration string like "15m", "7d", "1h", "30s" into milliseconds.
 */
function parseMs(value) {
  const match = String(value).match(/^(\d+)(ms|s|m|h|d)$/);
  if (!match) return 0;
  const [, num, unit] = match;
  const n = Number(num);
  const multipliers = { ms: 1, s: 1_000, m: 60_000, h: 3_600_000, d: 86_400_000 };
  return n * (multipliers[unit] ?? 0);
}

export { parseMs, getGoogleOAuthClient };

function signAccessToken(user) {
  return jwt.sign(
    { sub: user._id.toString(), email: user.email },
    env.jwtAccessSecret,
    { expiresIn: env.accessTokenExpiresIn }
  );
}

function signRefreshToken(user) {
  return jwt.sign({
    sub: user._id.toString(),
    jti: crypto.randomUUID()
  }, env.jwtRefreshSecret, {
    expiresIn: env.refreshTokenExpiresIn
  });
}

async function createSession(user, sessionOriginAt = new Date()) {
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  const tokenHash = hashRefreshToken(refreshToken, env.jwtRefreshSecret);

  await RefreshToken.create({
    userId: user._id,
    tokenHash,
    sessionOriginAt,
    expiresAt: new Date(Date.now() + parseMs(env.refreshTokenExpiresIn))
  });

  user.lastLoginAt = new Date();
  await user.save();

  return { accessToken, refreshToken };
}

async function issueGoogleResult(user, issueSession) {
  if (!issueSession) return user.toJSON();
  const tokens = await createSession(user);
  return { user: user.toJSON(), ...tokens };
}

export const authService = {
  getGoogleClientId() {
    return env.googleClientId || null;
  },

  getGoogleAuthorizationUrl() {
    const client = getGoogleOAuthClient();
    return client.generateAuthUrl({
      access_type: "online",
      scope: ["openid", "email", "profile"],
      prompt: "select_account",
      redirect_uri: getGoogleRedirectUri()
    });
  },

  async exchangeGoogleCode(code, codeVerifier, {
      createSession = true,
      redirectUri = null,
      client = null
    } = {}) {
    const oauthClient = client || getGoogleOAuthClient(redirectUri || undefined);
    const tokenRequest = { code };
    if (codeVerifier) {
      // google-auth-library reads the camelCase `codeVerifier` option and maps
      // it to the `code_verifier` form parameter. Passing only the snake_case
      // key was silently ignored, so Google saw a PKCE challenge without a
      // verifier and rejected the exchange with "Missing code verifier."
      tokenRequest.codeVerifier = codeVerifier;
      tokenRequest.code_verifier = codeVerifier;
    }
    const { tokens } = codeVerifier
      ? await oauthClient.getToken(tokenRequest)
      : await oauthClient.getToken(code);
    if (!tokens.id_token) {
      const error = new Error("Google did not return an ID token");
      error.statusCode = 401;
      throw error;
    }
    const profile = await authService.verifyGoogleIdToken(tokens.id_token);
    if (!createSession) return profile;
    return authService.findOrCreateGoogleUser(profile, { issueSession: createSession });
  },

  async register({ name, email, password }) {
    const normalizedEmail = String(email).trim().toLowerCase();

    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      const error = new Error("Email already registered");
      error.statusCode = 409;
      throw error;
    }

    const user = await User.create({
      name: String(name).trim(),
      email: normalizedEmail,
      passwordHash: password,
      authProviders: ["local"]
    });

    const tokens = await createSession(user);
    return { user: user.toJSON(), ...tokens };
  },

  async login({ email, password }) {
    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });

    // Always run a bcrypt comparison so a missing user does not short-circuit
    // and reveal whether the email exists (timing attack mitigation).
    const isValid = user
      ? await user.comparePassword(password)
      : await bcrypt.compare(password, "$2a$10$invalidplaceholderhashformissinguser");

    if (!user || !isValid) {
      const error = new Error("Invalid email or password");
      error.statusCode = 401;
      throw error;
    }

    if (!user.isActive) {
      const error = new Error("Account is inactive");
      error.statusCode = 403;
      throw error;
    }

    const tokens = await createSession(user);
    return { user: user.toJSON(), ...tokens };
  },
  async rotateRefreshToken(refreshToken) {
    let decoded;
    try {
      decoded = jwt.verify(refreshToken, env.jwtRefreshSecret);
    } catch {
      const error = new Error("Invalid refresh token");
      error.statusCode = 401;
      throw error;
    }

    const userId = decoded && decoded.sub ? decoded.sub : null;
    if (!userId) {
      const error = new Error("Invalid refresh token");
      error.statusCode = 401;
      throw error;
    }

    const tokenHash = hashRefreshToken(refreshToken, env.jwtRefreshSecret);
    const now = new Date();

    // Atomically revoke the presented token so concurrent refresh requests
    // cannot both rotate the same refresh token. Exactly one request wins;
    // every other concurrent request observes an already-revoked token and is
    // rejected. Presenting an already-revoked token is treated as theft and
    // revokes all of the user's sessions.
    const record = await RefreshToken.findOneAndUpdate(
      { userId, tokenHash, revokedAt: null, expiresAt: { $gte: now } },
      { revokedAt: now },
      { new: true }
    );

    if (!record) {
      await RefreshToken.updateMany({ userId, revokedAt: null }, { revokedAt: now });
      const error = new Error("Invalid refresh token");
      error.statusCode = 401;
      throw error;
    }

    // Enforce absolute session limit: the session cannot be extended beyond
    // ABSOLUTE_SESSION_EXPIRES_IN from its origin, regardless of activity.
    const absoluteLimitMs = parseMs(env.absoluteSessionExpiresIn);
    if (
      absoluteLimitMs > 0 &&
      record.sessionOriginAt &&
      now.getTime() - record.sessionOriginAt.getTime() > absoluteLimitMs
    ) {
      await RefreshToken.updateMany({ userId, revokedAt: null }, { revokedAt: now });
      const error = new Error("Session has expired");
      error.statusCode = 401;
      throw error;
    }

    const user = await User.findById(userId);
    if (!user || !user.isActive) {
      const error = new Error("Invalid refresh token");
      error.statusCode = 401;
      throw error;
    }

    const tokens = await createSession(user, record.sessionOriginAt);
    return { user: user.toJSON(), ...tokens };
  },

  async logout(refreshToken) {
    if (refreshToken) {
      const tokenHash = hashRefreshToken(refreshToken, env.jwtRefreshSecret);
      await RefreshToken.updateMany({ tokenHash }, { revokedAt: new Date() });
    }
  },

  async logoutAll(userId) {
    await RefreshToken.updateMany({ userId, revokedAt: null }, { revokedAt: new Date() });
  },

  async startSession(user) {
    return createSession(user);
  },

  async verifyGoogleIdToken(idToken) {
    const ticket = await oauth2Client.verifyIdToken({
      idToken,
      audience: env.googleClientId
    });
    const payload = ticket.getPayload();
    if (!payload) {
      const error = new Error("Invalid Google ID token");
      error.statusCode = 401;
      throw error;
    }
    return payload;
  },

  async findOrCreateGoogleUser(googleProfile, { issueSession = true } = {}) {
    const { sub: googleId, email, name, picture } = googleProfile;
    const normalizedEmail = String(email).trim().toLowerCase();

    let user = await User.findOne({ googleId });
    if (user) {
      if (!user.isActive) {
        const error = new Error("Account is inactive");
        error.statusCode = 403;
        throw error;
      }
      return issueGoogleResult(user, issueSession);
    }

    user = await User.findOne({ email: normalizedEmail });
    if (user) {
      if (!googleProfile.email_verified) {
        const error = new Error("Google email address is not verified");
        error.statusCode = 403;
        throw error;
      }
      // Link Google to an existing account only after Google proved email
      // ownership (email_verified). Merge the providers.
      if (user.authProviders && !user.authProviders.includes("google")) {
        user.authProviders = [...user.authProviders, "google"];
      } else if (!user.authProviders || user.authProviders.length === 0) {
        user.authProviders = ["google"];
      }
      user.googleId = googleId;
      if (picture && !user.avatar) user.avatar = picture;
      user.emailVerified = user.emailVerified || googleProfile.email_verified;
      await user.save();
      return issueGoogleResult(user, issueSession);
    }

    user = await User.create({
      name: name || "",
      email: normalizedEmail,
      googleId,
      avatar: picture || undefined,
      authProviders: ["google"],
      emailVerified: !!googleProfile.email_verified
    });
    const tokens = await createSession(user);
    return { user: user.toJSON(), ...tokens };
  }
};