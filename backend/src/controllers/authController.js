import { authService } from "../services/authService.js";
import { setCsrfCookie } from "../middleware/csrfMiddleware.js";
import { env } from "../config/env.js";
import {
  registerSchema,
  loginSchema,
  refreshSchema,
  logoutSchema,
  googleSchema
} from "@adhd-planner/core";

export function setAuthCookies(res, refreshToken) {
  const isProduction = env.nodeEnv === "production";
  res.cookie("refreshToken", refreshToken, {
    httpOnly: true,
    sameSite: isProduction ? "none" : "lax",
    secure: isProduction,
    path: "/api/v1/auth"
  });
  setCsrfCookie(res);
}

function sendTokenResponse(res, statusCode, { user, accessToken, refreshToken }) {
  setAuthCookies(res, refreshToken);
  res.status(statusCode).json({
    data: {
      user,
      accessToken,
      refreshToken
    }
  });
}

export const authController = {
  async register(req, res, next) {
    try {
      const { name, email, password } = registerSchema.parse(req.body || {});
      const result = await authService.register({ name, email, password });
      sendTokenResponse(res, 201, result);
    } catch (error) {
      next(error);
    }
  },

  async login(req, res, next) {
    try {
      const { email, password } = loginSchema.parse(req.body || {});
      const result = await authService.login({ email, password });
      sendTokenResponse(res, 200, result);
    } catch (error) {
      next(error);
    }
  },

  async refresh(req, res, next) {
    try {
      // Support refresh token from Bearer header, cookie, or body so both
      // browser (HttpOnly cookie) and native clients (Bearer header) work.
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
      sendTokenResponse(res, 200, result);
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
      const isProduction = env.nodeEnv === "production";
      const clearCookieOpts = {
        path: "/api/v1/auth",
        sameSite: isProduction ? "none" : "lax",
        secure: isProduction
      };
      res.clearCookie("refreshToken", clearCookieOpts);
      res.clearCookie("csrfToken", { ...clearCookieOpts, path: "/" });
      res.clearCookie("csrfToken", { ...clearCookieOpts, path: "/api/v1" });
      res.json({ data: { message: "Logged out" } });
    } catch (error) {
      next(error);
    }
  },

  async logoutAll(req, res, next) {
    try {
      await authService.logoutAll(req.user._id);
      const isProduction = env.nodeEnv === "production";
      const clearCookieOpts = {
        path: "/api/v1/auth",
        sameSite: isProduction ? "none" : "lax",
        secure: isProduction
      };
      res.clearCookie("refreshToken", clearCookieOpts);
      res.clearCookie("csrfToken", { ...clearCookieOpts, path: "/" });
      res.clearCookie("csrfToken", { ...clearCookieOpts, path: "/api/v1" });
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
      sendTokenResponse(res, 200, result);
    } catch (error) {
      next(error);
    }
  }
};