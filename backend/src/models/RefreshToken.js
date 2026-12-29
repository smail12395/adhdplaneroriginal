import mongoose from "mongoose";

const refreshTokenSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    tokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date },
    sessionOriginAt: { type: Date, required: true }
  },
  { timestamps: true }
);

// TTL index: MongoDB automatically removes expired refresh-token documents.
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Find active (non-revoked, not expired) tokens for a user quickly.
refreshTokenSchema.index({ userId: 1, revokedAt: 1, expiresAt: 1 });

export const RefreshToken = mongoose.model("RefreshToken", refreshTokenSchema);
