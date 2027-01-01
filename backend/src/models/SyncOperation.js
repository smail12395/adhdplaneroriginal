import mongoose from "mongoose";

/**
 * Idempotency record for sync operations. A retried operation returns the
 * original result instead of applying the write twice.
 */
const syncOperationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    operationId: { type: String, required: true, maxlength: 200 },
    result: { type: mongoose.Schema.Types.Mixed, default: null }
  },
  { timestamps: true }
);

syncOperationSchema.index({ userId: 1, operationId: 1 }, { unique: true });
syncOperationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 604800 });

export const SyncOperation = mongoose.model("SyncOperation", syncOperationSchema);