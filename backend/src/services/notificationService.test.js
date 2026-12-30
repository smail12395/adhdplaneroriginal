import test from "node:test";
import assert from "node:assert/strict";
import { User } from "../models/User.js";
import { Notification } from "../models/Notification.js";
import { createReminderService, notificationDay, notificationStore } from "./notificationService.js";

const now = new Date("2026-01-15T02:00:00Z");
const user = { timeZone: "America/New_York" };
const tasks = ["Documentation", "Algorithms", "Groceries", "Dentist"].map((title, i) => ({
  _id: String(i), title, status: "todo", scheduledStart: new Date("2026-01-14T15:00:00Z")
}));

function fixture(profile = user) {
  const records = new Map();
  const service = createReminderService({
    loadUser: async () => profile,
    loadTasks: async () => tasks,
    delivery: { deliver: async batch => {
      let count = 0;
      for (const record of batch) {
        const key = [record.user, record.task, record.localDate, record.type].join("/");
        if (!records.has(key)) { records.set(key, record); count++; }
      }
      return count;
    } }
  });
  return { service, records };
}

test("new users default to notifications enabled and legacy users receive reminders", async () => {
  assert.equal(new User({ name: "Example", email: "example@example.com" }).preferences.notifications, true);
  const { service } = fixture();
  assert.equal(await service.syncDaily("user", now), 4);
});

test("disabled notifications do not generate records", async () => {
  const { service, records } = fixture({ ...user, preferences: { notifications: false } });
  assert.equal(await service.syncDaily("user", now), 0);
  assert.equal(records.size, 0);
});

test("completed and archived tasks are excluded and repeated sync is idempotent", async () => {
  const { service, records } = fixture();
  assert.equal(await service.syncDaily("user", now), 4);
  assert.equal(await service.syncTask("user", { ...tasks[0], status: "completed" }, now), 0);
  assert.equal(await service.syncTask("user", { ...tasks[0], status: "archived" }, now), 0);
  assert.equal(await service.syncDaily("user", now), 0);
  assert.equal(records.size, 4);
});

test("simultaneous syncs and tasks scheduled later use the same deduplication key", async () => {
  const { service, records } = fixture();
  const counts = await Promise.all([service.syncDaily("user", now), service.syncDaily("user", now)]);
  assert.equal(counts.reduce((a, b) => a + b, 0), 4);
  assert.equal(await service.syncTask("user", { ...tasks[0], _id: "later" }, now), 1);
  assert.equal(records.size, 5);
});

test("local dates and DST boundaries determine eligibility", async () => {
  const day = notificationDay(user, now);
  assert.equal(day.localDate, "2026-01-14");
  assert.equal(day.start.toISOString(), "2026-01-14T05:00:00.000Z");
  const dst = notificationDay(user, new Date("2026-03-08T12:00:00Z"));
  assert.equal((dst.end - dst.start) / 3600000, 23);
  const { service } = fixture();
  assert.equal(await service.syncTask("user", { ...tasks[0], scheduledStart: day.end }, now), 0);
  assert.equal(await service.syncTask("user", {
    ...tasks[0], scheduledStart: new Date(day.start - 60000), scheduledEnd: new Date(+day.start + 60000)
  }, now), 1);
});

test("storage uses indexed unique keys and bulk upserts", async t => {
  const indexes = Notification.schema.indexes();
  assert.ok(indexes.some(([keys, options]) => options.unique &&
    JSON.stringify(keys) === JSON.stringify({ user: 1, task: 1, localDate: 1, type: 1 })));
  t.mock.method(Notification, "init", async () => {});
  const bulk = t.mock.method(Notification, "bulkWrite", async () => ({ upsertedCount: 1 }));
  const record = { user: "user", task: "task", localDate: "2026-01-14", type: "task_reminder" };
  assert.equal(await notificationStore.insertMissing([record]), 1);
  const [operations, options] = bulk.mock.calls[0].arguments;
  assert.deepEqual(operations[0].updateOne.update, { $setOnInsert: record });
  assert.equal(operations[0].updateOne.upsert, true);
  assert.equal(options.ordered, false);
});
