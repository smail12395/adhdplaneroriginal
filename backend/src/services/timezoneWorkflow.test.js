import test from "node:test";
import assert from "node:assert/strict";
import { User } from "../models/User.js";
import {
  addLocalDays, localDateRange, localWeekStart, zonedDateTimeToUtc,
  getLocalDateKey, recurringSchedule
} from "@adhd-planner/core";

test("new users use automatic mode and legacy users retain their timezone", async () => {
  const user = new User({ name: "Example", email: "example@example.com" });
  await user.validate();
  assert.equal(user.timeZoneMode, "automatic");
  assert.equal(user.timeZone, "UTC");
  const legacy = User.hydrate({ name: "Example", email: "example@example.com", timezone: "Asia/Tokyo" }).toJSON();
  assert.equal(legacy.timeZone, "Asia/Tokyo");
  assert.equal(legacy.timeZoneMode, "manual");
  assert.equal("timezone" in legacy, false);
});

test("local dates and weeks work across regions", () => {
  for (const zone of ["America/New_York", "Africa/Casablanca", "Europe/London", "Asia/Tokyo", "Australia/Sydney", "Asia/Kathmandu"]) {
    const range = localDateRange("2026-01-15", zone);
    assert.equal(getLocalDateKey(range.start, zone), "2026-01-15", zone);
    assert.equal(getLocalDateKey(range.end, zone), "2026-01-16", zone);
  }
  assert.equal(localWeekStart("2026-01-19", 1), "2026-01-19");
  assert.equal(addLocalDays("2026-12-31", 1), "2027-01-01");
});

test("DST gaps move forward and repeated times choose the earlier instant", () => {
  const zone = "America/New_York";
  assert.equal((localDateRange("2026-03-08", zone).end - localDateRange("2026-03-08", zone).start) / 3600000, 23);
  assert.equal((localDateRange("2026-11-01", zone).end - localDateRange("2026-11-01", zone).start) / 3600000, 25);
  assert.equal(zonedDateTimeToUtc({ year: 2026, month: 3, day: 8, hour: 2, minute: 30 }, zone).toISOString(), "2026-03-08T07:30:00.000Z");
  assert.equal(zonedDateTimeToUtc({ year: 2026, month: 11, day: 1, hour: 1, minute: 30 }, zone).toISOString(), "2026-11-01T05:30:00.000Z");
});

test("recurring tasks retain local time and elapsed duration across DST", () => {
  const template = {
    scheduledStart: "2026-03-02T14:00:00Z", scheduledEnd: "2026-03-02T15:00:00Z",
    recurrence: { localTime: "09:00" }
  };
  const result = recurringSchedule(template, new Date("2026-03-09T04:00:00Z"), "America/New_York");
  assert.equal(result.scheduledStart.toISOString(), "2026-03-09T13:00:00.000Z");
  assert.equal(result.scheduledEnd.toISOString(), "2026-03-09T14:00:00.000Z");
});
