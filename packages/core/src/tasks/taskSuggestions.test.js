import test from "node:test";
import assert from "node:assert/strict";
import { rankTasks } from "./taskLogic.js";
import {
  DEFAULT_SUGGESTION_PREFERENCES,
  buildSuggestionPreferencesPatch,
  normalizeAvailableTime,
  readSuggestionPreferences
} from "./suggestionPreferences.js";
import { preferencesUpdateSchema } from "../schemas/userSchema.js";

const NOW = new Date("2027-01-15T12:00:00.000Z").getTime();

function task(overrides = {}) {
  return {
    _id: Math.random().toString(36).slice(2),
    title: "Task",
    priority: "medium",
    status: "todo",
    energyRequired: "medium",
    estimatedMinutes: 20,
    ...overrides
  };
}

test("low energy prioritizes low-energy tasks then medium then high", () => {
  const tasks = [
    task({ title: "High", energyRequired: "high", priority: "high" }),
    task({ title: "Medium", energyRequired: "medium", priority: "medium" }),
    task({ title: "Low", energyRequired: "low", priority: "low" })
  ];
  const result = rankTasks(tasks, { energyLevel: "low", availableMinutes: 60, now: NOW }, 3);
  assert.deepEqual(result.map((item) => item.title), ["Low", "Medium", "High"]);
});

test("medium energy ranks medium tasks first and still considers low and high", () => {
  const tasks = [
    task({ title: "High", energyRequired: "high", priority: "high" }),
    task({ title: "Medium", energyRequired: "medium", priority: "medium" }),
    task({ title: "Low", energyRequired: "low", priority: "low" })
  ];
  const result = rankTasks(tasks, { energyLevel: "medium", availableMinutes: 60, now: NOW }, 3);
  assert.deepEqual(result.map((item) => item.title), ["Medium", "High", "Low"]);
});

test("high energy allows all levels and prioritizes high-energy tasks", () => {
  const tasks = [
    task({ title: "Low", energyRequired: "low", priority: "low" }),
    task({ title: "Medium", energyRequired: "medium", priority: "medium" }),
    task({ title: "High", energyRequired: "high", priority: "high" })
  ];
  const result = rankTasks(tasks, { energyLevel: "high", availableMinutes: 60, now: NOW }, 3);
  assert.deepEqual(result.map((item) => item.title), ["High", "Medium", "Low"]);
});

test("excludes completed, archived, deleted and too-long tasks", () => {
  const tasks = [
    task({ title: "Done", status: "completed" }),
    task({ title: "Archived", status: "archived" }),
    task({ title: "Deleted", deletedAt: new Date(NOW).toISOString() }),
    task({ title: "Too long", estimatedMinutes: 120 }),
    task({ title: "Fits", estimatedMinutes: 20 })
  ];
  const result = rankTasks(tasks, { energyLevel: "medium", availableMinutes: 30, now: NOW }, 10);
  assert.deepEqual(result.map((item) => item.title), ["Fits"]);
});

test("flexible tasks without a duration are included safely", () => {
  const tasks = [
    task({ title: "No estimate", estimatedMinutes: null }),
    task({ title: "Missing energy", energyRequired: undefined, estimatedMinutes: 15 }),
    task({ title: "Both missing", energyRequired: undefined, estimatedMinutes: undefined })
  ];
  const result = rankTasks(tasks, { energyLevel: "low", availableMinutes: 30, now: NOW }, 10);
  assert.equal(result.length, 3);
  assert.ok(result.every((item) => Number.isFinite(item.score)));
});

test("does not break on missing or invalid availability", () => {
  const tasks = [task({ title: "Any" }), task({ title: "Long", estimatedMinutes: 500 })];
  assert.equal(rankTasks(tasks, { energyLevel: "low", now: NOW }, 10).length, 2);
  assert.equal(rankTasks(tasks, { energyLevel: "low", availableMinutes: null, now: NOW }, 10).length, 2);
  assert.equal(rankTasks(tasks, { energyLevel: "low", availableMinutes: 0, now: NOW }, 10).length, 2);
});

