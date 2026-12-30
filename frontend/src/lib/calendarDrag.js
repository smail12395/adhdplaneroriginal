import { minutesOfDay, utcForLocal } from "./calendarUtils.js";

export function calendarDropTarget(element, y, drag, timeZone) {
  const column = element?.closest(".day-column");
  if (column) {
    const rect = column.getBoundingClientRect();
    if (!rect.height || y < rect.top || y >= rect.bottom) return null;
    const minute = Math.floor((y - rect.top) / rect.height * 1440 - (drag.grabOffsetMinutes || 0));
    return { dateKey: column.dataset.key, minutes: Math.max(0, Math.min(1439, Math.round(minute / 5) * 5)), kind: "time" };
  }
  const day = element?.closest("[data-month-day]");
  if (day) return { dateKey: day.dataset.monthDay, minutes: minutesOfDay(drag.start, timeZone), kind: "day" };
  return null;
}

export function movedSchedule(drag, target, timeZone) {
  const start = utcForLocal(target.dateKey, Math.floor(target.minutes / 60), target.minutes % 60, timeZone);
  return {
    scheduledStart: start.toISOString(),
    scheduledEnd: new Date(start.getTime() + (new Date(drag.end) - new Date(drag.start))).toISOString()
  };
}
