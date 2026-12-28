import test from "node:test";
import assert from "node:assert/strict";
import { rankTasks } from "@adhd-planner/core";
import { taskService } from "./taskService.js";
import { taskRepository } from "../repositories/taskRepository.js";

test("rankTasks excludes completed tasks and returns highest scores first", () => {
  const tasks = [
    { title: "Low", priority: "low", status: "todo", energyRequired: "low", estimatedMinutes: 10 },
    { title: "High", priority: "high", status: "todo", energyRequired: "medium", estimatedMinutes: 20 },
    { title: "Done", priority: "high", status: "completed", energyRequired: "medium", estimatedMinutes: 10 }
  ];
  const result = rankTasks(tasks, { energyLevel: "medium", availableMinutes: 30 }, 2);
  assert.equal(result.length, 2);
  assert.equal(result[0].title, "High");
  assert.ok(result[0].score > result[1].score);
});

test("task list always scopes repository filters by authenticated user", async () => {
  const originalList = taskRepository.list;
  let received;
  taskRepository.list = (filters) => {
    received = filters;
    return Promise.resolve([]);
  };

  try {
    await taskService.list({ status: "todo", limit: "20" }, "user-1");
    assert.equal(received.userId, "user-1");
    assert.equal(received.status, "todo");
    assert.equal(received.limit, 20);
  } finally {
    taskRepository.list = originalList;
  }
});

test("task list page returns total and pagination metadata", async () => {
  const originalList = taskRepository.list;
  const originalCount = taskRepository.count;
  taskRepository.list = () => Promise.resolve([{ _id: "task-1" }]);
  taskRepository.count = () => Promise.resolve(21);

  try {
    const result = await taskService.listPage(
      { page: "2", limit: "20", includeMeta: "true" },
      "user-1"
    );
    assert.equal(result.tasks.length, 1);
    assert.deepEqual(result.meta, {
      total: 21,
      page: 2,
      limit: 20,
      totalPages: 2
    });
  } finally {
    taskRepository.list = originalList;
    taskRepository.count = originalCount;
  }
});
