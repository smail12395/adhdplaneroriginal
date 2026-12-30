import { addDays, minutesOfDay, utcForLocal } from "./calendarUtils.js";
import { getTimeZoneParts } from "@adhd-planner/core";

export function existingTaskSchedules(tasks, dateKey, firstMinute, timeZone) {
  let minute = firstMinute;
  return tasks.filter(t => !(t.scheduledStart && t.scheduledEnd)).map(task => {
    const duration = task.estimatedMinutes || 30;
    const day = addDays(dateKey, Math.floor(minute / 1440));
    const localMinute = minute % 1440;
    const start = utcForLocal(day, Math.floor(localMinute / 60), localMinute % 60, timeZone);
    minute += duration;
    return { task, patch: { scheduledStart: start.toISOString(),
      scheduledEnd: new Date(start.getTime() + duration * 60000).toISOString() } };
  });
}

export function calendarDropTarget(element, y, drag, timeZone) {
  const column = element?.closest(".day-column");
  if (column) {
    const rect = column.getBoundingClientRect();
    if (!rect.height || y < rect.top || y >= rect.bottom) return null;
    const dayMinutes = Number(column.dataset.dayMinutes) || 1440;
    const minute = Math.floor((y - rect.top) / rect.height * dayMinutes - (drag.grabOffsetMinutes || 0));
    if (column.dataset.startMs) {
      const axisMinute = Math.max(0, Math.min(dayMinutes - 1, Math.round(minute / 5) * 5));
      const instant = new Date(Number(column.dataset.startMs) + axisMinute * 60000);
      const parts = getTimeZoneParts(instant, timeZone);
      return { dateKey: column.dataset.key, minutes: parts.hour * 60 + parts.minute,
        axisMinute, instant: instant.toISOString(), kind: "time" };
    }
    return { dateKey: column.dataset.key, minutes: Math.max(0, Math.min(1439, Math.round(minute / 5) * 5)), kind: "time" };
  }
  const day = element?.closest("[data-month-day]");
  if (day) return { dateKey: day.dataset.monthDay, minutes: minutesOfDay(drag.start, timeZone), kind: "day" };
  return null;
}

export function movedSchedule(drag, target, timeZone) {
  const start = target.instant ? new Date(target.instant) :
    utcForLocal(target.dateKey, Math.floor(target.minutes / 60), target.minutes % 60, timeZone);
  return {
    scheduledStart: start.toISOString(),
    scheduledEnd: new Date(start.getTime() + (new Date(drag.end) - new Date(drag.start))).toISOString()
  };
}
