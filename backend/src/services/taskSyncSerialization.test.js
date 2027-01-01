import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { Task } from "../models/Task.js";

test("Task toJSON strips internal sync fields (keeps /api/v1/tasks contract)", () => {
  const doc = new Task({
    userId: new mongoose.Types.ObjectId(),
    title: "Legacy web task",
    clientId: null,
    deletedAt: null
  });

  const json = doc.toJSON();
  assert.ok(!("clientId" in json), "clientId must be stripped from toJSON");
  assert.ok(!("deletedAt" in json), "deletedAt must be stripped from toJSON");
  assert.equal(json.title, "Legacy web task");
  assert.ok(json._id, "_id must remain for the web API");
});

test("Task with sync clientId still serializes without it in toJSON", () => {
  const doc = new Task({
    userId: new mongoose.Types.ObjectId(),
    title: "Desktop synced task",
    clientId: "client-abc-123",
    deletedAt: null
  });

  const json = doc.toJSON();
  assert.ok(!("clientId" in json), "clientId must be stripped from toJSON even when set");
  assert.ok(!("deletedAt" in json), "deletedAt must be stripped from toJSON even when set");
  assert.equal(json.title, "Desktop synced task");
});
