import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";

process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET = "test-access-secret";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret";
process.env.GOOGLE_CLIENT_ID = "test-client-id";
process.env.GOOGLE_CLIENT_SECRET = "test-client-secret";
process.env.GOOGLE_REDIRECT_URI = "http://localhost:4000/api/v1/auth/google/callback";
process.env.CLIENT_ORIGIN = "http://localhost:5173";
process.env.FRONTEND_URL = "http://localhost:5173";

const { default: app } = await import("../app.js");
const { authService } = await import("../services/authService.js");
const { User } = await import("../models/User.js");
const { FocusSession } = await import("../models/FocusSession.js");

let mongoServer;
let server;
let baseUrl;
let emailCounter = 0;

function uniqueEmail(prefix = "user") {
  emailCounter += 1;
  return `${prefix}-${Date.now()}-${emailCounter}@example.com`;
}

async function api(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });
  const text = await response.text();
  let body = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  return { status: response.status, body, headers: response.headers };
}

async function register(prefix = "user") {
  const email = uniqueEmail(prefix);
  const response = await api("/api/v1/auth/register", {
    method: "POST",
    headers: { "X-Client-Type": "native" },
    body: JSON.stringify({ name: "Test User", email, password: "password123" })
  });
  assert.equal(response.status, 201, JSON.stringify(response.body));
  return {
    email,
    accessToken: response.body.data.accessToken,
    refreshToken: response.body.data.refreshToken,
    user: response.body.data.user
  };
}

function auth(accessToken) {
  return { Authorization: `Bearer ${accessToken}`, "X-Client-Type": "native" };
}

before(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  await mongoServer.stop();
});

