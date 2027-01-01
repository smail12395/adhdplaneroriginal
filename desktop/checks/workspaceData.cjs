const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3-multiple-ciphers');
const db = new Database(':memory:');
const source = fs.readFileSync(path.join(__dirname, '../electron/main/database/connection.js'), 'utf8');
const schema = source.match(/db\.exec\(`([\s\S]*?)`\);/)[1];
db.exec(schema);
db.exec("ALTER TABLE local_user ADD COLUMN initialized INTEGER DEFAULT 0; ALTER TABLE local_user ADD COLUMN imported_at TEXT; ALTER TABLE local_user ADD COLUMN last_sync_at TEXT; ALTER TABLE sync_outbox ADD COLUMN user_id TEXT;");
const connection = require.resolve('../electron/main/database/connection');
require.cache[connection] = { id: connection, filename: connection, loaded: true, exports: { getDb: () => db } };
const { taskRepository: tasks } = require('../electron/main/database/repositories/taskRepository');
const entities = require('../electron/main/database/repositories/entityRepository');
const { accountRepository: accounts } = require('../electron/main/database/repositories/accountRepository');

test('task fields persist through create, completion, edit and deletion', () => {
  const task = tasks.create('account-a', { title: 'Plan', color: '#6d7f9c', priority: 'high', estimatedMinutes: 25 });
  assert.equal(task.color, '#6d7f9c');
  const updated = tasks.update(task.id, 'account-a', { status: 'completed', color: '#8c6d9c', completedAt: '2026-12-01T12:00:00.000Z' });
  assert.equal(updated.status, 'completed');
  assert.equal(updated.color, '#8c6d9c');
  assert.equal(tasks.getAll('account-b').length, 0);
  tasks.delete(task.id, 'account-a');
  assert.equal(tasks.getAll('account-a').length, 0);
});

test('snapshot retains pending local profile and task edits', () => {
  const profile = { _id: 'account-a', name: 'Local', email: 'local@example.com', timeZone: 'UTC', preferences: { theme: 'dark' } };
  accounts.saveLocalUser(profile, { initialized: true });
  const task = tasks.create('account-a', { title: 'Local task', color: '#71886d' });
  const insert = db.prepare("INSERT INTO sync_outbox (id,user_id,entity_type,entity_id,status) VALUES (?,?,?,?,?)");
  insert.run('p', 'account-a', 'profile', 'account-a', 'pending');
  insert.run('t', 'account-a', 'task', task.id, 'pending');
  accounts.initializeWithSnapshot({ userId: 'account-a', profile: {...profile, name: 'Cloud', preferences: {theme:'light'}},
    tasks: [{id:task.id, title:'Cloud task', color:'#6d7f9c'}], categories: [], deleted: [] });
  assert.equal(accounts.getLocalUser('account-a').name, 'Local');
  assert.equal(accounts.getLocalUser('account-a').preferences.theme, 'dark');
  assert.equal(tasks.getById(task.id,'account-a').title, 'Local task');
});
test('inbox and focus snapshots preserve pending edits and remove stale rows', () => {
  entities.put('account-a','inbox',{id:'inbox-a',title:'Local thought'});
  entities.put('account-a','inbox',{id:'stale',title:'Old'});
  db.prepare("INSERT INTO sync_outbox(id,user_id,entity_type,entity_id,status) VALUES(?,?,?,?,?)")
    .run('inbox-op','account-a','inbox','inbox-a','pending');
  entities.replaceSnapshot('account-a','inbox',[{id:'inbox-a',title:'Cloud thought'},{id:'remote',title:'Remote'}]);
  assert.equal(entities.list('account-a','inbox').find(i=>i.id==='inbox-a').title,'Local thought');
  assert.equal(entities.list('account-a','inbox').some(i=>i.id==='stale'),false);
  entities.put('account-a','focus',{id:'focus-a',durationSeconds:60});
  assert.equal(entities.list('account-b','focus').length,0);
});
test.after(() => db.close());
