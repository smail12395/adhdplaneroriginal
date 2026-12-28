import test from "node:test";
import assert from "node:assert/strict";
import { focusSessionSchema, inboxConvertSchema } from "@adhd-planner/core";

const session = {
  taskId: null,
  startedAt: "2026-12-27T10:00:00.000Z",
  endedAt: "2026-12-27T10:25:00.000Z",
  durationSeconds: 1500,
  outcome: "completed"
};

test("focus sessions accept valid data and optional task links", () => {
  assert.equal(focusSessionSchema.parse(session).durationSeconds, 1500);
  assert.equal(focusSessionSchema.safeParse({ ...session, taskId: "507f1f77bcf86cd799439011" }).success, true);
});

test("focus sessions reject invalid times, duration and task identifiers", () => {
  for (const patch of [
    { endedAt: "2026-12-27T09:00:00.000Z" },
    { durationSeconds: 0 },
    { durationSeconds: 86401 },
    { taskId: "invalid" },
    { outcome: "unknown" }
  ]) assert.equal(focusSessionSchema.safeParse({ ...session, ...patch }).success, false);
});

test("brain dump conversion accepts energy levels", () => {
  assert.equal(inboxConvertSchema.parse({ energyRequired: "low" }).energyRequired, "low");
  assert.equal(inboxConvertSchema.safeParse({ energyRequired: "unknown" }).success, false);
});
