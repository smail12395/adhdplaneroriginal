import mongoose from "mongoose";

const inboxItemSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    clientId: { type: String, default: null },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    notes: { type: String, default: "", maxlength: 2000 },
    status: {
      type: String,
      enum: ["inbox", "processed"],
      default: "inbox"
    },
    priority: {
      type: String,
      enum: ["low", "medium", "high"],
      default: "medium"
    },
    category: { type: String, trim: true, maxlength: 80 },
    estimatedMinutes: { type: Number, min: 1, max: 1440, default: null },
    dueDate: { type: Date, default: null },
    processedAt: { type: Date, default: null },
    convertedTaskId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Task",
      default: null
    }
  },
  { timestamps: true }
);

inboxItemSchema.index({ userId: 1, status: 1, updatedAt: -1 });

inboxItemSchema.index({ userId: 1, clientId: 1 }, { unique: true, partialFilterExpression: { clientId: { $type: "string" } } });

export const InboxItem = mongoose.model("InboxItem", inboxItemSchema);
