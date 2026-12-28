const DATE_FORMATTER_CACHE = new Map();

function getFormatter(timeZone) {
  if (!DATE_FORMATTER_CACHE.has(timeZone)) {
    DATE_FORMATTER_CACHE.set(
      timeZone,
      new Intl.DateTimeFormat("en-US", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23"
      })
    );
  }
  return DATE_FORMATTER_CACHE.get(timeZone);
}

export function isValidTimeZone(timeZone) {
  if (typeof timeZone !== "string" || !timeZone.trim()) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function getTimeZoneParts(date, timeZone) {
  const parsed = date instanceof Date ? date : new Date(date);
  if (!Number.isFinite(parsed.getTime())) {
    throw new RangeError("Invalid date");
  }
  if (!isValidTimeZone(timeZone)) {
    throw new RangeError("Invalid IANA timezone");
  }
  const values = {};
  for (const part of getFormatter(timeZone).formatToParts(parsed)) {
    if (part.type !== "literal") values[part.type] = Number(part.value);
  }
  return {
    year: values.year,
    month: values.month,
    day: values.day,
    hour: values.hour,
    minute: values.minute,
    second: values.second
  };
}

function getTimeZoneOffset(date, timeZone) {
  const parts = getTimeZoneParts(date, timeZone);
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second
  );
  const truncated = date.getTime() - date.getMilliseconds();
  return asUtc - truncated;
}

export function zonedDateTimeToUtc(
  { year, month, day, hour = 0, minute = 0, second = 0 },
  timeZone
) {
  const utcGuess = Date.UTC(year, month - 1, day, hour, minute, second);
  let offset = getTimeZoneOffset(new Date(utcGuess), timeZone);
  let utc = utcGuess - offset;
  const adjustedOffset = getTimeZoneOffset(new Date(utc), timeZone);
  if (adjustedOffset !== offset) {
    offset = adjustedOffset;
    utc = utcGuess - offset;
  }
  return new Date(utc);
}

export function getLocalDayRange(date, timeZone) {
  const local = getTimeZoneParts(date, timeZone);
  const start = zonedDateTimeToUtc(
    { year: local.year, month: local.month, day: local.day },
    timeZone
  );
  const nextLocalDay = new Date(Date.UTC(local.year, local.month - 1, local.day + 1));
  const end = zonedDateTimeToUtc(
    {
      year: nextLocalDay.getUTCFullYear(),
      month: nextLocalDay.getUTCMonth() + 1,
      day: nextLocalDay.getUTCDate()
    },
    timeZone
  );
  return { start, end };
}

export function getLocalWeekRange(date, timeZone, firstDayOfWeek = 1) {
  const local = getTimeZoneParts(date, timeZone);
  const localWeekday = new Date(
    Date.UTC(local.year, local.month - 1, local.day)
  ).getUTCDay();
  const daysFromStart = (localWeekday - firstDayOfWeek + 7) % 7;
  const startLocalDate = new Date(
    Date.UTC(local.year, local.month - 1, local.day - daysFromStart)
  );
  const endLocalDate = new Date(
    Date.UTC(
      startLocalDate.getUTCFullYear(),
      startLocalDate.getUTCMonth(),
      startLocalDate.getUTCDate() + 7
    )
  );
  const start = zonedDateTimeToUtc(
    {
      year: startLocalDate.getUTCFullYear(),
      month: startLocalDate.getUTCMonth() + 1,
      day: startLocalDate.getUTCDate()
    },
    timeZone
  );
  const end = zonedDateTimeToUtc(
    {
      year: endLocalDate.getUTCFullYear(),
      month: endLocalDate.getUTCMonth() + 1,
      day: endLocalDate.getUTCDate()
    },
    timeZone
  );
  return { start, end };
}

export function getLocalDateKey(date, timeZone) {
  const local = getTimeZoneParts(date, timeZone);
  return `${local.year}-${String(local.month).padStart(2, "0")}-${String(local.day).padStart(2, "0")}`;
}
