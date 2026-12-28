import { InboxItem } from "../models/InboxItem.js";

export const inboxRepository = {
  list({ userId, status, search, limit = 50, page = 1 } = {}) {
    const query = { userId };
    if (status) query.status = status;
    if (search) query.title = { $regex: search, $options: "i" };
    const safeLimit = Math.min(Math.max(limit, 1), 100);
    const safePage = Math.max(page, 1);
    return InboxItem.find(query)
      .sort({ updatedAt: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .lean();
  },

  create(data) {
    return InboxItem.create(data);
  },

  getById(id, userId) {
    return InboxItem.findOne({ _id: id, userId }).lean();
  },

  update(id, userId, data) {
    return InboxItem.findOneAndUpdate(
      { _id: id, userId },
      data,
      { new: true, runValidators: true }
    ).lean();
  },

  remove(id, userId) {
    return InboxItem.findOneAndDelete({ _id: id, userId }).lean();
  }
};
