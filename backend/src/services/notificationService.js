import { getLocalDateKey, getLocalDayRange, isValidTimeZone } from "@adhd-planner/core";
import { Notification } from "../models/Notification.js";
import { Task } from "../models/Task.js";
import { User } from "../models/User.js";

export const DELIVERY_CHANNELS = Object.freeze({ IN_APP: "in_app", EMAIL: "email" });

export function notificationDay(user, now = new Date()) {
  const candidate = user.timeZone || user.timezone;
  const zone = isValidTimeZone(candidate) ? candidate : "UTC";
  return { localDate: getLocalDateKey(now, zone), ...getLocalDayRange(now, zone) };
}

export function isEligibleTask(task, day) {
  if (!task?.scheduledStart || ["completed", "archived"].includes(task.status)) return false;
  const start = new Date(task.scheduledStart);
  const end = task.scheduledEnd ? new Date(task.scheduledEnd) : null;
  return start < day.end && (start >= day.start || (end && end > day.start));
}

// Generation produces records independently of how a channel delivers them.
export function reminderRecord(user, task, localDate) {
  return {
    user, task: task._id, type: "task_reminder", localDate,
    title: task.title, message: "This task is scheduled for today."
  };
}

export const notificationStore = {
  async insertMissing(records) {
    if (!records.length) return 0;
    // Wait for the unique index before accepting the first write on a cold start.
    await Notification.init();
    const operations = records.map(record => ({
      updateOne: {
        filter: { user: record.user, task: record.task, localDate: record.localDate, type: record.type },
        update: { $setOnInsert: record },
        upsert: true
      }
    }));
    try {
      const result = await Notification.bulkWrite(operations, { ordered: false });
      return result.upsertedCount;
    } catch (error) {
      // Concurrent upserts can race on the unique index. Other failures propagate.
      const errors = error.writeErrors;
      if (!errors?.length || !errors.every(item => item.code === 11000)) throw error;
      return error.result?.upsertedCount ?? 0;
    }
  },

  unreadPipeline(userId) {
    return [
      { $match: { user: userId, readAt: null } },
      { $lookup: {
        from: Task.collection.name, localField: "task", foreignField: "_id", as: "taskInfo",
        pipeline: [
          { $match: { userId, status: { $nin: ["completed", "archived"] } } },
          { $project: { title: 1, scheduledStart: 1, scheduledEnd: 1, priority: 1, color: 1 } }
        ]
      } },
      { $unwind: "$taskInfo" }
    ];
  },

  listUnread(userId, limit, skip = 0) {
    return Notification.aggregate([
      ...this.unreadPipeline(userId),
      { $sort: { createdAt: -1, _id: -1 } },
      { $skip: skip },
      { $limit: limit }
    ]);
  },

  async countUnread(userId) {
    const [result] = await Notification.aggregate([
      ...this.unreadPipeline(userId), { $count: "count" }
    ]);
    return result?.count || 0;
  },

  markRead(userId, ids) {
    return Notification.updateMany(
      { user: userId, readAt: null, _id: { $in: ids } },
      { $set: { readAt: new Date() } }
    );
  }
};

// In-app delivery is the stored unread feed. Future providers can consume
// generated records through an outbox with independent delivery state.
export const inAppDelivery = {
  deliver: records => notificationStore.insertMissing(records)
};

export function createReminderService({ loadUser, loadTasks, loadExisting = async () => [], delivery }) {
  async function generate(userId, task, now) {
    const user = await loadUser(userId);
    if (!user || user.preferences?.notifications === false) return 0;
    const day = notificationDay(user, now);
    const tasks = task ? [task] : await loadTasks(userId, day);
    const existing = task || !tasks.length ? new Set() :
      new Set((await loadExisting(userId, day.localDate)).map(String));
    const records = tasks.filter(item => isEligibleTask(item, day) && !existing.has(String(item._id)))
      .map(item => reminderRecord(userId, item, day.localDate));
    return delivery.deliver(records);
  }
  return {
    syncDaily: (userId, now = new Date()) => generate(userId, null, now),
    syncTask: (userId, task, now = new Date()) => task?.scheduledStart && !["completed", "archived"].includes(task.status)
      ? generate(userId, task, now) : Promise.resolve(0)
  };
}

export const reminderService = createReminderService({
  loadUser: id => User.findById(id).select("timeZone timezone preferences.notifications").lean(),
  loadTasks: (userId, day) => Task.find({
    userId, status: { $nin: ["completed", "archived"] },
    scheduledStart: { $lt: day.end },
    $or: [{ scheduledStart: { $gte: day.start } }, { scheduledEnd: { $gt: day.start } }]
  }).select("title status scheduledStart scheduledEnd").lean(),
  loadExisting: async (user, localDate) => {
    const records = await Notification.find({ user, localDate, type: "task_reminder" }).select("task").lean();
    return records.map(record => record.task);
  },
  delivery: inAppDelivery
});
