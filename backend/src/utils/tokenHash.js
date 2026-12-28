import crypto from "node:crypto";

export function hashRefreshToken(token, secret) {
  if (!token || !secret) {
    throw new Error("Refresh token and secret are required");
  }

  return crypto
    .createHmac("sha256", secret)
    .update(token)
    .digest("hex");
}
