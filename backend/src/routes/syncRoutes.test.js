import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";

process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET = "test-access-secret";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret";
process.env.CLIENT_ORIGIN = "http://localhost:5173";
process.env.FRONTEND_URL = "http://localhost:5173";

const { default: app } = await import("../app.js");
const { User } = await import("../models/User.js");
const { Task } = await import("../models/Task.js");
const { SyncOperation } = await import("../models/SyncOperation.js");

test("sync push creates a task without relying on Model.create().lean()", async (t) => {
  const userId = new mongoose.Types.ObjectId();
  const accessToken = jwt.sign(
    { sub: userId.toString(), email: "sync-test@example.com" },
    process.env.JWT_ACCESS_SECRET,
    { expiresIn: "15m" }
  );

  const fakeUser = {
    _id: userId,
    isActive: true,
    toJSON() {
      return { _id: userId, email: "sync-test@example.com", isActive: true };
    }
  };
  t.mock.method(User, "findById", async () => fakeUser);

  const createdDoc = {
    _id: new mongoose.Types.ObjectId(),
    clientId: "client-task-1",
    userId,
    title: "Synced task",
    status: "todo",
    priority: "medium",
    updatedAt: new Date(),
    createdAt: new Date()
  };
  t.mock.method(Task, "findOne", () => ({ lean: async () => null }));
  t.mock.method(Task, "create", async (data) => ({ ...createdDoc, ...data }));
  t.mock.method(SyncOperation, "findOne", () => ({ lean: async () => null }));
  t.mock.method(SyncOperation, "create", async () => ({}));
  t.mock.method(SyncOperation, "updateOne", async () => ({}));

  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const response = await fetch(`${baseUrl}/api/v1/sync/push`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
        "X-Client-Type": "native"
      },
      body: JSON.stringify({
        operations: [{
          id: "op-1",
          entityId: "client-task-1",
          opType: "create",
          idempotencyKey: "op-1",
          payload: {
            id: "client-task-1",
            title: "Synced task",
            status: "todo",
            priority: "medium"
          }
        }]
      })
    });

    const text = await response.text();
    assert.equal(response.status, 200, text);
    const body = JSON.parse(text);
    assert.equal(body.data.results[0].status, "synced", JSON.stringify(body.data.results[0]));
    assert.equal(body.data.results[0].task.id, "client-task-1");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});