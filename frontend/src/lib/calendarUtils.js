import {
  getLocalDateKey,
  getLocalDayRange,
  getLocalWeekRange,
  zonedDateTimeToUtc,
  getTimeZoneParts
} from "@adhd-planner/core";

export {
  getLocalDateKey,
  getLocalDayRange,
  getLocalWeekRange,
  zonedDateTimeToUtc,
  getTimeZoneParts
};

const DAY_MS = 86_400_000;
const DEFAULT_START_HOUR = 9;
const DEFAULT_DURATION_MINUTES = 30;
const DAY_START_HOUR = 0;
const DAY_END_HOUR = 24;

export { DEFAULT_DURATION_MINUTES, DEFAULT_START_HOUR, DAY_START_HOUR, DAY_END_HOUR };

export function parseDateKey(dateKey) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return { year, month, day };
}

export function utcDateForKey(dateKey) {
  const { year, month, day } = parseDateKey(dateKey);
  return new Date(Date.UTC(year, month - 1, day));
}

export function dayRange(dateKey, timeZone) {
  return getLocalDayRange(utcDateForKey(dateKey), timeZone);
}

export function todayKey(timeZone) {
  return getLocalDateKey(new Date(), timeZone);
}

export function weekDays(dateKey, timeZone, firstDayOfWeek = 1) {
  const range = getLocalWeekRange(utcDateForKey(dateKey), timeZone, firstDayOfWeek);
  const days = [];
  let cursor = new Date(range.start);
  const end = new Date(range.end);
  while (cursor < end) {
    days.push({ date: new Date(cursor), key: getLocalDateKey(cursor, timeZone) });
    cursor = new Date(cursor.getTime() + DAY_MS);
  }
  return { range, days };
}

export function monthGrid(year, month, timeZone, firstDayOfWeek = 1) {
  const firstOfMonth = new Date(Date.UTC(year, month - 1, 1));
  const lastOfMonth = new Date(Date.UTC(year, month, 0));
  const today = todayKey(timeZone);

  // Grid starts on the first day of the week containing the 1st of month.
  const startLocal = getLocalWeekRange(firstOfMonth, timeZone, firstDayOfWeek).start;
  const grid = [];
  let week = [];
  let cursor = new Date(startLocal);

  while (true) {
    const key = getLocalDateKey(cursor, timeZone);
    const inMonth =
      cursor.getUTCFullYear() === year && cursor.getUTCMonth() === month - 1;
    week.push({
      date: new Date(cursor),
      key,
      inMonth,
      today: key === today
    });
    if (week.length === 7) {
      grid.push(week);
      week = [];
    }
    if (cursor >= lastOfMonth && week.length > 0) break;
    cursor = new Date(cursor.getTime() + DAY_MS);
  }
  if (week.length) grid.push(week);
  return { grid, firstOfMonth, lastOfMonth, today };
}

export function addDays(dateKey, days) {
  const { year, month, day } = parseDateKey(dateKey);
  const next = new Date(Date.UTC(year, month - 1, day + days));
  return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}-${String(next.getUTCDate()).padStart(2, "0")}`;
}

export function minutesOfDay(utcIso, timeZone) {
  const parts = getTimeZoneParts(new Date(utcIso), timeZone);
  return parts.hour * 60 + parts.minute;
}

export function formatTime(utcIso, timeZone, timeFormat = "24h") {
  const parts = getTimeZoneParts(new Date(utcIso), timeZone);
  let { hour, minute } = parts;
  if (timeFormat === "12h") {
    const ampm = hour >= 12 ? "PM" : "AM";
    hour = hour % 12 || 12;
    return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")} ${ampm}`;
  }
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export function formatDayHeader(dateKey, locale, timeZone) {
  const date = new Date(`${dateKey}T12:00:00Z`);
  return new Intl.DateTimeFormat(locale || undefined, {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric"
  }).format(date);
}

