import test from "node:test";
import assert from "node:assert/strict";
import {
  isValidTimeZone,
  getLocalDayRange,
  getLocalWeekRange,
  getLocalDateKey,
  getRecurrenceDates,
  getTimeZoneParts
} from "@adhd-planner/core";

test("validates IANA timezone identifiers", () => {
  assert.equal(isValidTimeZone("Africa/Casablanca"), true);
  assert.equal(isValidTimeZone("America/New_York"), true);
  assert.equal(isValidTimeZone("Not/A_Timezone"), false);
});

test("calculates New York local day boundaries in UTC", () => {
  const date = new Date("2026-01-15T12:00:00.000Z");
  const range = getLocalDayRange(date, "America/New_York");
  assert.equal(range.start.toISOString(), "2026-01-15T05:00:00.000Z");
  assert.equal(range.end.toISOString(), "2026-01-16T05:00:00.000Z");
});

test("calculates Casablanca local date keys", () => {
  const date = new Date("2026-01-15T12:00:00.000Z");
  const range = getLocalDayRange(date, "Africa/Casablanca");
  assert.equal(getLocalDateKey(range.start, "Africa/Casablanca"), "2026-01-15");
  assert.equal(getLocalDateKey(range.end, "Africa/Casablanca"), "2026-01-16");
});

test("calculates Monday-start week boundaries in New York", () => {
  const range = getLocalWeekRange(
    new Date("2026-01-15T12:00:00.000Z"),
    "America/New_York",
    1
  );
  assert.equal(range.start.toISOString(), "2026-01-12T05:00:00.000Z");
  assert.equal(range.end.toISOString(), "2026-01-19T05:00:00.000Z");
});

test("generates deterministic selected-weekday occurrences", () => {
  const dates = getRecurrenceDates(
    {
      frequency: "selected-weekdays",
      interval: 1,
      weekdays: [1, 3, 5],
      startDate: "2026-01-12T00:00:00.000Z"
    },
    new Date("2026-01-12T00:00:00.000Z"),
    new Date("2026-01-20T00:00:00.000Z"),
    "America/New_York"
  );
  assert.deepEqual(
    dates.map((date) => date.toISOString()),
    [
      "2026-01-12T05:00:00.000Z",
      "2026-01-14T05:00:00.000Z",
      "2026-01-16T05:00:00.000Z",
      "2026-01-19T05:00:00.000Z"
    ]
  );
});

test("rejects invalid dates before timezone formatting", () => {
  assert.throws(
    () => getTimeZoneParts("not-a-date", "America/New_York"),
    /Invalid date/
  );
  assert.throws(
    () => getTimeZoneParts(new Date("invalid"), "America/New_York"),
    /Invalid date/
  );
});

test("generates supported recurrence patterns", () => {
  const from = new Date("2026-01-01T00:00:00.000Z");
  const to = new Date("2026-02-10T00:00:00.000Z");
  const patterns = [
    ["daily", 2, undefined],
    ["weekdays", 1, undefined],
    ["weekly", 1, [1]],
    ["monthly", 1, undefined],
    ["custom", 3, undefined]
  ];

  for (const [frequency, interval, weekdays] of patterns) {
    const dates = getRecurrenceDates(
      {
        frequency,
        interval,
        weekdays,
        startDate: "2026-01-01T00:00:00.000Z"
      },
      from,
      to,
      "Africa/Casablanca"
    );
    assert.ok(dates.length > 0, `${frequency} should generate occurrences`);
  }
});
