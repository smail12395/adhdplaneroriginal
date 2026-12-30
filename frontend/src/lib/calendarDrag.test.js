import test from "node:test";
import assert from "node:assert/strict";
import { calendarDropTarget, movedSchedule, existingTaskSchedules } from "./calendarDrag.js";

test("selected tasks receive consecutive schedules using estimates or defaults", () => {
  const result = existingTaskSchedules([{ _id: "a", estimatedMinutes: 45 }, { _id: "b" }], "2026-01-15", 540, "UTC");
  assert.equal(result[0].patch.scheduledStart, "2026-01-15T09:00:00.000Z");
  assert.equal(result[0].patch.scheduledEnd, result[1].patch.scheduledStart);
  assert.equal(result[1].patch.scheduledEnd, "2026-01-15T10:15:00.000Z");
});

const drag = {
  start: "2026-01-15T18:00:00.000Z",
  end: "2026-01-15T19:30:00.000Z",
  grabOffsetMinutes: 15
};

test("timeline drops account for the grab position and reject outside targets", () => {
  const column = {
    dataset: { key: "2026-01-16" },
    getBoundingClientRect: () => ({ top: 100, bottom: 1540, height: 1440 })
  };
  const element = { closest: selector => selector === ".day-column" ? column : null };
  assert.deepEqual(calendarDropTarget(element, 715, drag, "UTC"),
    { dateKey: "2026-01-16", minutes: 600, kind: "time" });
  assert.equal(calendarDropTarget(element, 1600, drag, "UTC"), null);
  assert.equal(calendarDropTarget(null, 715, drag, "UTC"), null);
});

test("month drops retain the local start time and duration", () => {
  const day = { dataset: { monthDay: "2026-01-16" } };
  const element = { closest: selector => selector === "[data-month-day]" ? day : null };
  const target = calendarDropTarget(element, 0, drag, "America/New_York");
  assert.equal(target.minutes, 780);
  const result = movedSchedule(drag, target, "America/New_York");
  assert.equal(result.scheduledStart, "2026-01-16T18:00:00.000Z");
  assert.equal(result.scheduledEnd, "2026-01-16T19:30:00.000Z");
});

test("moving across daylight saving preserves elapsed duration", () => {
  const result = movedSchedule(drag, { dateKey: "2026-03-08", minutes: 90 }, "America/New_York");
  assert.equal(new Date(result.scheduledEnd) - new Date(result.scheduledStart), 90 * 60000);
});