export function formatMonthLabel(year, month, locale) {
  return new Intl.DateTimeFormat(locale || undefined, {
    month: "long",
    year: "numeric"
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

export function utcForLocal(dateKey, hour, minute, timeZone) {
  const { year, month, day } = parseDateKey(dateKey);
  return zonedDateTimeToUtc({ year, month, day, hour, minute }, timeZone);
}

export function scheduledStartUtc(task, timeZone) {
  if (!task.scheduledStart) return null;
  return new Date(task.scheduledStart);
}

export function scheduledEndUtc(task) {
  if (!task.scheduledEnd) return null;
  return new Date(task.scheduledEnd);
}

export function taskDurationMinutes(task) {
  const start = scheduledStartUtc(task);
  const end = scheduledEndUtc(task);
  if (start && end && end > start) {
    return Math.round((end - start) / 60_000);
  }
  return task.estimatedMinutes || DEFAULT_DURATION_MINUTES;
}

export function taskPosition(task, timeZone) {
  const start = scheduledStartUtc(task);
  if (!start) return null;
  return {
    dateKey: getLocalDateKey(start, timeZone),
    minutes: minutesOfDay(start.toISOString(), timeZone),
    start
  };
}

export function isSameDay(a, b, timeZone) {
  return getLocalDateKey(new Date(a), timeZone) === getLocalDateKey(new Date(b), timeZone);
}

export function overlaps(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && bStart < aEnd;
}

export function defaultTaskColor(category, accent) {
  const map = {
    work: "#6d7f9c",
    personal: "#8c6d9c",
    health: "#b06f64",
    errands: "#9b7a48"
  };
  return map[category] || accent;
}

export function startOfDayUtc(dateKey, timeZone) {
  const { year, month, day } = parseDateKey(dateKey);
  return zonedDateTimeToUtc({ year, month, day, hour: 0, minute: 0 }, timeZone);
}

export function monthDaysInRange(dateKey, timeZone) {
  const [year, month] = dateKey.split("-").map(Number);
  const { grid } = monthGrid(year, month, timeZone, 1);
  return grid.flat();
}

export function getLocalDateKeyFromUtc(utcIso, timeZone) {
  return getLocalDateKey(new Date(utcIso), timeZone);
}

export function getDayStartUtc(dateKey, timeZone) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return zonedDateTimeToUtc({ year, month, day, hour: 0, minute: 0 }, timeZone);
}

export function getDayEndUtc(dateKey, timeZone) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return zonedDateTimeToUtc({ year, month, day, hour: 23, minute: 59 }, timeZone);
}

export function splitTaskIntoDays(task, timeZone) {
  const start = task.scheduledStart ? new Date(task.scheduledStart) : null;
  const end = task.scheduledEnd ? new Date(task.scheduledEnd) : null;
  if (!start || !end || end <= start) return null;

  const startKey = getLocalDateKey(start, timeZone);
  const endKey = getLocalDateKey(end, timeZone);

  if (startKey === endKey) {
    return [
      {
        ...task,
        _segment: {
          dateKey: startKey,
          segmentStart: start,
          segmentEnd: end,
          isFirst: true,
          isLast: true,
          isMiddle: false,
          originalTaskId: task._id
        }
      }
    ];
  }

  const segments = [];
  let cursor = new Date(start);
  let dayIndex = 0;

  while (true) {
    const dayKey = getLocalDateKey(cursor, timeZone);
    const isFirst = dayIndex === 0;
    const isLast = dayKey === endKey;

    let segStart;
    let segEnd;

    if (isFirst) {
      segStart = start;
    } else {
      segStart = getDayStartUtc(dayKey, timeZone);
    }

    if (isLast) {
      segEnd = end;
    } else {
      segEnd = getDayEndUtc(dayKey, timeZone);
    }

    segments.push({
      ...task,
      _segment: {
        dateKey: dayKey,
        segmentStart: segStart,
        segmentEnd: segEnd,
        isFirst,
        isLast,
        isMiddle: !(isFirst || isLast),
        originalTaskId: task._id
      }
    });

    if (isLast) break;

    const nextDay = new Date(getDayStartUtc(dayKey, timeZone));
    nextDay.setUTCDate(nextDay.getUTCDate() + 1);
    cursor = nextDay;
    dayIndex += 1;
  }

  return segments;
}

export function calculateOverlapColumns(tasks, timeZone) {
  const schedulable = tasks.filter(
    (t) => t.scheduledStart && t.scheduledEnd
  );

  const sorted = [...schedulable].sort(
    (a, b) => new Date(a.scheduledStart).getTime() - new Date(b.scheduledStart).getTime()
  );

  const columnEnds = [];
  for (const task of sorted) {
    const taskStart = new Date(task.scheduledStart).getTime();
    const taskEnd = new Date(task.scheduledEnd).getTime();

    let assignedColumn = -1;
    for (let c = 0; c < columnEnds.length; c += 1) {
      if (taskStart >= columnEnds[c]) {
        assignedColumn = c;
        columnEnds[c] = taskEnd;
        break;
      }
    }
    if (assignedColumn === -1) {
      assignedColumn = columnEnds.length;
      columnEnds.push(taskEnd);
    }
    task._overlapColumn = assignedColumn;
  }

  for (const task of sorted) {
    const tStart = new Date(task.scheduledStart).getTime();
    const tEnd = new Date(task.scheduledEnd).getTime();
    const group = sorted.filter((other) => {
      const oStart = new Date(other.scheduledStart).getTime();
      const oEnd = new Date(other.scheduledEnd).getTime();
      return oStart < tEnd && tStart < oEnd;
    });
    const maxCol = group.reduce((m, t) => Math.max(m, t._overlapColumn ?? 0), 0);
    const total = group.length > 1 ? maxCol + 1 : 1;
    task._overlapTotalColumns = total;
    if (task._overlapColumn >= total) task._overlapColumn = 0;
  }

  return sorted;
}

export function getTaskColumnWidth(totalColumns) {
  if (!totalColumns || totalColumns <= 1) return "100%";
  return `${Math.floor(100 / totalColumns)}%`;
}

export function getTaskColumnLeft(columnIndex, totalColumns) {
  if (!totalColumns || totalColumns <= 1) return "0%";
  return `${Math.floor((columnIndex * 100) / totalColumns)}%`;
}
