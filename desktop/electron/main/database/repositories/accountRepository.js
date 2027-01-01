const { getDb } = require('../connection');
const taskRepository = require('./taskRepository').taskRepository;

function nowIso() {
  return new Date().toISOString();
}

function parseJson(value, fallback) {
  if (!value) return fallback;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function normalizeLocalUser(row) {
  if (!row) return null;
  const data = parseJson(row.data, {});
  return {
    _id: row.id,
    id: row.id,
    email: row.email || data.email,
    name: row.name || data.name,
    avatar: data.avatar || null,
    timeZone: row.timeZone || data.timeZone || data.timezone || 'UTC',
    timeZoneMode: row.timeZoneMode || data.timeZoneMode || 'automatic',
    locale: data.locale,
    timeFormat: data.timeFormat,
    preferences: data.preferences || {},
    initialized: Boolean(row.initialized),
    importedAt: row.imported_at,
    lastSyncAt: row.last_sync_at,
    data
  };
}

const accountRepository = {
  getLocalUser(userId) {
    const row = getDb().prepare('SELECT * FROM local_user WHERE id=?').get(userId);
    return normalizeLocalUser(row);
  },

  saveLocalUser(profile, { initialized = false, importedAt = null, lastSyncAt = null } = {}) {
    const db = getDb();
    const existing = db.prepare('SELECT * FROM local_user WHERE id=?').get(profile._id || profile.id);
    const { data: previousData, initialized: _initialized, importedAt: _importedAt,
      lastSyncAt: _lastSyncAt, ...fields } = profile;
    const data = JSON.stringify({ ...(previousData || {}), ...fields });
    db.prepare(`INSERT INTO local_user (
        id, email, name, timeZone, timeZoneMode, data, updated_at,
        initialized, imported_at, last_sync_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET
        email=excluded.email,
        name=excluded.name,
        timeZone=excluded.timeZone,
        timeZoneMode=excluded.timeZoneMode,
        data=excluded.data,
        updated_at=excluded.updated_at,
        initialized=MAX(local_user.initialized, excluded.initialized),
        imported_at=COALESCE(excluded.imported_at, local_user.imported_at),
        last_sync_at=COALESCE(excluded.last_sync_at, local_user.last_sync_at)`).run(
      profile._id || profile.id,
      profile.email,
      profile.name,
      profile.timeZone || profile.timezone || 'UTC',
      profile.timeZoneMode || 'automatic',
      data,
      nowIso(),
      initialized ? 1 : 0,
      initialized ? importedAt : null,
      initialized ? lastSyncAt : lastSyncAt
    );
    return this.getLocalUser(profile._id || profile.id);
  },

  initializeWithSnapshot({ userId, profile, tasks = [], categories = [], focusSessions = [], deleted = [], cursor }) {
    const db = getDb();
    const transaction = db.transaction(() => {
      const existing = this.getLocalUser(userId);
      const pending = db.prepare(`SELECT 1 FROM sync_outbox WHERE user_id=? AND entity_type='profile'
        AND status IN ('pending','in_progress','failed') LIMIT 1`).get(userId);
      this.saveLocalUser(pending && existing ? { ...profile, name: existing.name,
        avatar: existing.data.avatar, timeZone: existing.timeZone, timeZoneMode: existing.timeZoneMode,
        locale: existing.locale, timeFormat: existing.timeFormat, preferences: existing.preferences } : profile,
        { initialized: true, importedAt: nowIso(), lastSyncAt: nowIso() });

      const hasPendingTask = db.prepare(`SELECT 1 FROM sync_outbox WHERE user_id=? AND entity_type='task'
        AND entity_id=? AND status IN ('pending','in_progress','failed') LIMIT 1`);
      for (const task of tasks) {
        if (hasPendingTask.get(userId, task.id)) continue;
        taskRepository.upsert({
          ...task,
          userId,
          serverVersion: task.serverVersion || 0
        });
      }

      for (const session of focusSessions) {
        taskRepository.upsertFocusSession({
          ...session,
          userId,
          duration: session.duration ?? session.durationSeconds ?? 0
        });
      }

      for (const item of deleted) {
        if (!hasPendingTask.get(userId, item.id)) taskRepository.deleteTask(item.id, userId);
      }

      db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value')
        .run('categories', JSON.stringify(categories));
      db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value')
        .run('preferences', JSON.stringify(profile.preferences || {}));
      if (cursor) taskRepository.setCursor(userId, cursor);

      const taskCount = taskRepository.getAll(userId).length;
      const focusCount = getDb().prepare('SELECT COUNT(*) AS c FROM focus_sessions WHERE user_id=?').get(userId).c;
      const deletedCount = deleted.length;
      return { taskCount, focusCount, deletedCount };
    });

    return transaction();
  }
};

module.exports = { accountRepository };