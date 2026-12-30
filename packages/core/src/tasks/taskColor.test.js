import test from "node:test";
import assert from "node:assert/strict";
import { randomTaskColor, taskColor, taskPaint, TASK_COLOR_PATTERN } from "./taskColor.js";
import { createTaskSchema, updateTaskSchema } from "../schemas/taskSchema.js";

test("generated colors are valid and legacy colors are stable", () => {
  for (let i = 0; i < 100; i++) assert.match(randomTaskColor(), TASK_COLOR_PATTERN);
  assert.equal(taskColor({ _id: "legacy-1" }), taskColor({ _id: "legacy-1" }));
});
test("task colors are accepted and malformed colors rejected on create and update", () => {
  assert.equal(createTaskSchema.parse({ title: "Test", color: "#ABCDEF" }).color, "#abcdef");
  assert.equal(updateTaskSchema.parse({ color: "#abcdef" }).color, "#abcdef");
  assert.equal(updateTaskSchema.safeParse({ color: "red" }).success, false);
});
test("edges darken the same color family in both themes", () => {
  const blue = { color: "#a8bce0" };
  const light = taskPaint(blue), dark = taskPaint(blue, true);
  assert.equal(light.background, blue.color);
  for (const paint of [light, dark]) {
    assert.match(paint.edge, TASK_COLOR_PATTERN);
    const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    const bg = rgb(paint.background), edge = rgb(paint.edge);
    assert.ok(edge.reduce((a,b) => a+b, 0) < bg.reduce((a,b) => a+b, 0));
    assert.ok(edge[2] > edge[0] && bg[2] > bg[0]);
  }
});

test("extreme custom colors retain a visible edge", () => {
  for (const color of ["#000000", "#ffffff", "#ff0000"]) {
    const { background, edge, text } = taskPaint({ color });
    assert.notEqual(background, edge);
    assert.ok(["#000000", "#ffffff"].includes(text));
  }
});
