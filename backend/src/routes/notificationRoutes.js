import { Router } from "express";
import mongoose from "mongoose";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { requireCsrf } from "../middleware/csrfMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { notificationStore, reminderService } from "../services/notificationService.js";
import { User } from "../models/User.js";

const router = Router();
router.use(authMiddleware.authenticate);

router.post("/sync-daily", requireCsrf, asyncHandler(async (req, res) => {
  const createdCount = await reminderService.syncDaily(req.user._id);
  res.json({ data: { createdCount } });
}));

router.get("/unread-count", asyncHandler(async (req, res) => {
  res.json({ data: { count: await notificationStore.countUnread(req.user._id) } });
}));

router.get("/", asyncHandler(async (req, res) => {
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 30));
  const page = Math.min(10000, Math.max(1, Number.parseInt(req.query.page, 10) || 1));
  const notifications = await notificationStore.listUnread(req.user._id, limit, (page - 1) * limit);
  res.json({ data: notifications, meta: { page, limit, hasMore: notifications.length === limit } });
}));

router.patch("/read", requireCsrf, asyncHandler(async (req, res) => {
  const ids = req.body?.ids;
  if (!Array.isArray(ids) || !ids.length || ids.length > 100 || !ids.every(id => typeof id === "string" && mongoose.isObjectIdOrHexString(id))) {
    return res.status(400).json({ error: "Provide up to 100 notification IDs" });
  }
  const result = await notificationStore.markRead(req.user._id, ids);
  res.json({ data: { updatedCount: result.modifiedCount } });
}));

router.patch("/preferences", requireCsrf, asyncHandler(async (req, res) => {
  if (typeof req.body?.notifications !== "boolean") {
    return res.status(400).json({ error: "notifications must be a boolean" });
  }
  await User.updateOne({ _id: req.user._id }, { $set: { "preferences.notifications": req.body.notifications } });
  res.json({ data: { notifications: req.body.notifications } });
}));

export default router;
