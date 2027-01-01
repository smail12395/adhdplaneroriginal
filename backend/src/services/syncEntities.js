import mongoose from "mongoose";
import { Task } from "../models/Task.js";
import { FocusSession } from "../models/FocusSession.js";
import { InboxItem } from "../models/InboxItem.js";
import { TaskDeletion } from "../models/TaskDeletion.js";
import { buildTaskData } from "./syncData.js";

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

export function toTaskDto(task) {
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

export async function applyOperation(userId, operation) {
  const id = String(operation.entityId || operation.payload?.id || "");
  if (!id) {
    const error = new Error("Missing task id");
    error.statusCode = 400;
    throw error;
  }

  const opType = String(operation.opType || operation.type || "upsert").toLowerCase();
  if (opType === "delete") {
    const existing = await Task.findOneAndDelete(taskFilter(userId, id)).lean();
    if (existing) await TaskDeletion.create({ userId, taskId: existing.clientId || String(existing._id) });
    return { id, status: "synced", deleted: true, serverVersion: 0 };
  }

  if (opType !== "create" && opType !== "update" && opType !== "upsert") {
    const error = new Error(`Unsupported operation type: ${opType}`);
    error.statusCode = 400;
    throw error;
  }

  const payload = operation.payload && typeof operation.payload === "object"
    ? operation.payload
    : JSON.parse(operation.payload || "{}");
  const filter = taskFilter(userId, id);
  const existing = await Task.findOne(filter).lean();
  const data = buildTaskData(payload, userId, id, Boolean(existing));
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

  const created = await Task.create(data);
  return {
    id,
    status: "synced",
    serverVersion: created.updatedAt.getTime(),
    task: toTaskDto(created)
  };
}

export async function applyExtra(userId, operation) {
  const id = String(operation.entityId || "");
  if (!id) throw new Error("Missing entity id");
  const Model = operation.entityType === "inbox" ? InboxItem : FocusSession;
  const objectId = toObjectIdIfValid(id);
  const filter = { userId, ...(objectId ? { $or: [{ _id: objectId }, { clientId: id }] } : { clientId: id }) };
  if (operation.opType === "delete") {
    await Model.deleteOne(filter);
    return { id, status: "synced", deleted: true };
  }
  const payload = operation.payload || {};
  const allowed = operation.entityType === "inbox"
    ? ["title", "notes", "status", "priority", "category", "estimatedMinutes", "dueDate", "processedAt"]
    : ["startedAt", "endedAt", "durationSeconds", "outcome"];
  const data = Object.fromEntries(allowed.filter(k => payload[k] !== undefined).map(k => [k, payload[k]]));
  const taskKey = operation.entityType === "inbox" ? "convertedTaskId" : "taskId";
  if (payload[taskKey] !== undefined) {
    const task = payload[taskKey] ? await Task.findOne(taskFilter(userId, String(payload[taskKey]))).lean() : null;
    if (payload[taskKey] && !task) throw new Error("Task not found");
    data[taskKey] = task?._id || null;
  }
  const doc = await Model.findOneAndUpdate(filter, { $set: data, $setOnInsert: { userId, clientId: id } },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }).lean();
  return { id, status: "synced", serverVersion: doc.updatedAt?.getTime() || 0 };
}

export async function extraSnapshot(userId) {
  const [inbox, focus] = await Promise.all([
    InboxItem.find({ userId }).sort({ updatedAt: -1 }).populate("convertedTaskId", "clientId").lean(),
    FocusSession.find({ userId }).sort({ endedAt: -1 }).populate("taskId", "clientId").lean()
  ]);
  return {
    inbox: inbox.map(item => ({ ...item, id: item.clientId || String(item._id),
      convertedTaskId: item.convertedTaskId ? item.convertedTaskId.clientId || String(item.convertedTaskId._id) : null })),
    focusSessions: focus.map(item => ({ ...item, id: item.clientId || String(item._id),
      taskId: item.taskId ? item.taskId.clientId || String(item.taskId._id) : null }))
  };
}

