import * as desktopOAuth from "../services/desktopOAuth.js";
import { authService, parseMs } from "../services/authService.js";
import { User } from "../models/User.js";
import { setCsrfCookie } from "../middleware/csrfMiddleware.js";
import { env } from "../config/env.js";
import {
  registerSchema,
  loginSchema,
  refreshSchema,
  logoutSchema,
  googleSchema
} from "@adhd-planner/core";

/**
 * Cookie options for the HttpOnly refresh token. Native clients ignore the
 * cookie and carry the refresh token in the Authorization header or request
 * body instead; the cookie exists for browser clients.
 */
function getCookieOptions() {
  const isProduction = env.nodeEnv === "production";
  const maxAge = parseMs(env.refreshTokenExpiresIn);
  return {
    httpOnly: true,
    sameSite: isProduction ? "none" : "lax",
    secure: isProduction,
    path: "/api/v1/auth",
    maxAge
  };
}

/**
 * Browsers receive the refresh token exclusively through an HttpOnly cookie
 * and must never read it from JavaScript. Native clients (Windows .exe,
 * Android .apk) cannot rely on browser cookies, so they receive the refresh
 * token in the JSON body and store it in platform-protected storage.
 * Default to the browser strategy; clients opt in with `X-Client-Type: native`.
 */
function isNativeClient(req) {
  return String(req.get("x-client-type") || "").toLowerCase() === "native";
}

export function setAuthCookies(res, refreshToken) {
  res.cookie("refreshToken", refreshToken, getCookieOptions());
  setCsrfCookie(res);
}

function sendTokenResponse(res, statusCode, { user, accessToken, refreshToken }, req) {
  const includeRefreshTokenInBody = isNativeClient(req);
  if (!includeRefreshTokenInBody) {
    setAuthCookies(res, refreshToken);
  }
  res.status(statusCode).json({
    data: {
      user,
      accessToken,
      ...(includeRefreshTokenInBody ? { refreshToken } : {})
    }
  });
}

