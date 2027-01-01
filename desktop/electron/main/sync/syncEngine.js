const { getDb } = require('../database/connection');
const { getAccessToken } = require('../auth/tokenStore');
const { refreshSession } = require('../auth/sessionManager');
const { taskRepository } = require('../database/repositories/taskRepository');
const { getApiBaseUrl } = require('../config');
const { getActiveUserId } = require('../security/credentialStore');

async function send(path, options, token) {
  try {
    return await fetch(`${getApiBaseUrl()}/api/v1${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        'X-Client-Type': 'native',
        ...(options.headers || {}),
        Authorization: `Bearer ${token}`
      }
    });
  } catch {
    const error = new Error('Network request failed');
    error.status = 0;
    error.offline = true;
    throw error;
  }
}

async function apiRequest(path, options = {}) {
  let token = getAccessToken();
  let response = await send(path, options, token);

  if (response.status === 401) {
    const refreshed = await refreshSession();
    if (!refreshed.ok) {
      const error = new Error('Unauthorized');
      error.status = 401;
      error.offline = Boolean(refreshed.offline);
      throw error;
    }
    token = getAccessToken();
    response = await send(path, options, token);
  }

  return response;
}

function applyRemoteTask(task, userId) {
  taskRepository.upsert({
    ...task,
    userId: task.userId || userId,
    serverVersion: task.serverVersion || 0
  });
}

function markOutboxResults(results, userId) {
  const update = getDb().prepare(`UPDATE sync_outbox
      SET status=?, server_version=COALESCE(?, server_version), last_error=?, updated_at=?
      WHERE id=?`);
  for (const result of results) {
    if (result.status === 'synced') {
      // Server accepted the operation (last-write-wins, server authoritative).
      // Converge the local copy with the authoritative task now; a confirmed
      // delete is left for the pull to hard-remove locally so a soft-deleted
      // row is not resurrected by an upsert. The pull remains the safety net.
      if (result.task && !result.deleted) applyRemoteTask(result.task, userId);
      update.run('synced', result.serverVersion ?? null, null, new Date().toISOString(), result.id);
    } else if (result.status === 'conflict' && result.task) {
      if (!result.deleted) applyRemoteTask(result.task, userId);
      update.run('synced', result.serverVersion ?? null, null, new Date().toISOString(), result.id);
    } else {
      getDb().prepare(`UPDATE sync_outbox
          SET status='failed', retry_count=retry_count+1, last_error=?, updated_at=?
          WHERE id=?`)
        .run(result.error || 'Sync failed', new Date().toISOString(), result.id);
    }
  }
}

async function push(userId) {
  const ops = getDb().prepare(`SELECT * FROM sync_outbox
      WHERE user_id=? AND status IN ('pending','failed') AND retry_count < 10
      ORDER BY created_at LIMIT 50`).all(userId);

  if (ops.length === 0) return { pushed: 0, failed: 0 };

  const operations = ops.map((op) => ({
    id: op.id,
    entityType: op.entity_type,
    entityId: op.entity_id,
    opType: op.op_type,
    payload: JSON.parse(op.payload),
    baseServerVersion: op.base_server_version,
    idempotencyKey: op.idempotency_key || op.id
  }));

  const response = await apiRequest('/sync/push', {
    method: 'POST',
    body: JSON.stringify({ operations })
  });

  if (!response.ok) {
    getDb().prepare(`UPDATE sync_outbox
        SET status='failed', retry_count=retry_count+1, last_error=?, updated_at=?
        WHERE user_id=? AND status IN ('pending','failed')`)
      .run(`HTTP ${response.status}`, new Date().toISOString(), userId);
    return { pushed: 0, failed: ops.length };
  }

  const payload = await response.json();
  const results = payload.data?.results || payload.results || [];
  markOutboxResults(results, userId);
  return {
    pushed: results.filter((result) => result.status === 'synced').length,
    failed: results.filter((result) => result.status !== 'synced').length
  };
}

async function pull(userId) {
  const cursor = taskRepository.getCursor() || '';
  const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
  const response = await apiRequest(`/sync/pull${query}`);

  if (!response.ok) {
    return { pulled: 0, deleted: 0, error: `HTTP ${response.status}` };
  }

  const payload = await response.json();
  const data = payload.data || payload;
  let applied = 0;

  for (const task of data.tasks || []) {
    applyRemoteTask(task, userId);
    applied += 1;
  }
  for (const item of data.deleted || []) {
    taskRepository.deleteTask(item.id, userId);
  }

  if (data.cursor) taskRepository.setCursor(data.cursor);
  return { pulled: applied, deleted: (data.deleted || []).length, cursor: data.cursor };
}

async function runSync() {
  getDb().prepare("UPDATE sync_outbox SET status='pending' WHERE status='in_progress'").run();

  const userId = await getActiveUserId();
  if (!userId) return { state: 'signed-out', pending: 0 };

  const pendingBefore = getDb().prepare(`SELECT COUNT(*) AS c FROM sync_outbox
      WHERE user_id=? AND status IN ('pending','in_progress','failed')`).get(userId).c;

  try {
    const pushResult = await push(userId);
    const pullResult = await pull(userId);
    const pending = getDb().prepare(`SELECT COUNT(*) AS c FROM sync_outbox
        WHERE user_id=? AND status IN ('pending','in_progress','failed')`).get(userId).c;

    getDb().prepare(`INSERT INTO sync_state (key,value) VALUES ('lastSync',?)
        ON CONFLICT(key) DO UPDATE SET value=excluded.value`).run(new Date().toISOString());

    return {
      userId,
      pushed: pushResult.pushed,
      pulled: pullResult.pulled || 0,
      deleted: pullResult.deleted || 0,
      pending,
      state: pending > 0 ? 'pending' : 'synced'
    };
  } catch (error) {
    const pending = getDb().prepare(`SELECT COUNT(*) AS c FROM sync_outbox
        WHERE user_id=? AND status IN ('pending','in_progress','failed')`).get(userId).c;
    return {
      userId,
      pending,
      state: error.status === 401 ? 'offline' : 'error',
      error: error.message,
      offline: Boolean(error.offline)
    };
  }
}

module.exports = { runSync };