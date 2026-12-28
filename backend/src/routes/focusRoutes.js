import { Router } from "express";
import { focusSessionSchema } from "@adhd-planner/core";
import { FocusSession } from "../models/FocusSession.js";
import { taskRepository } from "../repositories/taskRepository.js";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { requireCsrf } from "../middleware/csrfMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();
router.use(authMiddleware.authenticate);
router.get("/", asyncHandler(async (req, res) => {
  const limit = Number(req.query.limit ?? 20);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    return res.status(400).json({ error: "limit must be an integer from 1 to 100" });
  }
  const data = await FocusSession.find({ userId: req.user._id }).sort({ endedAt: -1 }).limit(limit).lean();
  res.json({ data });
}));
router.post("/", requireCsrf, asyncHandler(async (req, res) => {
  const data = focusSessionSchema.parse(req.body);
  if (data.taskId && !await taskRepository.getById(data.taskId, req.user._id)) {
    return res.status(404).json({ error: "Task not found" });
  }
  const session = await FocusSession.create({ ...data, userId: req.user._id });
  res.status(201).json({ data: session });
}));
export default router;
