import test from "node:test";
import assert from "node:assert/strict";
import { Task } from "../models/Task.js";
import { taskService } from "./taskService.js";

test("remove all returns the number of tasks deleted for the current account", async t => {
  const remove = t.mock.method(Task, "deleteMany", async () => ({ deletedCount: 3 }));
  const result = await taskService.removeAll("example-user");
  assert.deepEqual(remove.mock.calls[0].arguments, [{ userId: "example-user" }]);
  assert.equal(result.deletedCount, 3);
});
