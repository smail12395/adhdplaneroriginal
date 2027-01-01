import test from "node:test";
import assert from "node:assert/strict";
import { buildTaskData, decodeCursor, afterPosition, advancePosition } from "./syncData.js";

test("partial task changes preserve unrelated fields", () => {
  const data = buildTaskData({ color: "#6d7f9c" }, "user", "task", true);
  assert.equal(data.color, "#6d7f9c");
  assert.equal(data.title, undefined);
  assert.equal(data.status, undefined);
  assert.equal(data.priority, undefined);
  assert.throws(() => buildTaskData({}, "user", "task"));
});
test("completion changes set and clear completion time", () => {
  assert.ok(buildTaskData({status:"completed"}, "user", "task", true).completedAt instanceof Date);
  assert.equal(buildTaskData({status:"todo"}, "user", "task", true).completedAt, null);
});
test("cursor tracks independent streams and handles timestamp ties", () => {
  const initial = decodeCursor("2026-01-01T00:00:00.000Z");
  const id = "0123456789abcdef01234567";
  const tasks = advancePosition([{_id:id, updatedAt:"2026-02-01T00:00:00Z"}], "updatedAt", initial.tasks);
  const token = "v1." + Buffer.from(JSON.stringify({tasks, deleted:initial.deleted})).toString("base64url");
  const decoded = decodeCursor(token);
  assert.equal(decoded.tasks.id, id);
  assert.equal(decoded.deleted.time, initial.deleted.time);
  assert.equal(afterPosition("updatedAt", decoded.tasks).$or.length, 2);
  assert.throws(() => decodeCursor("invalid"));
});
