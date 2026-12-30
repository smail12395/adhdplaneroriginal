import {
  createTaskSchema,
  updateTaskSchema,
  rankTasks,
  recurringGenerateSchema,
  rescheduleSchema,
  getRecurrenceDates,
  getTimeZoneParts,
  recurringSchedule,
  isValidTimeZone,
  taskListQuerySchema
} from "@adhd-planner/core";
import { taskRepository } from "../repositories/taskRepository.js";
import { reminderService } from "./notificationService.js";
import { User } from "../models/User.js";

async function prepareRecurrence(recurrence, scheduledStart, userId) {
  if (!recurrence) return undefined;
  const user = await User.findById(userId).select("timeZone timezone").lean();
  const candidate = recurrence.timeZone || user?.timeZone || user?.timezone;
  const timeZone = isValidTimeZone(candidate) ? candidate : "UTC";
  const parts = scheduledStart ? getTimeZoneParts(new Date(scheduledStart), timeZone) : null;
  const localTime = parts
    ? `${String(parts.hour).padStart(2, "0")}:${String(parts.minute).padStart(2, "0")}`
    : recurrence.localTime || undefined;
  return { ...recurrence, timeZone, localTime, startDate: new Date(recurrence.startDate),
    endDate: recurrence.endDate ? new Date(recurrence.endDate) : undefined };
}

