import mongoose from "mongoose";

/**
 * Short-lived, single-use handoff from the browser back to the desktop app.
 *
 * The handoff value itself is stored hashed. Consuming it is an atomic
 * findOneAndUpdate so two concurrent deliveries cannot both exchange it.
 * No tokens are stored in this document: a fresh session is issued only when
 * the desktop presents the consumed handoff.
 */
const desktopHandoffSchema = new mongoose.Schema(
  {
    handoffHash: { type: String, required: true, unique: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null }
  },
  { timestamps: true }
);

desktopHandoffSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const DesktopHandoff = mongoose.model("DesktopHandoff", desktopHandoffSchema);