import test from "node:test";
import assert from "node:assert/strict";
import { Task } from "../models/Task.js";
import { TaskDeletion } from "../models/TaskDeletion.js";
import { InboxItem } from "../models/InboxItem.js";
import { FocusSession } from "../models/FocusSession.js";
import { applyOperation, applyExtra, extraSnapshot } from "./syncEntities.js";

test("sync deletes the task and records a separate change", async t => {
  const remove=t.mock.method(Task,"findOneAndDelete",()=>({lean:async()=>({_id:"0123456789abcdef01234567",clientId:"local-task"})}));
  const log=t.mock.method(TaskDeletion,"create",async()=>({}));
  const result=await applyOperation("user",{entityId:"local-task",opType:"delete"});
  assert.equal(result.deleted,true);
  assert.deepEqual(remove.mock.calls[0].arguments[0],{userId:"user",clientId:"local-task"});
  assert.deepEqual(log.mock.calls[0].arguments[0],{userId:"user",taskId:"local-task"});
});

test("inbox conversion sync resolves the locally created task", async t => {
  const taskId="0123456789abcdef01234567";
  t.mock.method(Task,"findOne",()=>({lean:async()=>({_id:taskId})}));
  const update=t.mock.method(InboxItem,"findOneAndUpdate",()=>({lean:async()=>({updatedAt:new Date()})}));
  const result=await applyExtra("user",{entityType:"inbox",entityId:"local-inbox",opType:"update",
    payload:{title:"Thought",status:"processed",convertedTaskId:"local-task"}});
  assert.equal(result.status,"synced");
  assert.equal(update.mock.calls[0].arguments[1].$set.convertedTaskId,taskId);
});

test("extra pull returns canonical client identifiers for sessions", async t => {
  const query=rows=>({sort:()=>({populate:()=>({lean:async()=>rows})})});
  t.mock.method(InboxItem,"find",()=>query([{_id:"inbox",clientId:"local-inbox"}]));
  t.mock.method(FocusSession,"find",()=>query([{_id:"focus",clientId:"local-focus",taskId:{_id:"server-task",clientId:"local-task"}}]));
  const snapshot=await extraSnapshot("user");
  assert.equal(snapshot.inbox[0].id,"local-inbox");
  assert.equal(snapshot.focusSessions[0].taskId,"local-task");
});
