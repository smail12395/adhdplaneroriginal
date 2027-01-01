import test from "node:test";
import assert from "node:assert/strict";
import { Task } from "../models/Task.js";
import { TaskDeletion } from "../models/TaskDeletion.js";
import { taskService } from "./taskService.js";

test("remove all returns the number of tasks deleted for the current account", async t => {
  t.mock.method(Task, "find", () => ({ select: () => ({ lean: async () => [
    { _id: "a" }, { _id: "b" }, { _id: "c", clientId: "local-c" }
  ] }) }));
  const log = t.mock.method(TaskDeletion, "insertMany", async () => []);
  const remove = t.mock.method(Task, "deleteMany", async () => ({ deletedCount: 3 }));
  const result = await taskService.removeAll("example-user");
  assert.deepEqual(remove.mock.calls[0].arguments, [{ userId: "example-user" }]);
  assert.equal(result.deletedCount, 3);
  assert.deepEqual(log.mock.calls[0].arguments[0].map(x => x.taskId), ["a", "b", "local-c"]);
});
