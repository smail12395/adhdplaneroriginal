import {
  getLocalDateKey,
  zonedDateTimeToUtc
} from "../timezones/timeZone.js";

function dateDiffDays(a, b) {
  return Math.round((b - a) / 86_400_000);
}

function localDateFromKey(key) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function getRecurrenceDates(recurrence, from, to, timeZone) {
  const rangeStart = localDateFromKey(getLocalDateKey(from, timeZone));
  const rangeEnd = localDateFromKey(getLocalDateKey(to, timeZone));
  const recurrenceStart = localDateFromKey(
    getLocalDateKey(new Date(recurrence.startDate), timeZone)
  );
  const recurrenceEnd = recurrence.endDate
    ? localDateFromKey(getLocalDateKey(new Date(recurrence.endDate), timeZone))
    : rangeEnd;
  const interval = recurrence.interval || 1;
  const weekdays = recurrence.weekdays || [];
  const dates = [];

  for (
    let cursor = new Date(rangeStart);
    cursor <= rangeEnd && cursor <= recurrenceEnd;
    cursor = new Date(cursor.getTime() + 86_400_000)
  ) {
    if (cursor < recurrenceStart) continue;

    const diffDays = dateDiffDays(recurrenceStart, cursor);
    const weekday = cursor.getUTCDay();
    let matches = false;

    if (recurrence.frequency === "daily") {
      matches = diffDays % interval === 0;
    } else if (recurrence.frequency === "weekdays") {
      matches = weekday >= 1 && weekday <= 5;
    } else if (recurrence.frequency === "custom") {
      matches = diffDays % interval === 0;
    } else if (
      recurrence.frequency === "weekly" ||
      recurrence.frequency === "selected-weekdays"
    ) {
      const weekDiff = Math.floor(diffDays / 7);
      matches =
        weekDiff % interval === 0 &&
        weekdays.includes(weekday);
    } else if (recurrence.frequency === "monthly") {
      const monthDiff =
        (cursor.getUTCFullYear() - recurrenceStart.getUTCFullYear()) * 12 +
        cursor.getUTCMonth() -
        recurrenceStart.getUTCMonth();
      matches =
        monthDiff % interval === 0 &&
        cursor.getUTCDate() === recurrenceStart.getUTCDate();
    }

    if (matches) {
      const local = {
        year: cursor.getUTCFullYear(),
        month: cursor.getUTCMonth() + 1,
        day: cursor.getUTCDate()
      };
      dates.push(zonedDateTimeToUtc(local, timeZone));
    }
  }

  return dates;
}
