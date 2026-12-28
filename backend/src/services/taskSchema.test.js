import test from "node:test";
import assert from "node:assert/strict";
import {
  createTaskSchema,
  taskListQuerySchema
} from "@adhd-planner/core";

test("accepts every supported recurrence contract", () => {
  assert.equal(createTaskSchema.parse({ title: "No recurrence" }).recurrence, undefined);
  const patterns = [
    ["daily", undefined],
    ["weekdays", undefined],
    ["weekly", [1]],
    ["selected-weekdays", [1, 3, 5]],
    ["monthly", undefined],
    ["custom", undefined]
  ];

  for (const [frequency, weekdays] of patterns) {
    const result = createTaskSchema.parse({
      title: `Recurring ${frequency}`,
      recurrence: {
        frequency,
        interval: 1,
        weekdays,
        startDate: "2026-01-01T00:00:00.000Z"
      }
    });

    assert.equal(result.recurrence.frequency, frequency);
  }
});

test("rejects invalid task payloads", () => {
  assert.throws(() => createTaskSchema.parse({ title: "" }), /title/);
  assert.throws(
    () =>
      createTaskSchema.parse({
        title: "Invalid schedule",
        scheduledStart: "2026-01-01T10:00:00.000Z",
        scheduledEnd: "2026-01-01T09:00:00.000Z"
      }),
    /scheduledEnd/
  );
});

test("rejects weekly recurrence without weekdays", () => {
  assert.throws(
    () =>
      createTaskSchema.parse({
        title: "Weekly task",
        recurrence: {
          frequency: "weekly",
          interval: 1,
          startDate: "2026-01-01T00:00:00.000Z"
        }
      }),
    /weekdays/
  );
});

test("parses task list filters and pagination", () => {
  const result = taskListQuerySchema.parse({
    status: "todo",
    priority: "high",
    page: "2",
    limit: "20",
    dueFrom: "2026-01-01",
    includeMeta: "true"
  });
  assert.equal(result.page, 2);
  assert.equal(result.limit, 20);
  assert.equal(result.includeMeta, "true");
});
