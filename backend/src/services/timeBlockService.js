import {
  timeBlockCreateSchema,
  timeBlockUpdateSchema
} from "@adhd-planner/core";
import { timeBlockRepository } from "../repositories/timeBlockRepository.js";
import { taskRepository } from "../repositories/taskRepository.js";

function conflictError() {
  const error = new Error("Time block overlaps another block");
  error.statusCode = 409;
  return error;
}

async function verifyTask(taskId, userId) {
  if (!taskId) return;
  const task = await taskRepository.getById(taskId, userId);
  if (!task) {
    const error = new Error("Task not found");
    error.statusCode = 404;
    throw error;
  }
}

export const timeBlockService = {
  async list(query, userId) {
    const from = new Date(query.from);
    const to = new Date(query.to);
    if (!Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime()) || to <= from) {
      const error = new Error("Valid from and to parameters are required");
      error.statusCode = 400;
      throw error;
    }
    return timeBlockRepository.listRange({ userId, from, to });
  },

  async create(input, userId) {
    const data = timeBlockCreateSchema.parse(input);
    await verifyTask(data.taskId, userId);
    const startAt = new Date(data.startAt);
    const endAt = new Date(data.endAt);
    const overlap = await timeBlockRepository.findOverlap({
      userId,
      startAt,
      endAt
    });
    if (overlap) throw conflictError();

    return timeBlockRepository.create({
      ...data,
      userId,
      startAt,
      endAt
    });
  },

  async update(id, input, userId) {
    const data = timeBlockUpdateSchema.parse(input);
    const existing = await timeBlockRepository.getById(id, userId);
    if (!existing) return null;
    if (data.taskId !== undefined) await verifyTask(data.taskId, userId);

    const startAt = data.startAt ? new Date(data.startAt) : existing.startAt;
    const endAt = data.endAt ? new Date(data.endAt) : existing.endAt;
    if (endAt <= startAt) {
      const error = new Error("endAt must be after startAt");
      error.statusCode = 400;
      throw error;
    }

    const overlap = await timeBlockRepository.findOverlap({
      userId,
      startAt,
      endAt,
      excludeId: id
    });
    if (overlap) throw conflictError();

    return timeBlockRepository.update(id, userId, {
      ...data,
      startAt,
      endAt
    });
  },

  async remove(id, userId) {
    return timeBlockRepository.remove(id, userId);
  }
};
