import test from "node:test";
import assert from "node:assert/strict";
import { resizeSchedule } from "./calendarResize.js";
import { timelineDay } from "./timelineAxis.js";

const day = timelineDay("2026-01-15", "America/New_York");
const base = {
  start: "2026-01-15T14:00:00Z", end: "2026-01-15T15:00:00Z",
  dayStart: day.startMs, dayMinutes: day.minutes
};

test("top and bottom handles change the correct endpoint", () => {
  assert.deepEqual(resizeSchedule({ ...base, edge: "top", minute: 510 }).patch,
    { scheduledStart: "2026-01-15T13:30:00.000Z" });
  assert.deepEqual(resizeSchedule({ ...base, edge: "bottom", minute: 630 }).patch,
    { scheduledEnd: "2026-01-15T15:30:00.000Z" });
});

test("resize clamps duration and day boundaries and ignores unchanged times", () => {
  assert.equal(resizeSchedule({ ...base, edge: "top", minute: 800 }).patch.scheduledStart, "2026-01-15T14:45:00.000Z");
  assert.equal(resizeSchedule({ ...base, edge: "bottom", minute: 0 }).patch.scheduledEnd, "2026-01-15T14:15:00.000Z");
  assert.equal(resizeSchedule({ ...base, edge: "top", minute: 540 }).patch, null);
  assert.equal(resizeSchedule({ ...base, edge: "bottom", minute: 2000 }).patch.scheduledEnd, new Date(day.endMs).toISOString());
});

test("resize follows elapsed minutes through repeated hours", () => {
  const fall = timelineDay("2026-11-01", "America/New_York");
  const result = resizeSchedule({
    start: "2026-11-01T05:30:00Z", end: "2026-11-01T06:30:00Z",
    dayStart: fall.startMs, dayMinutes: fall.minutes, edge: "bottom", minute: 165
  });
  assert.equal(result.patch.scheduledEnd, "2026-11-01T06:45:00.000Z");
  assert.equal(result.heightMinutes, 75);
});
