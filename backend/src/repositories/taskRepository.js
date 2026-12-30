import { Task } from "../models/Task.js";

export const taskRepository = {
  list({
    userId,
    limit = 50,
    page = 1,
    status,
    priority,
    category,
    search,
    dueDateFrom,
    dueDateTo,
    scheduledFrom,
    scheduledTo,
    parentTaskId,
    sort = "updatedAt"
  } = {}) {
    const query = { userId };
    if (status) query.status = status;
    if (priority) query.priority = priority;
    if (category) query.category = new RegExp(`^${escapeRegex(category)}$`, "i");
    if (parentTaskId !== undefined) query.parentTaskId = parentTaskId || null;
    if (search) query.$or = [
      { title: { $regex: search, $options: "i" } },
      { description: { $regex: search, $options: "i" } }
    ];
    if (dueDateFrom || dueDateTo) {
      query.dueDate = {};
      if (dueDateFrom) query.dueDate.$gte = dueDateFrom;
      if (dueDateTo) query.dueDate.$lt = dueDateTo;
    }
    if (scheduledFrom || scheduledTo) {
      const from = scheduledFrom || new Date(0);
      const to = scheduledTo || new Date();
      const orConditions = [
        { scheduledStart: { $gte: from, $lt: to } },
        { scheduledStart: { $lt: from }, scheduledEnd: { $gt: from } }
      ];
      if (query.$or) query.$or.push(...orConditions);
      else query.$or = orConditions;
    }
    const safeLimit = Math.min(Math.max(limit, 1), 500);
    const safePage = Math.max(page, 1);
    const sortOrder =
      sort === "dueDate" ? { dueDate: 1, updatedAt: -1 } :
      sort === "priority" ? { priority: -1, updatedAt: -1 } :
      { updatedAt: -1 };
    return Task.find(query)
      .sort(sortOrder)
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .lean();
  },

  count({
    userId,
    status,
    priority,
    category,
    search,
    dueDateFrom,
    dueDateTo,
    scheduledFrom,
    scheduledTo,
    parentTaskId
  } = {}) {
    const query = { userId };
    if (status) query.status = status;
    if (priority) query.priority = priority;
    if (category) query.category = new RegExp(`^${escapeRegex(category)}$`, "i");
    if (parentTaskId !== undefined) query.parentTaskId = parentTaskId || null;
    if (search) query.$or = [
      { title: { $regex: search, $options: "i" } },
      { description: { $regex: search, $options: "i" } }
    ];
    if (dueDateFrom || dueDateTo) {
      query.dueDate = {};
      if (dueDateFrom) query.dueDate.$gte = dueDateFrom;
      if (dueDateTo) query.dueDate.$lt = dueDateTo;
    }
    if (scheduledFrom || scheduledTo) {
      const from = scheduledFrom || new Date(0);
      const to = scheduledTo || new Date();
      const orConditions = [
        { scheduledStart: { $gte: from, $lt: to } },
        { scheduledStart: { $lt: from }, scheduledEnd: { $gt: from } }
      ];
      if (query.$or) query.$or.push(...orConditions);
      else query.$or = orConditions;
    }
    return Task.countDocuments(query);
  },

  create(data) {
    return Task.create(data);
  },

  getById(id, userId) {
    return Task.findOne({ _id: id, userId }).lean();
  },

  listRange({ userId, from, to, limit = 100 } = {}) {
    return Task.find({
      userId,
      dueDate: { $gte: from, $lt: to }
    })
      .sort({ dueDate: 1, updatedAt: -1 })
      .limit(Math.min(Math.max(limit, 1), 100))
      .lean();
  },

  listOverdue({ userId, before, limit = 100 } = {}) {
    return Task.find({
      userId,
      dueDate: { $lt: before },
      status: { $nin: ["completed", "archived"] }
    })
      .sort({ dueDate: 1, updatedAt: -1 })
      .limit(Math.min(Math.max(limit, 1), 100))
      .lean();
  },

  update(id, userId, data) {
    return Task.findOneAndUpdate({ _id: id, userId }, data, {
      new: true,
      runValidators: true
    }).lean();
  },

  updateSeries(templateId, userId, data) {
    return Task.updateMany(
      {
        userId,
        seriesId: templateId,
        occurrenceDate: { $gte: new Date() }
      },
      data
    );
  },

  listRecurringTemplates(userId) {
    return Task.find({
      userId,
      seriesId: null,
      recurrence: { $exists: true }
    }).lean();
  },

  upsertOccurrence(data) {
    return Task.updateOne(
      {
        userId: data.userId,
        seriesId: data.seriesId,
        occurrenceDate: data.occurrenceDate
      },
      { $setOnInsert: data },
      { upsert: true }
    );
  },

  remove(id, userId) {
    return Task.findOneAndDelete({ _id: id, userId }).lean();
  },

  countByStatus(userId) {
    return Task.aggregate([
      { $match: { userId } },
      { $group: { _id: "$status", count: { $sum: 1 } } }
    ]);
  },

  async listCategories(userId) {
    try {
      const categories = await Task.distinct("category", {
        userId,
        category: { $nin: [null, ""] }
      });
      return Array.isArray(categories) ? categories : [];
    } catch (err) {
      console.error("[taskRepository.listCategories]", {
        message: err.message,
        userId
      });
      return [];
    }
  }
};
