import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  task: { type: mongoose.Schema.Types.ObjectId, ref: "Task", default: undefined },
  type: { type: String, required: true },
  title: { type: String, required: true },
  message: { type: String, required: true },
  localDate: { type: String, required: true },
  readAt: { type: Date, default: null }
}, { timestamps: true });

notificationSchema.index(
  { user: 1, task: 1, localDate: 1, type: 1 },
  { unique: true, partialFilterExpression: { task: { $type: "objectId" } } }
);
notificationSchema.index({ user: 1, readAt: 1, createdAt: -1 });
notificationSchema.index({ user: 1, localDate: 1, type: 1 });

export const Notification = mongoose.model("Notification", notificationSchema);
