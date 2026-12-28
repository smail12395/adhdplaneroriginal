import {
  getLocalDayRange,
  getLocalWeekRange
} from "@adhd-planner/core";
import { taskRepository } from "../repositories/taskRepository.js";

function getUserTimeZone(user) {
  return user.timeZone || user.timezone || "Africa/Casablanca";
}

export const plannerService = {
  async today(user, date = new Date()) {
    const timeZone = getUserTimeZone(user);
    const range = getLocalDayRange(date, timeZone);
    const tasks = await taskRepository.listRange({
      userId: user._id,
      from: range.start,
      to: range.end
    });
    return { range, tasks };
  },

  async week(user, date = new Date()) {
    const timeZone = getUserTimeZone(user);
    const firstDayOfWeek =
      user.preferences?.firstDayOfWeek ?? 1;
    const range = getLocalWeekRange(date, timeZone, firstDayOfWeek);
    const tasks = await taskRepository.listRange({
      userId: user._id,
      from: range.start,
      to: range.end
    });
    return { range, tasks };
  },

  async recovery(user, date = new Date()) {
    const timeZone = getUserTimeZone(user);
    const today = getLocalDayRange(date, timeZone);
    const tasks = await taskRepository.listOverdue({
      userId: user._id,
      before: today.start
    });
    return { today: today.start, tasks };
  }
};
