import test, { before, after } from "node:test";
import assert from "node:assert/strict";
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

let mongoServer;
let server;
let baseUrl;
let emailCounter = 0;

function testMongo(name, fn) {
  return test(name, async (context) => {
    if (!mongoServer) return context.skip("MongoDB memory server is unavailable in this environment.");
    await fn(context);
  });
}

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
  return { status: response.status, body };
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
    password: "password123",
    accessToken: response.body.data.accessToken,
    refreshToken: response.body.data.refreshToken,
    user: response.body.data.user
  };
}

function auth(accessToken) {
  return { Authorization: `Bearer ${accessToken}`, "X-Client-Type": "native" };
}

async function createTask(user, data) {
  const response = await api("/api/v1/tasks", {
    method: "POST",
    headers: auth(user.accessToken),
    body: JSON.stringify(data)
  });
  assert.equal(response.status, 201, JSON.stringify(response.body));
  return response.body.data;
}

before(async () => {
  try {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    server = app.listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  } catch (error) {
    mongoServer = null;
    console.warn(`Skipping suggestion integration tests: ${error.message}`);
  }
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect().catch(() => {});
  if (mongoServer) await mongoServer.stop();
});

testMongo("suggestion preferences default, persist and validate", async () => {
  const user = await register("preferences");

  const initial = await api("/api/v1/users/me", { headers: auth(user.accessToken) });
  assert.equal(initial.status, 200);
  assert.deepEqual(initial.body.data.user.preferences.suggestionPreferences, {
    energyLevel: "medium",
    availableTime: 30
  });

  const themed = await api("/api/v1/users/me", {
    method: "PATCH",
    headers: auth(user.accessToken),
    body: JSON.stringify({ preferences: { theme: "dark" } })
  });
  assert.equal(themed.status, 200, JSON.stringify(themed.body));

  const update = await api("/api/v1/users/me/preferences", {
    method: "PATCH",
    headers: auth(user.accessToken),
    body: JSON.stringify({
      preferences: { suggestionPreferences: { energyLevel: "low", availableTime: 20 } }
    })
  });
  assert.equal(update.status, 200, JSON.stringify(update.body));
  assert.deepEqual(update.body.data.user.preferences.suggestionPreferences, {
    energyLevel: "low",
    availableTime: 20
  });
  assert.equal(update.body.data.user.preferences.theme, "dark");

  const refreshed = await api("/api/v1/auth/refresh", {
    method: "POST",
    headers: { "X-Client-Type": "native" },
    body: JSON.stringify({ refreshToken: user.refreshToken })
  });
  assert.equal(refreshed.status, 200, JSON.stringify(refreshed.body));

  const afterRefresh = await api("/api/v1/users/me", {
    headers: auth(refreshed.body.data.accessToken)
  });
  assert.deepEqual(afterRefresh.body.data.user.preferences.suggestionPreferences, {
    energyLevel: "low",
    availableTime: 20
  });

  const badEnergy = await api("/api/v1/users/me/preferences", {
    method: "PATCH",
    headers: auth(user.accessToken),
    body: JSON.stringify({
      preferences: { suggestionPreferences: { energyLevel: "urgent", availableTime: 30 } }
    })
  });
  assert.equal(badEnergy.status, 400);

  const badTime = await api("/api/v1/users/me/preferences", {
    method: "PATCH",
    headers: auth(user.accessToken),
    body: JSON.stringify({
      preferences: { suggestionPreferences: { energyLevel: "low", availableTime: 2000 } }
    })
  });
  assert.equal(badTime.status, 400);
});

testMongo("the desktop profile patch path preserves all preferences", async () => {
  const user = await register("desktop-patch");

  const response = await api("/api/v1/users/me", {
    method: "PATCH",
    headers: auth(user.accessToken),
    body: JSON.stringify({
      preferences: {
        theme: "light",
        notifications: false,
        suggestionPreferences: { energyLevel: "high", availableTime: 60 }
      }
    })
  });
  assert.equal(response.status, 200, JSON.stringify(response.body));

  const saved = response.body.data.user.preferences;
  assert.equal(saved.theme, "light");
  assert.equal(saved.notifications, false);
  assert.deepEqual(saved.suggestionPreferences, { energyLevel: "high", availableTime: 60 });
});

testMongo("suggestions filter by energy, time, completion and rank by fit/priority/due date", async () => {
  const user = await register("suggestions");
  const now = Date.now();

  await createTask(user, {
    title: "Low energy quick win",
    energyRequired: "low",
    estimatedMinutes: 10,
    priority: "high",
    dueDate: new Date(now - 86400000).toISOString()
  });
  await createTask(user, {
    title: "Too long today",
    energyRequired: "medium",
    estimatedMinutes: 45,
    priority: "high"
  });
  await createTask(user, {
    title: "High energy tiny",
    energyRequired: "high",
    estimatedMinutes: 5,
    priority: "low"
  });
  await createTask(user, {
    title: "Already done",
    energyRequired: "low",
    estimatedMinutes: 5,
    priority: "high",
    status: "completed"
  });
  await createTask(user, {
    title: "No estimate yet",
    energyRequired: "low",
    priority: "medium"
  });

  const low = await api("/api/v1/tasks/suggestions?energyLevel=low&availableMinutes=30", {
    headers: auth(user.accessToken)
  });
  assert.equal(low.status, 200, JSON.stringify(low.body));
  assert.deepEqual(low.body.data.map((task) => task.title), [
    "Low energy quick win",
    "No estimate yet",
    "High energy tiny"
  ]);
  assert.ok(low.body.data.every((task) => typeof task.score === "number"));

  const high = await api("/api/v1/tasks/suggestions?energyLevel=high&availableMinutes=120", {
    headers: auth(user.accessToken)
  });
  assert.equal(high.status, 200, JSON.stringify(high.body));
  assert.ok(high.body.data.some((task) => task.title === "Too long today"));
  assert.ok(!high.body.data.some((task) => task.title === "Already done"));
});

testMongo("suggestions with no matching tasks return an empty array", async () => {
  const user = await register("empty");
  await createTask(user, {
    title: "Too long for any realistic slot",
    energyRequired: "low",
    estimatedMinutes: 500,
    priority: "high"
  });

  const result = await api("/api/v1/tasks/suggestions?energyLevel=low&availableMinutes=30", {
    headers: auth(user.accessToken)
  });
  assert.equal(result.status, 200, JSON.stringify(result.body));
  assert.deepEqual(result.body.data, []);
});

testMongo("suggestions do not cross user boundaries", async () => {
  const owner = await register("owner");
  const other = await register("other");
  await createTask(owner, {
    title: "Private task",
    energyRequired: "low",
    estimatedMinutes: 10,
    priority: "high"
  });

  const result = await api("/api/v1/tasks/suggestions?energyLevel=low&availableMinutes=30", {
    headers: auth(other.accessToken)
  });
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.data, []);
});