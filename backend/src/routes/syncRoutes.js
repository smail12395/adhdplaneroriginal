import { Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { Task } from "../models/Task.js";
import { FocusSession } from "../models/FocusSession.js";
import { TaskDeletion } from "../models/TaskDeletion.js";
import { SyncOperation } from "../models/SyncOperation.js";
import { decodeCursor, afterPosition, advancePosition } from "../services/syncData.js";

import { toTaskDto, applyOperation, applyExtra, extraSnapshot } from "../services/syncEntities.js";

const router = Router();
router.use(authMiddleware.authenticate);

async function runOperation(userId, operation) {
  const operationId = String(operation.idempotencyKey || operation.id || "");
  if (!operationId) {
    return { id: operation.id ?? null, status: "invalid", error: "Missing idempotency key" };
  }

  let existing = await SyncOperation.findOne({ userId, operationId }).lean();
  if (existing?.result) return existing.result;

  try {
    await SyncOperation.create({ userId, operationId });
  } catch (error) {
    if (error?.code !== 11000) throw error;
    existing = await SyncOperation.findOne({ userId, operationId }).lean();
    if (existing?.result) return existing.result;
  }

  let result;
  try {
    result = ["inbox", "focus"].includes(operation.entityType)
      ? await applyExtra(userId, operation) : await applyOperation(userId, operation);
  } catch (error) {
    result = {
      id: operation.id ?? null,
      status: "error",
      error: error.message,
      retryable: error.statusCode === 429 || error.statusCode === 500 || error.statusCode === 503
    };
  }

  await SyncOperation.updateOne({ userId, operationId }, { $set: { result } });
  return result;
}

router.get("/bootstrap", asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const snapshotTime = new Date().toISOString();
  const [tasks, categories, focusSessions, deleted] = await Promise.all([
    Task.find({ userId, deletedAt: null }).sort({ updatedAt: -1 }).lean(),
    Task.distinct("category", { userId, deletedAt: null, category: { $nin: [null, ""] } }),
    FocusSession.find({ userId }).sort({ endedAt: -1 }).limit(200).lean(),
    TaskDeletion.find({ userId }).sort({ deletedAt: -1 }).limit(200).lean()
  ]);

  res.json({
    data: {
      user: req.user,
      tasks: tasks.map(toTaskDto),
      categories,
      inbox: (await extraSnapshot(userId)).inbox,
      focusSessions: focusSessions.map((session) => ({
        ...session,
        id: session._id.toString(),
        duration: session.durationSeconds
      })),
      deleted: deleted.map((task) => ({
        id: task.taskId,
        deleted: true,
        deletedAt: task.deletedAt
      })),
      settings: {
        preferences: req.user.preferences || {},
        timeZone: req.user.timeZone || req.user.timezone || "UTC",
        timeZoneMode: req.user.timeZoneMode || "automatic",
        locale: req.user.locale,
        timeFormat: req.user.timeFormat
      },
      cursor: snapshotTime
    }
  });
}));

router.post("/push", asyncHandler(async (req, res) => {
  const operations = req.body?.operations;
  if (!Array.isArray(operations)) {
    const error = new Error("operations must be an array");
    error.statusCode = 400;
    throw error;
  }
  if (operations.length > 100) {
    const error = new Error("At most 100 operations per request");
    error.statusCode = 400;
    throw error;
  }

  const userId = req.user._id;
  const results = [];
  for (const operation of operations) {
    results.push(await runOperation(userId, operation));
  }
  res.json({ data: { protocolVersion: 2, results, serverTime: new Date().toISOString() } });
}));

router.get("/pull", asyncHandler(async (req, res) => {
  const positions = decodeCursor(req.query.cursor);
  const userId = req.user._id;
  const [taskRows, deletedRows] = await Promise.all([
    Task.find({ userId, deletedAt: null, ...afterPosition("updatedAt", positions.tasks) })
      .sort({ updatedAt: 1, _id: 1 }).limit(501).lean(),
    TaskDeletion.find({ userId, ...afterPosition("deletedAt", positions.deleted) })
      .sort({ deletedAt: 1, _id: 1 }).limit(201).lean()
  ]);
  const tasks = taskRows.slice(0, 500);
  const deleted = deletedRows.slice(0, 200);
  const next = {
    tasks: advancePosition(tasks, "updatedAt", positions.tasks),
    deleted: advancePosition(deleted, "deletedAt", positions.deleted)
  };
  res.json({ data: {
    protocolVersion: 2,
    tasks: tasks.map(toTaskDto),
    deleted: deleted.map(task => ({
      id: task.taskId, deleted: true, deletedAt: task.deletedAt
    })),
    ...await extraSnapshot(userId),
    cursor: "v1." + Buffer.from(JSON.stringify(next)).toString("base64url"),
    hasMore: taskRows.length > 500 || deletedRows.length > 200
  } });
}));

router.get("/status", asyncHandler(async (req, res) => {
  res.json({
    data: {
      ok: true,
      protocolVersion: 2,
      userId: req.user._id,
      serverTime: new Date().toISOString()
    }
  });
}));

export default router;