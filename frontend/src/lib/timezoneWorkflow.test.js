import test from "node:test";
import assert from "node:assert/strict";
import { dayRange, weekDays, monthGrid, splitTaskIntoDays } from "./calendarUtils.js";
import { timelineDay, axisMinute, axisInstant, axisLabel } from "./timelineAxis.js";
import { createServerClock } from "./serverClock.js";
import { calendarDropTarget, movedSchedule } from "./calendarDrag.js";

test("calendar ranges follow selected dates west and east of UTC", () => {
  for (const zone of ["America/New_York", "Asia/Tokyo", "Asia/Kathmandu", "Australia/Sydney", "Africa/Casablanca", "Europe/London"]) {
    assert.equal(dayRange("2026-01-15", zone).start.getTime(), timelineDay("2026-01-15", zone).startMs);
    const week = weekDays("2026-01-19", zone, 1);
    assert.equal(week.days[0].key, "2026-01-19");
    assert.equal(week.days[6].key, "2026-01-25");
    assert.equal(week.days.length, 7);
    const grid = monthGrid(2026, 11, zone, 1).grid;
    assert.ok(grid.every(row => row.length === 7));
    assert.equal(grid.flat().filter(d => d.inMonth).length, 30);
  }
  assert.equal(dayRange("2026-01-15", "America/New_York").start.toISOString(), "2026-01-15T05:00:00.000Z");
});

test("timeline distinguishes repeated hours and splits tasks across fallback", () => {
  const zone = "America/New_York";
  const day = timelineDay("2026-11-01", zone);
  assert.equal(day.minutes, 1500);
  assert.equal(timelineDay("2026-03-08", zone).minutes, 1380);
  assert.equal(axisMinute("2026-11-01T06:30:00Z", day), 150);
  assert.notEqual(axisLabel(axisInstant(day, 90), zone, "24h", true), axisLabel(axisInstant(day, 150), zone, "24h", true));
  const segments = splitTaskIntoDays({
    scheduledStart: "2026-11-02T04:30:00Z", scheduledEnd: "2026-11-02T06:00:00Z"
  }, zone);
  assert.deepEqual(segments.map(s => s._segment.dateKey), ["2026-11-01", "2026-11-02"]);
  const column = { dataset: { key: "2026-11-01", startMs: String(day.startMs), dayMinutes: "1500" },
    getBoundingClientRect: () => ({ top: 0, bottom: 1500, height: 1500 }) };
  const target = calendarDropTarget({ closest: () => column }, 150, {}, zone);
  assert.equal(movedSchedule({ start: "2026-11-01T05:30:00Z", end: "2026-11-01T06:00:00Z" }, target, zone).scheduledStart, "2026-11-01T06:30:00.000Z");
});

test("server clock uses monotonic elapsed time despite device clock changes", () => {
  let wall = 0, mono = 100;
  const clock = createServerClock({ wallNow: () => wall, monotonicNow: () => mono });
  assert.equal(clock.now(), 0);
  assert.equal(clock.sample("2026-01-15T12:00:00Z", 80, 100), true);
  wall = 999999999;
  mono = 1100;
  assert.equal(clock.now(), Date.parse("2026-01-15T12:00:00Z") + 1010);
  assert.equal(clock.sample("invalid", 1, 2), false);
});
