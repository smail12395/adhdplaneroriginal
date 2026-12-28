import mongoose from "mongoose";

const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  taskId: { type: mongoose.Schema.Types.ObjectId, ref: "Task", default: null },
  startedAt: { type: Date, required: true },
  endedAt: { type: Date, required: true },
  durationSeconds: { type: Number, required: true, min: 1, max: 86400 },
  outcome: { type: String, enum: ["completed", "stopped"], required: true }
}, { timestamps: true });
schema.index({ userId: 1, endedAt: -1 });
export const FocusSession = mongoose.model("FocusSession", schema);