async function syncRemindersAfterTaskChange(userId, task, series = false) {
  try {
    if (series) await reminderService.syncDaily(userId);
    else await reminderService.syncTask(userId, task);
  } catch (error) {
    // The task has already been saved. A later daily sync can recover the reminder.
    console.error("Task reminder synchronization failed", error);
  }
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export const taskService = {
  async list(query, userId) {
    const data = taskListQuerySchema.parse(query);
    return taskRepository.list({
      userId,
      limit: data.limit,
      page: data.page,
      status: data.status,
      priority: data.priority,
      category: data.category,
      search: data.search ? escapeRegex(data.search) : undefined,
      dueDateFrom: data.dueFrom ? new Date(data.dueFrom) : undefined,
      dueDateTo: data.dueTo ? new Date(data.dueTo) : undefined,
      scheduledFrom: data.scheduledFrom ? new Date(data.scheduledFrom) : undefined,
      scheduledTo: data.scheduledTo ? new Date(data.scheduledTo) : undefined,
      parentTaskId: data.parentTaskId,
      sort: data.sort
    });
  },

  async listPage(query, userId) {
    const data = taskListQuerySchema.parse(query);
    const limit = data.limit;
    const page = data.page;
    const filters = {
      userId,
      limit,
      page,
      status: data.status,
      priority: data.priority,
      category: data.category,
      search: data.search ? escapeRegex(data.search) : undefined,
      dueDateFrom: data.dueFrom ? new Date(data.dueFrom) : undefined,
      dueDateTo: data.dueTo ? new Date(data.dueTo) : undefined,
      scheduledFrom: data.scheduledFrom ? new Date(data.scheduledFrom) : undefined,
      scheduledTo: data.scheduledTo ? new Date(data.scheduledTo) : undefined,
      parentTaskId: data.parentTaskId,
      sort: data.sort
    };
    const [tasks, total] = await Promise.all([
      taskRepository.list(filters),
      taskRepository.count(filters)
    ]);
    return {
      tasks,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit)
      }
    };
  },

  async create(input, userId) {
    const data = createTaskSchema.parse(input);
    if (data.status === "completed") data.completedAt = new Date();
    const task = await taskRepository.create({
      ...data,
      userId,
      dueDate: data.dueDate ? new Date(data.dueDate) : null,
      scheduledStart: data.scheduledStart
        ? new Date(data.scheduledStart)
        : null,
      scheduledEnd: data.scheduledEnd
        ? new Date(data.scheduledEnd)
        : null,
      recurrence: await prepareRecurrence(data.recurrence, data.scheduledStart, userId)
    });
    await syncRemindersAfterTaskChange(userId, task);
    return task;
  },

  async getById(id, userId) {
    const task = await taskRepository.getById(id, userId);
    if (!task) return null;
    const subtasks = await taskRepository.list({
      userId,
      parentTaskId: id,
      limit: 100
    });
    return { ...task, subtasks };
  },

  async update(id, input, userId, scope = "occurrence") {
    const data = updateTaskSchema.parse(input);
    if (data.dueDate !== undefined) {
      data.dueDate = data.dueDate ? new Date(data.dueDate) : null;
    }
    if (data.scheduledStart !== undefined) {
      data.scheduledStart = data.scheduledStart
        ? new Date(data.scheduledStart)
        : null;
    }
    if (data.scheduledEnd !== undefined) {
      data.scheduledEnd = data.scheduledEnd
        ? new Date(data.scheduledEnd)
        : null;
    }
    if (data.recurrence !== undefined) {
      const existingTask = await taskRepository.getById(id, userId);
      data.recurrence = data.recurrence
        ? await prepareRecurrence(data.recurrence, data.scheduledStart ?? existingTask?.scheduledStart, userId)
        : null;
    }
    if (data.status === "completed") {
      data.completedAt = new Date();
    } else if (data.status !== undefined) {
      data.completedAt = null;
    }

    const existing = await taskRepository.getById(id, userId);
    if (!existing) return null;

    if (scope === "series") {
      const templateId = existing.seriesId || existing._id;
      await taskRepository.update(templateId, userId, data);
      await taskRepository.updateSeries(templateId, userId, data);
      await syncRemindersAfterTaskChange(userId, null, true);
      return taskRepository.getById(id, userId);
    }

    const task = await taskRepository.update(id, userId, data);
    await syncRemindersAfterTaskChange(userId, task);
    return task;
  },

  async remove(id, userId) {
    return taskRepository.remove(id, userId);
  },

  async removeAll(userId) {
    return taskRepository.removeAll(userId);
  },

  async suggestions(context = {}, userId) {
    const tasks = await taskRepository.list({ userId, limit: 100 });
    return rankTasks(tasks, context, 3);
  },

  async skip(id, userId) {
    const task = await taskRepository.getById(id, userId);
    if (!task) return null;
    return taskRepository.update(id, userId, {
      status: "archived",
      skippedAt: new Date()
    });
  },

  async listCategories(userId) {
    return taskRepository.listCategories(userId);
  },

  async reschedule(id, input, userId) {
    const data = rescheduleSchema.parse(input);
    const task = await taskRepository.getById(id, userId);
    if (!task) return null;
    const updated = await taskRepository.update(id, userId, {
      dueDate: data.dueDate ? new Date(data.dueDate) : null,
      scheduledStart: data.scheduledStart
        ? new Date(data.scheduledStart)
        : null,
      scheduledEnd: data.scheduledEnd
        ? new Date(data.scheduledEnd)
        : null
    });
    await syncRemindersAfterTaskChange(userId, updated);
    return updated;
  },

  async generateRecurring(input, userId, timeZone) {
    const data = recurringGenerateSchema.parse(input);
    const templates = await taskRepository.listRecurringTemplates(userId);
    const from = new Date(data.from);
    const to = new Date(data.to);
    let generated = 0;

    for (const template of templates) {
      const seriesZone = template.recurrence.timeZone || timeZone || "UTC";
      const dates = getRecurrenceDates(
        template.recurrence,
        from,
        to,
        seriesZone
      );
      for (const occurrenceDate of dates) {
        const schedule = recurringSchedule(template, occurrenceDate, seriesZone);
        const result = await taskRepository.upsertOccurrence({
          userId,
          title: template.title,
          color: template.color,
          description: template.description,
          priority: template.priority,
          status: "todo",
          dueDate: occurrenceDate,
          ...schedule,
          estimatedMinutes: template.estimatedMinutes,
          actualMinutes: null,
          energyRequired: template.energyRequired,
          category: template.category,
          projectId: template.projectId,
          parentTaskId: template.parentTaskId,
          seriesId: template._id,
          occurrenceDate,
          recurrence: null
        });
        if (result.upsertedCount) generated += 1;
      }
    }

    return { generated };
  }
};
