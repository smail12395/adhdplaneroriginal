import test from "node:test";
import assert from "node:assert/strict";
import { timelineClock } from "./timelineClock.js";

test("formats the same timezone time in 12 and 24 hour formats", () => {
  const date = new Date("2026-01-15T18:50:30Z");
  assert.equal(timelineClock(date, "America/New_York", "12h").label, "1:50 PM");
  assert.equal(timelineClock(date, "America/New_York", "24h").label, "13:50");
  assert.equal(timelineClock(date, "America/New_York").minutes, 830.5);
  assert.equal(timelineClock(date, "UTC").label, "18:50");
});
test("midnight aligns with the start of the timeline", () => {
  assert.deepEqual(timelineClock(new Date("2026-01-15T00:00:00Z"), "UTC"), { minutes: 0, label: "00:00" });
});
