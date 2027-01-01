const { getDb } = require('../database/connection');
const { getAccessToken } = require('../auth/tokenStore');
const { refreshSession } = require('../auth/sessionManager');
const { taskRepository } = require('../database/repositories/taskRepository');
const { getApiBaseUrl } = require('../config');
const { accountRepository } = require('../database/repositories/accountRepository');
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
  if (!token) {
    const refreshed = await refreshSession();
    if (!refreshed.ok) {
      const error = new Error(refreshed.revoked ? 'Session revoked' : (refreshed.offline ? 'Offline' : 'Unauthorized'));
      error.status = refreshed.revoked ? 401 : 0;
      error.revoked = Boolean(refreshed.revoked);
      error.offline = Boolean(refreshed.offline);
      throw error;
    }
    token = getAccessToken();
  }

  let response = await send(path, options, token);

  if (response.status === 401) {
    const refreshed = await refreshSession();
    if (!refreshed.ok) {
      const error = new Error(refreshed.revoked ? 'Session revoked' : 'Unauthorized');
      error.status = 401;
      error.revoked = Boolean(refreshed.revoked);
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

function hasPending(userId, type, id, except = '') {
  return Boolean(getDb().prepare(`SELECT 1 FROM sync_outbox WHERE user_id=? AND entity_type=?
    AND entity_id=? AND id<>? AND status IN ('pending','in_progress','failed') LIMIT 1`).get(userId, type, id, except));
}

function markOutboxResults(results, userId, operations) {
  const update = getDb().prepare(`UPDATE sync_outbox
      SET status=?, server_version=COALESCE(?, server_version), last_error=?, updated_at=?
      WHERE id=?`);
  for (let index = 0; index < results.length; index += 1) {
    const result = results[index];
    const operation = operations[index];
    // Servers return one result per operation, in request order, keyed by the
    // entity id rather than the outbox row id. Align by index so the correct
    // row is finalized; fall back to the row id when present.
    const outboxId = operation?.id || result?.id;
    if (!outboxId) continue;
    if (result.status === 'synced') {
      // Server accepted the operation (last-write-wins, server authoritative).
      // Converge the local copy with the authoritative task now; a confirmed
      // delete is left for the pull to hard-remove locally so a soft-deleted
      // row is not resurrected by an upsert. The pull remains the safety net.
      if (result.task && !result.deleted && !hasPending(userId, 'task', operation.entityId, outboxId)) applyRemoteTask(result.task, userId);
      update.run('synced', result.serverVersion ?? null, null, new Date().toISOString(), outboxId);
    } else if (result.status === 'conflict' && result.task) {
      if (!result.deleted && !hasPending(userId, 'task', operation.entityId, outboxId)) applyRemoteTask(result.task, userId);
      update.run('synced', result.serverVersion ?? null, null, new Date().toISOString(), outboxId);
    } else {
      getDb().prepare(`UPDATE sync_outbox
          SET status='failed', retry_count=retry_count+1, last_error=?, updated_at=?
          WHERE id=?`)
        .run(result.error || 'Sync failed', new Date().toISOString(), outboxId);
    }
  }
}

async function pushProfiles(userId) {
  const ops = getDb().prepare(`SELECT * FROM sync_outbox WHERE user_id=? AND entity_type='profile'
    AND status IN ('pending','failed') ORDER BY rowid`).all(userId);
  let pushed = 0;
  for (const op of ops) {
    const detected = Boolean(JSON.parse(op.payload).detectedTimeZone);
    const response = await apiRequest(detected ? '/users/me/preferences' : '/users/me', { method: 'PATCH', body: op.payload });
    if (!response.ok) throw new Error(`Profile update failed (HTTP ${response.status})`);
    getDb().prepare("UPDATE sync_outbox SET status='synced', updated_at=? WHERE id=?")
      .run(new Date().toISOString(), op.id);
    pushed++;
  }
  return pushed;
}

async function pullProfile(userId) {
  const response = await apiRequest('/users/me');
  if (!response.ok) throw new Error(`Profile download failed (HTTP ${response.status})`);
  const payload = await response.json();
  const profile = payload.data?.user;
  if (!profile || String(profile._id || profile.id) !== String(userId) || hasPending(userId, 'profile', userId)) return;
  const current = accountRepository.getLocalUser(userId);
  accountRepository.saveLocalUser(profile, { initialized: current?.initialized || false,
    importedAt: current?.importedAt, lastSyncAt: new Date().toISOString() });
}

async function push(userId) {
  const ops = getDb().prepare(`SELECT * FROM sync_outbox
      WHERE user_id=? AND entity_type IN ('task','inbox','focus') AND status IN ('pending','failed') AND retry_count < 10
      ORDER BY rowid LIMIT 50`).all(userId);

  if (ops.length === 0) return { pushed: 0, failed: 0 };

  if (ops.some(op => op.entity_type !== 'task')) {
    const status = await apiRequest('/sync/status');
    const info = status.ok && await status.json();
    if (!info || info.data?.protocolVersion !== 2) throw new Error('Brain Dump and Focus sync require backend protocol version 2.');
  }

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
  if (results.length !== operations.length) throw new Error('Incomplete sync response.');
  markOutboxResults(results, userId, operations);
  return {
    pushed: results.filter((result) => result.status === 'synced').length,
    failed: results.filter((result) => result.status !== 'synced').length
  };
}

async function pull(userId) {
  let cursor = taskRepository.getCursor(userId) || '';
  let pulled = 0;
  let deleted = 0;

  for (let page = 0; page < 20; page += 1) {
    const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
    const response = await apiRequest(`/sync/pull${query}`);

    if (!response.ok) {
      return { pulled, deleted, error: `HTTP ${response.status}` };
    }

    const payload = await response.json();
    const data = payload.data || payload;

    const { replaceSnapshot } = require('../database/repositories/entityRepository');
    if (Array.isArray(data.inbox)) replaceSnapshot(userId, 'inbox', data.inbox);
    if (Array.isArray(data.focusSessions)) replaceSnapshot(userId, 'focus', data.focusSessions);
    for (const task of data.tasks || []) {
      if (!hasPending(userId, 'task', task.id)) applyRemoteTask(task, userId);
      pulled += 1;
    }
    for (const item of data.deleted || []) {
      if (!hasPending(userId, 'task', item.id)) taskRepository.deleteTask(item.id, userId);
    }
    deleted += (data.deleted || []).length;

    if (!data.cursor) break;
    cursor = data.cursor;
    taskRepository.setCursor(userId, cursor);
    if (!data.hasMore) break;
  }

  return { pulled, deleted, cursor };
}

let activeSync = null;
function runSync() {
  if (!activeSync) activeSync = performSync().finally(() => { activeSync = null; });
  return activeSync;
}

async function performSync() {
  getDb().prepare("UPDATE sync_outbox SET status='pending' WHERE status='in_progress'").run();

  const userId = await getActiveUserId();
  if (!userId) return { state: 'signed-out', pending: 0 };

  const pendingBefore = getDb().prepare(`SELECT COUNT(*) AS c FROM sync_outbox
      WHERE user_id=? AND status IN ('pending','in_progress','failed')`).get(userId).c;

  try {
    const profilePushed = await pushProfiles(userId);
    const pushResult = await push(userId);
    const pullResult = await pull(userId);
    if (pullResult.error) throw new Error(pullResult.error);
    await pullProfile(userId);
    const pending = getDb().prepare(`SELECT COUNT(*) AS c FROM sync_outbox
        WHERE user_id=? AND status IN ('pending','in_progress','failed')`).get(userId).c;

    getDb().prepare(`INSERT INTO sync_state (key,value) VALUES (?,?)
        ON CONFLICT(key) DO UPDATE SET value=excluded.value`).run(`lastSync:${userId}`, new Date().toISOString());

    return {
      userId,
      pushed: pushResult.pushed + profilePushed,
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
      state: error.revoked ? 'revoked' : (error.offline ? 'offline' : 'error'),
      error: error.message,
      offline: Boolean(error.offline),
      revoked: Boolean(error.revoked)
    };
  }
}

module.exports = { runSync };