export const authController = {
  async register(req, res, next) {
    try {
      const { name, email, password } = registerSchema.parse(req.body || {});
      const result = await authService.register({ name, email, password });
      sendTokenResponse(res, 201, result, req);
    } catch (error) {
      next(error);
    }
  },

  async login(req, res, next) {
    try {
      const { email, password } = loginSchema.parse(req.body || {});
      const result = await authService.login({ email, password });
      sendTokenResponse(res, 200, result, req);
    } catch (error) {
      next(error);
    }
  },

  async refresh(req, res, next) {
    try {
      // Browser clients present the HttpOnly refresh cookie automatically.
      // Native clients send the refresh token from platform storage in the
      // Authorization header or request body with X-Client-Type: native.
      let refreshToken =
        req.headers.authorization?.startsWith("Bearer ") &&
        req.headers.authorization.split(" ")[1];
      if (!refreshToken) refreshToken = req.cookies?.refreshToken;
      if (!refreshToken) refreshToken = req.body?.refreshToken;

      if (!refreshToken) {
        const error = new Error("Refresh token is required");
        error.statusCode = 401;
        throw error;
      }

      refreshSchema.parse({ refreshToken });
      const result = await authService.rotateRefreshToken(refreshToken);
      sendTokenResponse(res, 200, result, req);
    } catch (error) {
      next(error);
    }
  },

  async logout(req, res, next) {
    try {
      const providedRefreshToken =
        req.cookies?.refreshToken || req.body?.refreshToken || req.headers.authorization?.split(" ")[1];
      const { refreshToken } = logoutSchema.parse({
        refreshToken: providedRefreshToken
      });
      await authService.logout(refreshToken);
      res.clearCookie("refreshToken", getCookieOptions());
      res.clearCookie("csrfToken", { ...getCookieOptions(), path: "/" });
      res.clearCookie("csrfToken", { ...getCookieOptions(), path: "/api/v1" });
      res.json({ data: { message: "Logged out" } });
    } catch (error) {
      next(error);
    }
  },

  async logoutAll(req, res, next) {
    try {
      await authService.logoutAll(req.user._id);
      res.clearCookie("refreshToken", getCookieOptions());
      res.clearCookie("csrfToken", { ...getCookieOptions(), path: "/" });
      res.clearCookie("csrfToken", { ...getCookieOptions(), path: "/api/v1" });
      res.json({ data: { message: "Logged out from all sessions" } });
    } catch (error) {
      next(error);
    }
  },

  async me(req, res, next) {
    try {
      res.json({ data: { user: req.user } });
    } catch (error) {
      next(error);
    }
  },

  async googleConfig(req, res, next) {
    try {
      res.json({
        data: { clientId: authService.getGoogleClientId() }
      });
    } catch (error) {
      next(error);
    }
  },

  async googleStart(req, res, next) {
    try {
      res.redirect(authService.getGoogleAuthorizationUrl());
    } catch (error) {
      next(error);
    }
  },

  async googleCallback(req, res, next) {
    try {
      const code = String(req.query.code || "");
      if (!code) {
        const error = new Error("Google authorization code is required");
        error.statusCode = 400;
        throw error;
      }
      const result = await authService.exchangeGoogleCode(code);
      setAuthCookies(res, result.refreshToken);
      res.redirect(`${env.frontendUrl}/login?google=success`);
    } catch (error) {
      next(error);
    }
  },

  async google(req, res, next) {
    try {
      const { idToken } = googleSchema.parse(req.body || {});
      const profile = await authService.verifyGoogleIdToken(idToken);
      const result = await authService.findOrCreateGoogleUser(profile);
      sendTokenResponse(res, 200, result, req);
    } catch (error) {
      next(error);
    }
  },

  async googleDesktopStart(req, res, next) {
    try {
      const { state, codeVerifier, desktopCallback } = req.body || {};
      const authorizationUrl = await desktopOAuth.startDesktopFlow({
        state,
        codeVerifier,
        desktopCallback,
        requestHost: req.headers["x-forwarded-host"] || req.headers.host
      });
      res.json({ data: { authorizationUrl } });
    } catch (error) {
      next(error);
    }
  },

  async googleDesktopCallback(req, res, next) {
    try {
      const { code, state } = req.query;
      const { callback, handoff } = await desktopOAuth.completeDesktopFlow({
        code,
        state,
        requestHost: req.headers["x-forwarded-host"] || req.headers.host
      });
      res.redirect(`${callback}?handoff=${encodeURIComponent(handoff)}`);
    } catch (error) {
      if (error.googleError || error.redirectUri) {
        console.error(JSON.stringify({
          timestamp: new Date().toISOString(),
          requestId: req.requestId,
          event: "desktop-oauth-callback-failed",
          route: "/api/v1/auth/google/desktop-callback",
          redirectUri: error.redirectUri || null,
          googleError: error.googleError || null
        }));
        return res.status(500).json({
          error: "Internal server error",
          code: "INTERNAL_ERROR",
          requestId: req.requestId,
          details: {
            redirectUri: error.redirectUri || null,
            googleError: error.googleError || null,
            hasVerifier: error.flowHasVerifier === true ? true : error.flowHasVerifier === false ? false : null
          }
        });
      }
      next(error);
    }
  },

  async googleDesktopToken(req, res, next) {
    try {
      const { handoff } = req.body || {};
      const userId = await desktopOAuth.consumeDesktopHandoff(handoff);
      if (!userId) {
        const error = new Error("Invalid or expired handoff");
        error.statusCode = 400;
        throw error;
      }
      const user = await User.findById(userId);
      if (!user || !user.isActive) {
        const error = new Error("Invalid handoff user");
        error.statusCode = 401;
        throw error;
      }
      const tokens = await authService.startSession(user);
      res.json({ data: { user: user.toJSON(), ...tokens } });
    } catch (error) {
      next(error);
    }
  }
};