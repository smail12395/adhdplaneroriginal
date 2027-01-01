const { getDb } = require('../connection');
const crypto = require('crypto');

function rowToTask(r) {
  if (!r) return null;
  return {
    id: r.id, userId: r.user_id, title: r.title, color: r.color, description: r.description,
    priority: r.priority, status: r.status, dueDate: r.dueDate, estimatedMinutes: r.estimatedMinutes,
    actualMinutes: r.actualMinutes, energyRequired: r.energyRequired, category: r.category,
    scheduledStart: r.scheduledStart, scheduledEnd: r.scheduledEnd,
    recurrence: r.recurrence ? JSON.parse(r.recurrence) : null,
    seriesId: r.seriesId, occurrenceDate: r.occurrenceDate, completedAt: r.completedAt,
    serverVersion: r.server_version, updatedAt: r.updated_at, createdAt: r.created_at
  };
}

const taskRepository = {
  getAll(userId) {
    const db = getDb();
    return db.prepare('SELECT * FROM tasks WHERE user_id = ? AND deleted = 0 ORDER BY updated_at DESC').all(userId).map(rowToTask);
  },
  getById(id, userId) {
    const db = getDb();
    return rowToTask(db.prepare('SELECT * FROM tasks WHERE id = ? AND user_id = ?').get(id, userId));
  },
  create(userId, data) {
    const db = getDb();
    const id = data.id || crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(`INSERT INTO tasks (id,user_id,title,color,description,priority,status,dueDate,estimatedMinutes,actualMinutes,energyRequired,category,scheduledStart,scheduledEnd,recurrence,seriesId,occurrenceDate,completedAt,server_version,updated_at,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      id, userId, data.title, data.color || null, data.description || '', data.priority || 'medium', data.status || 'todo',
      data.dueDate || null, data.estimatedMinutes || null, data.actualMinutes || null, data.energyRequired || 'medium',
      data.category || null, data.scheduledStart || null, data.scheduledEnd || null,
      data.recurrence ? JSON.stringify(data.recurrence) : null, data.seriesId || null, data.occurrenceDate || null,
      data.completedAt || (data.status === 'completed' ? now : null), data.serverVersion || 0, now, now);
    return this.getById(id, userId);
  },
  update(id, userId, data) {
    const db = getDb();
    const existing = this.getById(id, userId);
    if (!existing) return null;
    const merged = { ...existing, ...data };
    const now = new Date().toISOString();
    db.prepare(`UPDATE tasks SET title=?,color=?,description=?,priority=?,status=?,dueDate=?,estimatedMinutes=?,actualMinutes=?,energyRequired=?,category=?,scheduledStart=?,scheduledEnd=?,recurrence=?,seriesId=?,occurrenceDate=?,completedAt=?,updated_at=? WHERE id=? AND user_id=?`).run(
      merged.title, merged.color, merged.description, merged.priority, merged.status, merged.dueDate,
      merged.estimatedMinutes, merged.actualMinutes, merged.energyRequired, merged.category,
      merged.scheduledStart, merged.scheduledEnd, merged.recurrence ? JSON.stringify(merged.recurrence) : null,
      merged.seriesId, merged.occurrenceDate, merged.completedAt, now, id, userId);
    return this.getById(id, userId);
  },
  delete(id, userId) {
    const db = getDb();
    db.prepare('UPDATE tasks SET deleted=1, updated_at=? WHERE id=? AND user_id=?').run(new Date().toISOString(), id, userId);
    return true;
  },
  search(userId, query) {
    const db = getDb();
    const q = `%${query}%`;
    return db.prepare('SELECT * FROM tasks WHERE user_id=? AND deleted=0 AND (title LIKE ? OR description LIKE ? OR category LIKE ?)').all(userId, q, q, q).map(rowToTask);
  },
  getByDate(userId, dateStr) {
    return this.getAll(userId).filter(t => t.dueDate && t.dueDate.startsWith(dateStr));
  },
  getByCategory(userId, category) {
    return this.getAll(userId).filter(t => t.category === category);
  },
  upsert(task) {
    const db = getDb();
    const now = new Date().toISOString();
    const recurrence = task.recurrence ? JSON.stringify(task.recurrence) : null;
    db.prepare(`INSERT INTO tasks (
        id, user_id, title, color, description, priority, status, dueDate,
        estimatedMinutes, actualMinutes, energyRequired, category, scheduledStart,
        scheduledEnd, recurrence, seriesId, occurrenceDate, completedAt,
        server_version, deleted, updated_at, created_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET
        user_id=excluded.user_id,
        title=excluded.title,
        color=excluded.color,
        description=excluded.description,
        priority=excluded.priority,
        status=excluded.status,
        dueDate=excluded.dueDate,
        estimatedMinutes=excluded.estimatedMinutes,
        actualMinutes=excluded.actualMinutes,
        energyRequired=excluded.energyRequired,
        category=excluded.category,
        scheduledStart=excluded.scheduledStart,
        scheduledEnd=excluded.scheduledEnd,
        recurrence=excluded.recurrence,
        seriesId=excluded.seriesId,
        occurrenceDate=excluded.occurrenceDate,
        completedAt=excluded.completedAt,
        server_version=excluded.server_version,
        deleted=0,
        updated_at=excluded.updated_at`).run(
      task.id,
      task.userId,
      task.title,
      task.color || null,
      task.description || '',
      task.priority || 'medium',
      task.status || 'todo',
      task.dueDate || null,
      task.estimatedMinutes ?? null,
      task.actualMinutes ?? null,
      task.energyRequired || 'medium',
      task.category || null,
      task.scheduledStart || null,
      task.scheduledEnd || null,
      recurrence,
      task.seriesId || null,
      task.occurrenceDate || null,
      task.completedAt || null,
      task.serverVersion || 0,
      0,
      task.updatedAt || now,
      task.createdAt || now
    );
    return this.getById(task.id, task.userId);
  },
  upsertFocusSession(session) {
    const db = getDb();
    db.prepare(`INSERT INTO focus_sessions (
        id, user_id, taskId, startTime, endTime, duration, data, synced, created_at
      ) VALUES (?,?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET
        user_id=excluded.user_id,
        taskId=excluded.taskId,
        startTime=excluded.startTime,
        endTime=excluded.endTime,
        duration=excluded.duration,
        data=excluded.data,
        synced=1`).run(
      session.id,
      session.userId,
      session.taskId || null,
      session.startTime,
      session.endTime,
      session.duration,
      session.data ? JSON.stringify(session.data) : null,
      1,
      session.createdAt || new Date().toISOString()
    );
    return true;
  },
  deleteTask(id, userId) {
    getDb().prepare('DELETE FROM tasks WHERE id=? AND user_id=?').run(id, userId);
    return true;
  },
getCursor(userId) {
    return getDb().prepare("SELECT value FROM sync_state WHERE key=?").get(`cursor:${userId}`)?.value || null;
  },
  setCursor(userId, cursor) {
    getDb().prepare("INSERT INTO sync_state (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value")
      .run(`cursor:${userId}`, cursor);
    return true;
  }
};

module.exports = { taskRepository };
