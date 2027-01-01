const { getDb } = require('../connection');
const crypto = require('crypto');
function list(userId, type) {
  return getDb().prepare('SELECT data FROM local_entities WHERE user_id=? AND type=?').all(userId,type).map(r=>JSON.parse(r.data));
}
function put(userId, type, item) {
  const data = {...item, id:item.id || crypto.randomUUID()};
  getDb().prepare(`INSERT INTO local_entities(user_id,type,id,data) VALUES(?,?,?,?)
    ON CONFLICT(user_id,type,id) DO UPDATE SET data=excluded.data`).run(userId,type,data.id,JSON.stringify(data));
  return data;
}
function remove(userId,type,id) {
  getDb().prepare('DELETE FROM local_entities WHERE user_id=? AND type=? AND id=?').run(userId,type,id);
}
function replaceSnapshot(userId,type,items) {
  const db=getDb();
  db.transaction(()=>{
    const pending=new Set(db.prepare(`SELECT entity_id FROM sync_outbox WHERE user_id=? AND entity_type=?
      AND status IN ('pending','in_progress','failed')`).all(userId,type).map(r=>r.entity_id));
    for(const item of list(userId,type)) if(!pending.has(item.id)) remove(userId,type,item.id);
    for(const item of items) if(!pending.has(item.id)) put(userId,type,item);
  })();
}
module.exports={list,put,remove,replaceSnapshot};
