import mongoose from "mongoose";
const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  taskId: { type: String, required: true },
  deletedAt: { type: Date, default: Date.now, required: true }
});
schema.index({ userId: 1, deletedAt: 1, _id: 1 });
export const TaskDeletion = mongoose.model("TaskDeletion", schema);