test("task CRUD routes remain mounted and scoped to the user", async () => {
  const user = await register("crud");

  const created = await api("/api/v1/tasks", {
    method: "POST",
    headers: auth(user.accessToken),
    body: JSON.stringify({ title: "Write report", priority: "high", category: "work" })
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const taskId = created.body.data.id;
  assert.ok(taskId);

  const list = await api("/api/v1/tasks", { headers: auth(user.accessToken) });
  assert.equal(list.status, 200);
  assert.equal(list.body.data.length, 1);
  assert.equal(list.body.data[0].title, "Write report");

  const updated = await api(`/api/v1/tasks/${taskId}`, {
    method: "PATCH",
    headers: auth(user.accessToken),
    body: JSON.stringify({ status: "completed" })
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.data.status, "completed");

  const removed = await api(`/api/v1/tasks/${taskId}`, {
    method: "DELETE",
    headers: auth(user.accessToken)
  });
  assert.equal(removed.status, 204);

  const missing = await api(`/api/v1/tasks/${taskId}`, { headers: auth(user.accessToken) });
  assert.equal(missing.status, 404);
});

test("sync bootstrap, idempotent push, update, delete and pull work", async () => {
  const user = await register("sync");
  const taskId = crypto.randomUUID();

  const create = await api("/api/v1/sync/push", {
    method: "POST",
    headers: auth(user.accessToken),
    body: JSON.stringify({
      operations: [{
        id: "op-create-1",
        entityType: "task",
        entityId: taskId,
        opType: "create",
        idempotencyKey: "op-create-1",
        baseServerVersion: 0,
        payload: { title: "Synced task", category: "work", status: "todo", priority: "medium" }
      }]
    })
  });
  assert.equal(create.status, 200, JSON.stringify(create.body));
  assert.equal(create.body.data.results[0].status, "synced");
  assert.equal(create.body.data.results[0].task.id, taskId);
  assert.ok(create.body.data.results[0].serverVersion > 0);

  const duplicate = await api("/api/v1/sync/push", {
    method: "POST",
    headers: auth(user.accessToken),
    body: JSON.stringify({
      operations: [{
        id: "op-create-1",
        entityType: "task",
        entityId: taskId,
        opType: "create",
        idempotencyKey: "op-create-1",
        baseServerVersion: 0,
        payload: { title: "Changed by duplicate", category: "work" }
      }]
    })
  });
  assert.equal(duplicate.status, 200);
  assert.equal(duplicate.body.data.results[0].status, "synced");
  assert.equal(duplicate.body.data.results[0].task.title, "Synced task");

  const pull = await api("/api/v1/sync/pull?cursor=1970-01-01T00:00:00.000Z", {
    headers: auth(user.accessToken)
  });
  assert.equal(pull.status, 200);
  assert.equal(pull.body.data.tasks.length, 1);
  assert.equal(pull.body.data.tasks[0].title, "Synced task");
  assert.ok(pull.body.data.cursor);

  const update = await api("/api/v1/sync/push", {
    method: "POST",
    headers: auth(user.accessToken),
    body: JSON.stringify({
      operations: [{
        id: "op-update-1",
        entityType: "task",
        entityId: taskId,
        opType: "update",
        idempotencyKey: "op-update-1",
        baseServerVersion: create.body.data.results[0].serverVersion,
        payload: { title: "Updated task", status: "in-progress" }
      }]
    })
  });
  assert.equal(update.status, 200);
  assert.equal(update.body.data.results[0].status, "synced");
  assert.ok(update.body.data.results[0].serverVersion > create.body.data.results[0].serverVersion);

  const bootstrap = await api("/api/v1/sync/bootstrap", { headers: auth(user.accessToken) });
  assert.equal(bootstrap.status, 200);
  assert.equal(bootstrap.body.data.tasks.length, 1);
  assert.equal(bootstrap.body.data.tasks[0].title, "Updated task");
  assert.ok(bootstrap.body.data.categories.includes("work"));
  assert.ok(bootstrap.body.data.settings.timeZone);
  assert.ok(bootstrap.body.data.cursor);

  const del = await api("/api/v1/sync/push", {
    method: "POST",
    headers: auth(user.accessToken),
    body: JSON.stringify({
      operations: [{
        id: "op-delete-1",
        entityType: "task",
        entityId: taskId,
        opType: "delete",
        idempotencyKey: "op-delete-1",
        payload: { id: taskId }
      }]
    })
  });
  assert.equal(del.status, 200);
  assert.equal(del.body.data.results[0].status, "synced");
  assert.equal(del.body.data.results[0].deleted, true);

  const finalBootstrap = await api("/api/v1/sync/bootstrap", { headers: auth(user.accessToken) });
  assert.equal(finalBootstrap.body.data.tasks.length, 0);
  assert.equal(finalBootstrap.body.data.deleted.length, 1);
  assert.equal(finalBootstrap.body.data.deleted[0].id, taskId);
});

test("sync enforces ownership and bootstrap includes focus sessions", async () => {
  const owner = await register("owner");
  const outsider = await register("outsider");

  const taskId = crypto.randomUUID();
  const create = await api("/api/v1/sync/push", {
    method: "POST",
    headers: auth(owner.accessToken),
    body: JSON.stringify({
      operations: [{
        id: "op-owner-create",
        entityType: "task",
        entityId: taskId,
        opType: "create",
        idempotencyKey: "op-owner-create",
        payload: { title: "Private task", status: "todo" }
      }]
    })
  });
  assert.equal(create.status, 200);

  const asOutsider = await api(`/api/v1/tasks/${taskId}`, { headers: auth(outsider.accessToken) });
  assert.equal(asOutsider.status, 404);

  const outsiderPull = await api("/api/v1/sync/pull?cursor=1970-01-01T00:00:00.000Z", {
    headers: auth(outsider.accessToken)
  });
  assert.equal(outsiderPull.status, 200);
  assert.equal(outsiderPull.body.data.tasks.length, 0);

  const focus = await api("/api/v1/focus-sessions", {
    method: "POST",
    headers: auth(owner.accessToken),
    body: JSON.stringify({
      taskId: null,
      startedAt: new Date().toISOString(),
      endedAt: new Date(Date.now() + 60_000).toISOString(),
      durationSeconds: 60,
      outcome: "completed"
    })
  });
  assert.equal(focus.status, 201, JSON.stringify(focus.body));

  const bootstrap = await api("/api/v1/sync/bootstrap", { headers: auth(owner.accessToken) });
  assert.equal(bootstrap.status, 200);
  assert.equal(bootstrap.body.data.focusSessions.length, 1);
  assert.equal(bootstrap.body.data.focusSessions[0].duration, 60);
});

test("desktop OAuth uses Mongo-backed flow/handoff, PKCE and one-time consumption", async () => {
  const originalExchange = authService.exchangeGoogleCode;
  const email = uniqueEmail("desktop");
  let exchangeOptions;
  authService.exchangeGoogleCode = async (code, verifier, options) => {
    exchangeOptions = options;
    return {
    sub: "google-desktop-test",
    email,
    name: "Desktop Test",
    email_verified: true,
    picture: null
  });

  try {
    const state = crypto.randomBytes(32).toString("base64url");
    const codeVerifier = crypto.randomBytes(32).toString("base64url");
    const desktopCallback = "http://127.0.0.1:43117/callback";

    const start = await api("/api/v1/auth/google/desktop-start", {
      method: "POST",
      headers: { "X-Client-Type": "native" },
      body: JSON.stringify({ state, codeVerifier, desktopCallback })
    });
    assert.equal(start.status, 200, JSON.stringify(start.body));
    assert.match(start.body.data.authorizationUrl, /code_challenge=/);
    assert.doesNotMatch(start.body.data.authorizationUrl, new RegExp(codeVerifier));
    const authorizationUrl = new URL(start.body.data.authorizationUrl);
    assert.equal(
      authorizationUrl.searchParams.get("redirect_uri"),
      `${baseUrl}/api/v1/auth/google/desktop-callback`
    );
    assert.equal(authorizationUrl.searchParams.get("prompt"), "select_account");

    const rejectedCallback = await api("/api/v1/auth/google/desktop/start", {
      method: "POST",
      body: JSON.stringify({
        state: crypto.randomBytes(32).toString("base64url"),
        codeVerifier: crypto.randomBytes(32).toString("base64url"),
        desktopCallback: "https://evil.example/callback"
      })
    });
    assert.equal(rejectedCallback.status, 400);

    const callback = await api(`/api/v1/auth/google/desktop-callback?code=google-code&state=${encodeURIComponent(state)}`, {
      headers: { Redirect: "manual" }
    });
    assert.equal(callback.status, 302);
    assert.match(callback.headers.get("location"), /^http:\/\/127\.0\.0\.1:43117\/callback\?handoff=/);

    const handoff = new URL(callback.headers.get("location")).searchParams.get("handoff");
    assert.ok(handoff);

    const tokens = await api("/api/v1/auth/google/desktop-token", {
      method: "POST",
      headers: { "X-Client-Type": "native" },
      body: JSON.stringify({ handoff })
    });
    assert.equal(tokens.status, 200, JSON.stringify(tokens.body));
    assert.equal(tokens.body.data.user.email, email);
    assert.ok(tokens.body.data.accessToken);
    assert.ok(tokens.body.data.refreshToken);
    assert.equal(exchangeOptions.redirectUri, `${baseUrl}/api/v1/auth/google/desktop-callback`);
    assert.equal(exchangeOptions.createSession, false);

    const reuse = await api("/api/v1/auth/google/desktop-token", {
      method: "POST",
      headers: { "X-Client-Type": "native" },
      body: JSON.stringify({ handoff })
    });
    assert.equal(reuse.status, 400);

    const replayFlow = await api(`/api/v1/auth/google/desktop-callback?code=google-code&state=${encodeURIComponent(state)}`);
    assert.equal(replayFlow.status, 400);
  } finally {
    authService.exchangeGoogleCode = originalExchange;
  }
});

test("web Google start remains redirect-based without desktop PKCE", async () => {
  const response = await fetch(`${baseUrl}/api/v1/auth/google/start`, { redirect: "manual" });
  assert.equal(response.status, 302);
  const location = response.headers.get("location");
  assert.match(location, /accounts\.google\.com/);
  assert.match(location, /redirect_uri=http%3A%2F%2Flocalhost%3A4000%2Fapi%2Fv1%2Fauth%2Fgoogle%2Fcallback/);
  assert.doesNotMatch(location, /code_challenge=/);
});

test("web Google login issues a session for a new user", async () => {
  const email = uniqueEmail("webgoogle");
  const result = await authService.findOrCreateGoogleUser({
    sub: "google-web-test-new",
    email,
    name: "Web Google Test",
    email_verified: true,
    picture: null
  });

  assert.ok(result.accessToken, "new Google user should receive an access token");
  assert.ok(result.refreshToken, "new Google user should receive a refresh token");
  assert.equal(result.user.email, email);
  assert.deepEqual(result.user.authProviders, ["google"]);
});

test("web Google login links an existing local account and issues a session", async () => {
  const user = await register("linkgoogle");
  const result = await authService.findOrCreateGoogleUser({
    sub: "google-web-test-link",
    email: user.email,
    name: "Linked Google Test",
    email_verified: true,
    picture: null
  });

  assert.ok(result.accessToken, "linked Google user should receive an access token");
  assert.ok(result.refreshToken, "linked Google user should receive a refresh token");

  const saved = await User.findOne({ email: user.email }).lean();
  assert.ok(saved.googleId, "existing user should be linked with googleId");
  assert.ok(saved.authProviders.includes("google"), "existing user should include google provider");
});

test("refresh rotation rejects a reused refresh token", async () => {
  const user = await register("refresh");
  const refreshed = await api("/api/v1/auth/refresh", {
    method: "POST",
    headers: { "X-Client-Type": "native" },
    body: JSON.stringify({ refreshToken: user.refreshToken })
  });
  assert.equal(refreshed.status, 200);
  assert.ok(refreshed.body.data.refreshToken);
  assert.notEqual(refreshed.body.data.refreshToken, user.refreshToken);

  const reused = await api("/api/v1/auth/refresh", {
    method: "POST",
    headers: { "X-Client-Type": "native" },
    body: JSON.stringify({ refreshToken: user.refreshToken })
  });
  assert.equal(reused.status, 401);
});