import {
  inboxCreateSchema,
  inboxUpdateSchema,
  inboxConvertSchema
} from "@adhd-planner/core";
import { inboxRepository } from "../repositories/inboxRepository.js";
import { taskService } from "./taskService.js";
import { taskRepository } from "../repositories/taskRepository.js";

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export const inboxService = {
  async list(query, userId) {
    return inboxRepository.list({
      userId,
      status: query.status,
      search: query.search ? escapeRegex(query.search) : undefined,
      limit: Number(query.limit) || 50,
      page: Number(query.page) || 1
    });
  },

  async create(input, userId) {
    const data = inboxCreateSchema.parse(input);
    return inboxRepository.create({
      ...data,
      userId,
      dueDate: data.dueDate ? new Date(data.dueDate) : null
    });
  },

  async update(id, input, userId) {
    const data = inboxUpdateSchema.parse(input);
    if (data.dueDate !== undefined) {
      data.dueDate = data.dueDate ? new Date(data.dueDate) : null;
    }
    return inboxRepository.update(id, userId, data);
  },

  async remove(id, userId) {
    return inboxRepository.remove(id, userId);
  },

  async convert(id, input, userId) {
    const item = await inboxRepository.getById(id, userId);
    if (!item) return null;
    if (item.convertedTaskId) {
      return taskRepository.getById(item.convertedTaskId, userId);
    }

    const data = inboxConvertSchema.parse(input);
    const task = await taskService.create(
      {
        title: data.title ?? item.title,
        description: data.description ?? item.notes,
        priority: data.priority ?? item.priority,
        energyRequired: data.energyRequired ?? "medium",
        category: data.category ?? item.category,
        estimatedMinutes:
          data.estimatedMinutes !== undefined
            ? data.estimatedMinutes
            : item.estimatedMinutes,
        dueDate:
          data.dueDate !== undefined ? data.dueDate : item.dueDate
      },
      userId
    );

    await inboxRepository.update(id, userId, {
      status: "processed",
      processedAt: new Date(),
      convertedTaskId: task._id
    });
    return task;
  }
};
