import test from "node:test";
import assert from "node:assert/strict";
import { api } from "../lib/api.js";
import { useNotificationStore } from "./notificationStore.js";

test("initialization syncs once and refreshes the indicator", async t => {
  const sync = t.mock.method(api, "syncNotifications", async () => ({ data: { createdCount: 2 } }));
  t.mock.method(api, "getUnreadCount", async () => ({ data: { count: 2 } }));
  const store = useNotificationStore.getState();
  store.reset();
  await Promise.all([store.initialize("user", true), store.initialize("user", true)]);
  assert.equal(sync.mock.callCount(), 1);
  assert.equal(useNotificationStore.getState().count, 2);
  store.reset();
});

test("disabled preferences retain the unread count without generating reminders", async t => {
  const sync = t.mock.method(api, "syncNotifications", async () => ({}));
  t.mock.method(api, "getUnreadCount", async () => ({ data: { count: 3 } }));
  const store = useNotificationStore.getState();
  store.reset();
  await store.initialize("user", false);
  assert.equal(sync.mock.callCount(), 0);
  assert.equal(useNotificationStore.getState().count, 3);
  store.reset();
});

test("failed synchronization can be retried and count refresh clears errors", async t => {
  const sync = t.mock.method(api, "syncNotifications", async () => { throw new Error("Offline"); });
  t.mock.method(api, "getUnreadCount", async () => ({ data: { count: 0 } }));
  const store = useNotificationStore.getState();
  store.reset();
  await store.initialize("user", true);
  assert.equal(useNotificationStore.getState().error, "Offline");
  sync.mock.mockImplementation(async () => ({}));
  await store.initialize("user", true, true);
  assert.equal(useNotificationStore.getState().error, null);
  assert.equal(useNotificationStore.getState().count, 0);
  store.reset();
});
