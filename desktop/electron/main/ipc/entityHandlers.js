const { ipcMain } = require('electron');
const { getDb } = require('../database/connection');
const { getActiveUserId } = require('../security/credentialStore');
const entities = require('../database/repositories/entityRepository');
const { taskRepository } = require('../database/repositories/taskRepository');
const { enqueue } = require('./taskHandlers');
function registerEntityHandlers() {
  ipcMain.handle('entities:list', async (_e,type)=>{
    const userId=await getActiveUserId();
    if(!userId || !['inbox','focus'].includes(type)) return [];
    return entities.list(userId,type);
  });
  ipcMain.handle('entities:save', async (_e,type,patch)=>{
    const userId=await getActiveUserId();
    if(!userId || !['inbox','focus'].includes(type)) throw new Error('Invalid workspace');
    return getDb().transaction(()=>{
      const current=patch.id ? entities.list(userId,type).find(e=>e.id===patch.id) : null;
      const item=entities.put(userId,type,{...current,...patch,updatedAt:new Date().toISOString()});
      enqueue(userId,type,item.id,current?'update':'create',item);
      return item;
    })();
  });
  ipcMain.handle('entities:delete',async (_e,type,id)=>{
    const userId=await getActiveUserId();
    if(!userId || !['inbox','focus'].includes(type)) throw new Error('Invalid workspace');
    return getDb().transaction(()=>{
      entities.remove(userId,type,id);enqueue(userId,type,id,'delete',{id});return true;
    })();
  });
  ipcMain.handle('entities:convert',async (_e,id,data)=>{
    const userId=await getActiveUserId();
    if(!userId) throw new Error('Not signed in');
    return getDb().transaction(()=>{
      const item=entities.list(userId,'inbox').find(e=>e.id===id);
      if(!item) throw new Error('Item not found');
      if(item.convertedTaskId) return taskRepository.getById(item.convertedTaskId,userId);
      const task=taskRepository.create(userId,data);
      enqueue(userId,'task',task.id,'create',task);
      const updated=entities.put(userId,'inbox',{...item,status:'processed',convertedTaskId:task.id,processedAt:new Date().toISOString()});
      enqueue(userId,'inbox',id,'update',updated);
      return task;
    })();
  });
}
module.exports={registerEntityHandlers};
