import mongoose from "mongoose";

/**
 * One row per desktop OAuth authorization attempt.
 *
 * Vercel serverless functions are not guaranteed to retain process memory, so
 * the PKCE verifier and the loopback callback live here instead of a Map.
 * Only hashes of the public state are indexed; the code verifier is
 * server-side and never leaves the backend.
 */
const desktopOAuthFlowSchema = new mongoose.Schema(
  {
    stateHash: { type: String, required: true, unique: true },
    codeVerifier: { type: String, required: true },
    desktopCallback: { type: String, required: true },
    redirectUri: { type: String, required: false },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null }
  },
  { timestamps: true }
);

desktopOAuthFlowSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const DesktopOAuthFlow = mongoose.model("DesktopOAuthFlow", desktopOAuthFlowSchema);