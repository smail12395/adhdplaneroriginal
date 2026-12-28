import mongoose from "mongoose";

const timeBlockSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    taskId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Task",
      default: null
    },
    title: { type: String, trim: true, maxlength: 160 },
    startAt: { type: Date, required: true },
    endAt: { type: Date, required: true },
    flexible: { type: Boolean, default: false }
  },
  { timestamps: true }
);

timeBlockSchema.index({ userId: 1, startAt: 1, endAt: 1 });

timeBlockSchema.pre("validate", function (next) {
  if (this.endAt <= this.startAt) {
    this.invalidate("endAt", "endAt must be after startAt");
  }
  next();
});

export const TimeBlock = mongoose.model("TimeBlock", timeBlockSchema);
