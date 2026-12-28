import { TimeBlock } from "../models/TimeBlock.js";

export const timeBlockRepository = {
  listRange({ userId, from, to } = {}) {
    return TimeBlock.find({
      userId,
      startAt: { $lt: to },
      endAt: { $gt: from }
    })
      .sort({ startAt: 1 })
      .lean();
  },

  findOverlap({ userId, startAt, endAt, excludeId } = {}) {
    const query = {
      userId,
      startAt: { $lt: endAt },
      endAt: { $gt: startAt }
    };
    if (excludeId) query._id = { $ne: excludeId };
    return TimeBlock.findOne(query).lean();
  },

  create(data) {
    return TimeBlock.create(data);
  },

  getById(id, userId) {
    return TimeBlock.findOne({ _id: id, userId }).lean();
  },

  update(id, userId, data) {
    return TimeBlock.findOneAndUpdate(
      { _id: id, userId },
      data,
      { new: true, runValidators: true }
    ).lean();
  },

  remove(id, userId) {
    return TimeBlock.findOneAndDelete({ _id: id, userId }).lean();
  }
};
