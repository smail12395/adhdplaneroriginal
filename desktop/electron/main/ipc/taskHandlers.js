const { ipcMain } = require('electron');
const { getDb } = require('../database/connection');
const { taskRepository } = require('../database/repositories/taskRepository');
const { getCurrentUser } = require('../auth/sessionManager');

function resolveUserId(payload) {
  if (payload && payload.userId && payload.userId !== 'me') return payload.userId;
  const user = getCurrentUser();
  return user && (user._id || user.id);
}

function dataOf(payload) {
  if (payload && typeof payload === 'object' && payload.data && typeof payload.data === 'object') {
    return payload.data;
  }
  return payload;
}

function enqueue(userId, entityType, entityId, opType, payload) {
  const db = getDb();
  const now = new Date().toISOString();
  const opId = require('crypto').randomUUID();
  db.prepare(`INSERT INTO sync_outbox
      (id, user_id, entity_type, entity_id, op_type, payload, idempotency_key, status, created_at, updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?)`)
    .run(opId, userId, entityType, entityId, opType, JSON.stringify(payload), opId, 'pending', now, now);
  return opId;
}

function registerTaskHandlers() {
  ipcMain.handle('tasks:getAll', async (_event, userId) => taskRepository.getAll(resolveUserId({ userId })));
  ipcMain.handle('tasks:create', async (_event, payload) => {
    const db = getDb();
    const userId = resolveUserId(payload);
    const data = dataOf(payload);
    if (!userId) throw new Error('Not signed in');
    const task = db.transaction(() => {
      const created = taskRepository.create(userId, data);
      enqueue(userId, 'task', created.id, 'create', created);
      return created;
    })();
    return task;
  });
  ipcMain.handle('tasks:update', async (_event, id, payload) => {
    const db = getDb();
    const userId = resolveUserId(payload);
    const data = dataOf(payload);
    if (!userId) throw new Error('Not signed in');
    const task = db.transaction(() => {
      const patch = { ...data };
      if (patch.status !== undefined) patch.completedAt = patch.status === 'completed' ? (patch.completedAt || new Date().toISOString()) : null;
      const updated = taskRepository.update(id, userId, patch);
      if (!updated) return null;
      enqueue(userId, 'task', id, 'update', updated);
      return updated;
    })();
    return task;
  });
  ipcMain.handle('tasks:delete', async (_event, id, userId) => {
    const db = getDb();
    const uid = resolveUserId({ userId });
    if (!uid) throw new Error('Not signed in');
    const task = db.transaction(() => {
      taskRepository.delete(id, uid);
      enqueue(uid, 'task', id, 'delete', { id });
      return true;
    })();
    return task;
  });
  ipcMain.handle('tasks:search', async (_event, query, userId) =>
    taskRepository.search(resolveUserId({ userId }), query));
}

module.exports = { registerTaskHandlers, enqueue };