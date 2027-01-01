import mongoose from "mongoose";
import { randomTaskColor, TASK_COLOR_PATTERN } from "@adhd-planner/core";

const recurrenceSchema = new mongoose.Schema(
  {
    frequency: {
      type: String,
      enum: ["daily", "weekdays", "weekly", "selected-weekdays", "monthly", "custom"]
    },
    interval: { type: Number, min: 1, max: 365, default: 1 },
    weekdays: [{ type: Number, min: 0, max: 6 }],
    startDate: { type: Date },
    timeZone: { type: String },
    localTime: { type: String },
    endDate: { type: Date }
  },
  { _id: false }
);

const taskSchema = new mongoose.Schema({
  // Every task must belong to a specific, authenticated user.
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  color: { type: String, match: TASK_COLOR_PATTERN, default: () => randomTaskColor() },
  description: { type: String, default: "", maxlength: 2000 },
  priority: { type: String, enum: ["low", "medium", "high"], default: "medium" },
  status: {
    type: String,
    enum: ["inbox", "todo", "in-progress", "completed", "archived"],
    default: "todo"
  },
  dueDate: { type: Date, default: null },
  estimatedMinutes: { type: Number, min: 1, max: 1440, default: null },
  actualMinutes: { type: Number, min: 1, max: 1440, default: null },
  energyRequired: { type: String, enum: ["low", "medium", "high"], default: "medium" },
  category: { type: String, trim: true, maxlength: 80 },
  projectId: { type: mongoose.Schema.Types.ObjectId },
  parentTaskId: { type: mongoose.Schema.Types.ObjectId, ref: "Task", default: null },
  scheduledStart: { type: Date, default: null },
  scheduledEnd: { type: Date, default: null },
  recurrence: { type: recurrenceSchema, default: undefined },
  seriesId: { type: mongoose.Schema.Types.ObjectId, ref: "Task", default: null },
  occurrenceDate: { type: Date, default: null },
  skippedAt: { type: Date, default: null },
  completedAt: { type: Date, default: null },
  // Stable client-side identifier for offline sync. Existing documents keep
  // null and continue to be addressed by their Mongo _id.
  clientId: { type: String, default: null, maxlength: 128 },
  deletedAt: { type: Date, default: null }
}, { timestamps: true });

// Indexes for common queries: user-scoped listing, status filtering, due-date lookups.
taskSchema.index({ userId: 1, status: 1, dueDate: 1, updatedAt: -1 });
taskSchema.index({ userId: 1, updatedAt: -1 });
taskSchema.index({ userId: 1, parentTaskId: 1, status: 1 });
taskSchema.index({ userId: 1, scheduledStart: 1 });
taskSchema.index(
  { userId: 1, clientId: 1 },
  {
    unique: true,
    partialFilterExpression: { clientId: { $type: "string" } }
  }
);
taskSchema.index({ userId: 1, deletedAt: 1 });
taskSchema.index(
  { userId: 1, seriesId: 1, occurrenceDate: 1 },
  {
    unique: true,
    partialFilterExpression: {
      seriesId: { $type: "objectId" },
      occurrenceDate: { $type: "date" }
    }
  }
);

taskSchema.pre("validate", function (next) {
  if (
    this.scheduledStart &&
    this.scheduledEnd &&
    this.scheduledEnd <= this.scheduledStart
  ) {
    this.invalidate("scheduledEnd", "scheduledEnd must be after scheduledStart");
  }
  next();
});

// Strip internal sync-only fields from default document serialization so the
// public /api/v1/tasks contract is unchanged. syncRoutes uses .lean() (which
// bypasses this transform) and builds its own DTOs, so it still receives
// clientId/deletedAt.
taskSchema.set("toJSON", {
  transform: (doc, ret) => {
    delete ret.clientId;
    delete ret.deletedAt;
    return ret;
  }
});

export const Task = mongoose.model("Task", taskSchema);
