let Database;
try {
  Database = require('better-sqlite3-multiple-ciphers');
} catch (error) {
  throw new Error(
    'SQLCipher SQLite module is not available. Rebuild native modules for Electron ' +
    '(npm run rebuild:native) or reinstall dependencies; refusing to open the local database unencrypted.'
  );
}
const path = require('path');
const { app } = require('electron');
const fs = require('fs');
const { getDatabaseKey } = require('../security/credentialStore');

let db = null;

function getDbPath() {
  const dir = app.getPath('userData');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, 'adhd-planner.db');
}

async function openDatabase() {
  if (db) return db;
  const key = await getDatabaseKey();
  const keyPragma = `key = "x'${key.toString('hex')}"`;
  db = new Database(getDbPath());
  try {
    db.pragma(keyPragma);
  } catch (keyError) {
    // File exists but was created without SQLCipher encryption (or is
    // otherwise not a SQLCipher database). Close, remove the unencrypted
    // file, and recreate it encrypted so existing local data does not block
    // startup. Local state can be re-synced from the cloud.
    try { db.close(); } catch {}
    try { fs.unlinkSync(getDbPath()); } catch {}
    db = new Database(getDbPath());
    db.pragma(keyPragma);
  }
  try { db.pragma('journal_mode = WAL'); } catch {}
  db.pragma('foreign_keys = ON');
  db.pragma('foreign_keys = ON');
  // migrations inline
  db.exec(`
    CREATE TABLE IF NOT EXISTS local_user (id TEXT PRIMARY KEY, email TEXT, name TEXT, timeZone TEXT, timeZoneMode TEXT, data TEXT, updated_at TEXT);
    CREATE TABLE IF NOT EXISTS tasks (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, title TEXT NOT NULL, color TEXT, description TEXT, priority TEXT, status TEXT, dueDate TEXT, estimatedMinutes INTEGER, actualMinutes INTEGER, energyRequired TEXT, category TEXT, scheduledStart TEXT, scheduledEnd TEXT, recurrence TEXT, seriesId TEXT, occurrenceDate TEXT, completedAt TEXT, server_version INTEGER, deleted INTEGER DEFAULT 0, updated_at TEXT, created_at TEXT);
    CREATE TABLE IF NOT EXISTS focus_sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, taskId TEXT, startTime TEXT, endTime TEXT, duration INTEGER, data TEXT, synced INTEGER DEFAULT 0, created_at TEXT);
    CREATE TABLE IF NOT EXISTS local_entities (user_id TEXT NOT NULL, type TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(user_id,type,id));
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE IF NOT EXISTS sync_outbox (id TEXT PRIMARY KEY, entity_type TEXT, entity_id TEXT, op_type TEXT, payload TEXT, idempotency_key TEXT UNIQUE, base_server_version INTEGER, status TEXT, retry_count INTEGER DEFAULT 0, last_error TEXT, created_at TEXT, updated_at TEXT);
    CREATE TABLE IF NOT EXISTS sync_state (key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE IF NOT EXISTS sync_operations (id TEXT PRIMARY KEY, status TEXT, result TEXT, created_at TEXT);
  `);
  db.exec('CREATE INDEX IF NOT EXISTS idx_tasks_user ON tasks(user_id);');
  db.exec('CREATE INDEX IF NOT EXISTS idx_outbox_status ON sync_outbox(status);');

  // Migrate local accounts created before bootstrap tracking existed.
  const userColumns = db.prepare('PRAGMA table_info(local_user)').all().map((column) => column.name);
  const addColumn = (name, definition) => {
    if (!userColumns.includes(name)) db.exec(`ALTER TABLE local_user ADD COLUMN ${name} ${definition}`);
  };
  addColumn('initialized', 'INTEGER NOT NULL DEFAULT 0');
  addColumn('imported_at', 'TEXT');
  addColumn('last_sync_at', 'TEXT');

  // Outbox rows are account-scoped so switching accounts cannot push one
  // user's pending operations as another.
  const outboxColumns = db.prepare('PRAGMA table_info(sync_outbox)').all().map((column) => column.name);
  if (!outboxColumns.includes('user_id')) {
    db.exec('ALTER TABLE sync_outbox ADD COLUMN user_id TEXT');
  }
  if (!outboxColumns.includes('server_version')) {
    db.exec('ALTER TABLE sync_outbox ADD COLUMN server_version INTEGER');
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_outbox_user_status ON sync_outbox(user_id, status);');
  return db;
}

function getDb() {
  if (!db) throw new Error('Database not opened');
  return db;
}

function closeDatabase() {
  if (db) { db.close(); db = null; }
}

module.exports = { openDatabase, getDb, closeDatabase, getDbPath };
