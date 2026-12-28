import crypto from "node:crypto";
import { env } from "../config/env.js";

export function setCsrfCookie(res) {
  const token = crypto.randomBytes(32).toString("hex");
  res.clearCookie("csrfToken", { path: "/api/v1" });
  const isProduction = env.nodeEnv === "production";
  res.cookie("csrfToken", token, {
    httpOnly: false,
    sameSite: isProduction ? "none" : "lax",
    secure: isProduction,
    path: "/"
  });
  return token;
}

export function requireCsrf(req, res, next) {
  if (!req.cookies?.refreshToken) return next();

  const cookieToken = req.cookies.csrfToken;
  const headerToken = req.get("x-csrf-token");
  if (
    !cookieToken ||
    !headerToken ||
    cookieToken.length !== headerToken.length
  ) {
    const error = new Error("Invalid CSRF token");
    error.statusCode = 403;
    return next(error);
  }

  const cookieBuffer = Buffer.from(cookieToken);
  const headerBuffer = Buffer.from(headerToken);
  if (!crypto.timingSafeEqual(cookieBuffer, headerBuffer)) {
    const error = new Error("Invalid CSRF token");
    error.statusCode = 403;
    return next(error);
  }

  next();
}
