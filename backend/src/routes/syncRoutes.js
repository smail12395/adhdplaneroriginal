import { Router } from "express";
import mongoose from "mongoose";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { Task } from "../models/Task.js";
import { FocusSession } from "../models/FocusSession.js";
import { SyncOperation } from "../models/SyncOperation.js";

const router = Router();
router.use(authMiddleware.authenticate);

const TASK_FIELDS = [
  "title",
  "color",
  "description",
  "priority",
  "status",
  "dueDate",
  "estimatedMinutes",
  "actualMinutes",
  "energyRequired",
  "category",
  "projectId",
  "parentTaskId",
  "scheduledStart",
  "scheduledEnd",
  "recurrence",
  "seriesId",
  "occurrenceDate",
  "skippedAt",
  "completedAt"
];

function toObjectIdIfValid(value) {
  if (typeof value !== "string" || !/^[0-9a-fA-F]{24}$/.test(value)) return null;
  try {
    return new mongoose.Types.ObjectId(value);
  } catch {
    return null;
  }
}

function taskFilter(userId, id) {
  const objectId = toObjectIdIfValid(id);
  if (objectId) return { userId, $or: [{ _id: objectId }, { clientId: id }] };
  return { userId, clientId: id };
}

function toTaskDto(task) {
  const id = task.clientId || task._id.toString();
  return {
    id,
    serverId: task._id.toString(),
    serverVersion: task.updatedAt ? new Date(task.updatedAt).getTime() : 0,
    userId: task.userId.toString(),
    title: task.title,
    color: task.color,
    description: task.description,
    priority: task.priority,
    status: task.status,
    dueDate: task.dueDate,
    estimatedMinutes: task.estimatedMinutes,
    actualMinutes: task.actualMinutes,
    energyRequired: task.energyRequired,
    category: task.category,
    projectId: task.projectId,
    parentTaskId: task.parentTaskId,
    scheduledStart: task.scheduledStart,
    scheduledEnd: task.scheduledEnd,
    recurrence: task.recurrence,
    seriesId: task.seriesId,
    occurrenceDate: task.occurrenceDate,
    skippedAt: task.skippedAt,
    completedAt: task.completedAt,
    deletedAt: task.deletedAt,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt
  };
}

function buildTaskData(payload, userId, id) {
  const data = {};
  for (const field of TASK_FIELDS) {
    if (payload[field] !== undefined) data[field] = payload[field];
  }
  if (!data.title || typeof data.title !== "string" || !data.title.trim()) {
    const error = new Error("Task title is required");
    error.statusCode = 400;
    throw error;
  }
  data.status ||= "todo";
  data.priority ||= "medium";
  data.energyRequired ||= "medium";
  data.description ||= "";
  data.userId = userId;
  data.clientId = id;
  return data;
}

async function applyOperation(userId, operation) {
  const id = String(operation.entityId || operation.payload?.id || "");
  if (!id) {
    const error = new Error("Missing task id");
    error.statusCode = 400;
    throw error;
  }

  const opType = String(operation.opType || operation.type || "upsert").toLowerCase();
  if (opType === "delete") {
    const existing = await Task.findOneAndUpdate(
      taskFilter(userId, id),
      { $set: { deletedAt: new Date() } },
      { new: true }
    ).lean();
    if (!existing) {
      return { id, status: "synced", deleted: true, serverVersion: 0 };
    }
    return {
      id,
      status: "synced",
      deleted: true,
      serverVersion: existing.updatedAt.getTime(),
      task: toTaskDto(existing)
    };
  }

  if (opType !== "create" && opType !== "update" && opType !== "upsert") {
    const error = new Error(`Unsupported operation type: ${opType}`);
    error.statusCode = 400;
    throw error;
  }

  const payload = operation.payload && typeof operation.payload === "object"
    ? operation.payload
    : JSON.parse(operation.payload || "{}");
  const data = buildTaskData(payload, userId, id);
  const filter = taskFilter(userId, id);

  const existing = await Task.findOne(filter).lean();
  if (existing) {
    const updated = await Task.findOneAndUpdate(
      filter,
      { $set: data },
      { new: true, runValidators: true }
    ).lean();
    return {
      id,
      status: "synced",
      serverVersion: updated.updatedAt.getTime(),
      task: toTaskDto(updated)
    };
  }

  const created = await Task.create(data).lean();
  return {
    id,
    status: "synced",
    serverVersion: created.updatedAt.getTime(),
    task: toTaskDto(created)
  };
}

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
    result = await applyOperation(userId, operation);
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
  const [tasks, categories, focusSessions, deleted] = await Promise.all([
    Task.find({ userId }).sort({ updatedAt: -1 }).lean(),
    Task.distinct("category", { userId, category: { $nin: [null, ""] } }),
    FocusSession.find({ userId }).sort({ endedAt: -1 }).limit(200).lean(),
    Task.find({ userId, deletedAt: { $ne: null } }).sort({ deletedAt: -1 }).limit(200).lean()
  ]);

  res.json({
    data: {
      user: req.user,
      tasks: tasks.map(toTaskDto),
      categories,
      focusSessions: focusSessions.map((session) => ({
        ...session,
        id: session._id.toString(),
        duration: session.durationSeconds
      })),
      deleted: deleted.map((task) => ({
        id: task.clientId || task._id.toString(),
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
      cursor: new Date().toISOString()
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
  res.json({ data: { results, serverTime: new Date().toISOString() } });
}));

router.get("/pull", asyncHandler(async (req, res) => {
  const rawCursor = req.query.cursor;
  let cursor = new Date(0);
  if (rawCursor !== undefined && rawCursor !== "") {
    cursor = new Date(String(rawCursor));
    if (Number.isNaN(cursor.getTime())) {
      const error = new Error("Invalid cursor");
      error.statusCode = 400;
      throw error;
    }
  }

  const userId = req.user._id;
  const [tasks, deleted] = await Promise.all([
    Task.find({ userId, deletedAt: null, updatedAt: { $gt: cursor } })
      .sort({ updatedAt: 1 })
      .limit(500)
      .lean(),
    Task.find({ userId, deletedAt: { $gt: cursor } })
      .sort({ deletedAt: 1 })
      .limit(200)
      .lean()
  ]);

  res.json({
    data: {
      tasks: tasks.map(toTaskDto),
      deleted: deleted.map((task) => ({
        id: task.clientId || task._id.toString(),
        deleted: true,
        deletedAt: task.deletedAt,
        serverVersion: task.updatedAt.getTime()
      })),
      cursor: new Date().toISOString(),
      hasMore: tasks.length >= 500 || deleted.length >= 200
    }
  });
}));

router.get("/status", asyncHandler(async (req, res) => {
  res.json({
    data: {
      ok: true,
      userId: req.user._id,
      serverTime: new Date().toISOString()
    }
  });
}));

export default router;