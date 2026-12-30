// Work in elapsed minutes on the same axis as the timeline, including DST days.
export function resizeSchedule({ start, end, dayStart, dayMinutes, edge, minute }) {
  const startMs = new Date(start).getTime();
  const endMs = new Date(end).getTime();
  if (!Number.isFinite(startMs + endMs + dayStart + dayMinutes + minute) || endMs <= startMs || dayMinutes <= 0) return null;
  const dayEnd = dayStart + dayMinutes * 60000;
  const minimum = Math.min(15, (endMs - startMs) / 60000) * 60000;
  const target = dayStart + Math.round(minute) * 60000;
  const nextStart = edge === "top" ? Math.max(dayStart, Math.min(target, endMs - minimum, dayEnd)) : startMs;
  const nextEnd = edge === "bottom" ? Math.min(dayEnd, Math.max(target, startMs + minimum, dayStart)) : endMs;
  if (nextEnd <= nextStart) return null;
  const changed = edge === "top" ? nextStart !== startMs : nextEnd !== endMs;
  const patch = !changed ? null : edge === "top"
    ? { scheduledStart: new Date(nextStart).toISOString() }
    : { scheduledEnd: new Date(nextEnd).toISOString() };
  const visibleStart = Math.max(dayStart, nextStart);
  const visibleEnd = Math.min(dayEnd, nextEnd);
  return { patch, topMinutes: (visibleStart - dayStart) / 60000,
    heightMinutes: Math.max(0, visibleEnd - visibleStart) / 60000 };
}