test("priority breaks ties when energy and time are equivalent", () => {
  const tasks = [
    task({ title: "Low priority", priority: "low" }),
    task({ title: "High priority", priority: "high" })
  ];
  const result = rankTasks(tasks, { energyLevel: "medium", availableMinutes: 30, now: NOW }, 10);
  assert.equal(result[0].title, "High priority");
});

test("overdue tasks outrank future tasks with the same priority", () => {
  const tasks = [
    task({ title: "Future", dueDate: new Date(NOW + 30 * 24 * 60 * 60 * 1000).toISOString() }),
    task({ title: "Overdue", dueDate: new Date(NOW - 86400000).toISOString() })
  ];
  const result = rankTasks(tasks, { energyLevel: "medium", availableMinutes: 30, now: NOW }, 10);
  assert.equal(result[0].title, "Overdue");
});

test("a fitting subtask can be suggested when the parent does not fit", () => {
  const parent = task({ title: "Parent", estimatedMinutes: 120 });
  const child = task({ title: "Child step", estimatedMinutes: 15, parentTaskId: parent._id });
  const result = rankTasks([parent, child], { energyLevel: "medium", availableMinutes: 30, now: NOW }, 10);
  assert.deepEqual(result.map((item) => item.title), ["Child step"]);
});

test("returns at most the requested limit and never mutates the input", () => {
  const tasks = Array.from({ length: 8 }, (_, index) => task({ title: `Task ${index}` }));
  const snapshot = tasks.map((item) => item._id);
  const result = rankTasks(tasks, { energyLevel: "medium", availableMinutes: 30, now: NOW }, 3);
  assert.equal(result.length, 3);
  assert.deepEqual(tasks.map((item) => item._id), snapshot);
  assert.ok(tasks.every((item) => item.score === undefined));
});

test("reads saved suggestion preferences with a legacy fallback", () => {
  assert.deepEqual(
    readSuggestionPreferences({ preferences: { suggestionPreferences: { energyLevel: "high", availableTime: 45 } } }),
    { energyLevel: "high", availableTime: 45 }
  );
  assert.deepEqual(
    readSuggestionPreferences({ preferences: { preferredEnergy: "low", defaultPlanningPreferences: { defaultMinutes: 45 } } }),
    { energyLevel: "low", availableTime: 45 }
  );
  assert.deepEqual(readSuggestionPreferences({}), DEFAULT_SUGGESTION_PREFERENCES);
  assert.deepEqual(readSuggestionPreferences(null), DEFAULT_SUGGESTION_PREFERENCES);
});

test("normalizes and clamps preference patches", () => {
  assert.deepEqual(buildSuggestionPreferencesPatch("high", 2000), {
    suggestionPreferences: { energyLevel: "high", availableTime: 1440 }
  });
  assert.deepEqual(buildSuggestionPreferencesPatch("high", 1), {
    suggestionPreferences: { energyLevel: "high", availableTime: 5 }
  });
  assert.deepEqual(buildSuggestionPreferencesPatch("urgent", 10), {
    suggestionPreferences: { energyLevel: "medium", availableTime: 10 }
  });
  assert.equal(normalizeAvailableTime(undefined, 25), 25);
  assert.equal(normalizeAvailableTime("45"), 45);
});

test("validates suggestion preferences in the user schema", () => {
  const parsed = preferencesUpdateSchema.parse({
    preferences: { suggestionPreferences: { energyLevel: "low", availableTime: 45 } }
  });
  assert.deepEqual(parsed.preferences.suggestionPreferences, { energyLevel: "low", availableTime: 45 });
  assert.throws(
    () => preferencesUpdateSchema.parse({ preferences: { suggestionPreferences: { energyLevel: "urgent", availableTime: 45 } } }),
    /energyLevel/
  );
  assert.throws(
    () => preferencesUpdateSchema.parse({ preferences: { suggestionPreferences: { energyLevel: "low", availableTime: 1 } } }),
    /availableTime/
  );
});