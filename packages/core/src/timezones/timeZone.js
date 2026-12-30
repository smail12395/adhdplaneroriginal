const DATE_FORMATTER_CACHE = new Map();
const VALID_ZONE_CACHE = new Map();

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
  if (typeof timeZone !== "string" || !timeZone.trim() || timeZone.length > 100) return false;
  if (VALID_ZONE_CACHE.has(timeZone)) return VALID_ZONE_CACHE.get(timeZone);
  let valid;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    valid = true;
  } catch {
    valid = false;
  }
  if (VALID_ZONE_CACHE.size >= 512) VALID_ZONE_CACHE.clear();
  VALID_ZONE_CACHE.set(timeZone, valid);
  return valid;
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
  // Check offsets on both sides of a transition. For repeated wall times
  // choose the earlier instant. For gaps, move forward by the gap.
  const offsets = new Set([-36, 0, 36].map(hours =>
    getTimeZoneOffset(new Date(utcGuess + hours * 3600000), timeZone)
  ));
  const candidates = [...offsets].map(offset => {
    const instant = utcGuess - offset;
    return { instant, wall: instant + getTimeZoneOffset(new Date(instant), timeZone) };
  });
  const exact = candidates.filter(candidate => candidate.wall === utcGuess);
  if (exact.length) return new Date(Math.min(...exact.map(candidate => candidate.instant)));
  const after = candidates.filter(candidate => candidate.wall > utcGuess)
    .sort((a, b) => a.wall - b.wall || a.instant - b.instant);
  if (after.length) return new Date(after[0].instant);
  throw new RangeError("Unable to resolve local time");
}

export function dateKeyParts(key) {
  if (typeof key !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(key)) throw new RangeError("Invalid date key");
  const [year, month, day] = key.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() + 1 !== month || date.getUTCDate() !== day) {
    throw new RangeError("Invalid date key");
  }
  return { year, month, day };
}

export function addLocalDays(key, days) {
  const { year, month, day } = dateKeyParts(key);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

export function localDateRange(key, timeZone) {
  const start = zonedDateTimeToUtc(dateKeyParts(key), timeZone);
  const end = zonedDateTimeToUtc(dateKeyParts(addLocalDays(key, 1)), timeZone);
  return { start, end };
}

export function localWeekStart(key, firstDayOfWeek = 1) {
  const { year, month, day } = dateKeyParts(key);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return addLocalDays(key, -((weekday - firstDayOfWeek + 7) % 7));
}

export function getLocalDayRange(date, timeZone) {
  return localDateRange(getLocalDateKey(date, timeZone), timeZone);
}

export function getLocalWeekRange(date, timeZone, firstDayOfWeek = 1) {
  const key = localWeekStart(getLocalDateKey(date, timeZone), firstDayOfWeek);
  return {
    start: zonedDateTimeToUtc(dateKeyParts(key), timeZone),
    end: zonedDateTimeToUtc(dateKeyParts(addLocalDays(key, 7)), timeZone)
  };
}

export function getLocalDateKey(date, timeZone) {
  const local = getTimeZoneParts(date, timeZone);
  return `${local.year}-${String(local.month).padStart(2, "0")}-${String(local.day).padStart(2, "0")}`;
}
