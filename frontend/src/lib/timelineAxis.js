import { localDateRange } from "@adhd-planner/core";

const labelFormatters = new Map();
export function timelineDay(dateKey, timeZone) {
  const { start, end } = localDateRange(dateKey, timeZone);
  const startMs = start.getTime();
  const minutes = (end - start) / 60000;
  return { startMs, endMs: end.getTime(), minutes };
}

export function axisMinute(instant, day) {
  return (new Date(instant).getTime() - day.startMs) / 60000;
}

export function axisInstant(day, minute) {
  return new Date(day.startMs + minute * 60000);
}

export function axisLabel(instant, timeZone, timeFormat, showOffset = false) {
  const key = `${timeZone}:${timeFormat}:${showOffset}`;
  if (!labelFormatters.has(key)) labelFormatters.set(key, new Intl.DateTimeFormat("en-US", {
      timeZone, hour: timeFormat === "12h" ? "numeric" : "2-digit",
      minute: "2-digit", hourCycle: timeFormat === "12h" ? "h12" : "h23",
      ...(showOffset ? { timeZoneName: "shortOffset" } : {})
    }));
  return labelFormatters.get(key).format(instant).replace(/[\u00a0\u202f]/g, " ");
}
