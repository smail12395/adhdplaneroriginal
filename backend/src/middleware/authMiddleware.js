import jwt from "jsonwebtoken";
import { User } from "../models/User.js";
import { env } from "../config/env.js";

/**
 * Authentication middleware for protected routes.
 * Reads a Bearer access token, verifies it, loads the active user and
 * attaches it to req.user (password hash excluded).
 */
export async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || "";
    if (!authHeader.startsWith("Bearer ")) {
      const error = new Error("Access token is required");
      error.statusCode = 401;
      throw error;
    }

    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, env.jwtAccessSecret);

    const user = await User.findById(decoded.sub);
    if (!user || !user.isActive) {
      const error = new Error("Invalid or inactive session");
      error.statusCode = 401;
      throw error;
    }

    req.user = user.toJSON();
    next();
  } catch (error) {
    if (error.name === "TokenExpiredError") {
      error.statusCode = 401;
      error.message = "Access token expired";
    } else if (error.name === "JsonWebTokenError") {
      error.statusCode = 401;
      error.message = "Invalid access token";
    }
    next(error);
  }
}

export const authMiddleware = { authenticate };
