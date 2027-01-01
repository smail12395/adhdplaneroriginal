import React, { useEffect, useState } from 'react';
import { Icon } from './Icons';
import { TaskDialog } from './TaskDialog';

export function BrainDump({items,changed,onError,profile}) {
  const [title,setTitle]=useState(''),[search,setSearch]=useState(''),[filter,setFilter]=useState('all');
  const [editing,setEditing]=useState(null),[converting,setConverting]=useState(null);
  async function save(item) {
    try {await window.adhd.entities.save('inbox',item);await changed();setTitle('');setEditing(null);}
    catch(e){onError(e.message);}
  }
  async function remove(item) {
    if(!window.confirm('Delete this thought?'))return;
    try{await window.adhd.entities.delete('inbox',item.id);await changed();}catch(e){onError(e.message);}
  }
  async function convert(data) {
    await window.adhd.entities.convert(converting.id,data);setConverting(null);await changed();
  }
  return <><section className="page-heading"><div><div className="eyebrow">CAPTURE WITHOUT ORGANIZING</div><h1>Brain Dump</h1><p>Write it down now. Decide what it means later.</p></div></section>
    <form className="panel capture-form" onSubmit={e=>{e.preventDefault();if(title.trim())void save({title:title.trim(),status:'inbox',priority:'medium',notes:''});}}>
      <input autoFocus placeholder="What's on your mind?" required maxLength={160} value={title} onChange={e=>setTitle(e.target.value)}/>
      <button className="primary"><Icon name="plus" size={17}/> Capture</button></form>
    <div className="planner-toolbar"><input placeholder="Search inbox" value={search} onChange={e=>setSearch(e.target.value)}/>
      <select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All items</option><option value="inbox">Unprocessed</option><option value="processed">Processed</option></select></div>
    <div className="extra-list">{items.filter(i=>(filter==='all'||i.status===filter)&&(i.title+' '+(i.notes||'')).toLowerCase().includes(search.toLowerCase())).map(item=>
      <section className="panel" key={item.id}>{editing?.id===item.id?<form className="task-form" onSubmit={e=>{e.preventDefault();save(editing);}}>
        <label>Title<input required value={editing.title} onChange={e=>setEditing({...editing,title:e.target.value})}/></label>
        <label>Notes<textarea value={editing.notes||''} onChange={e=>setEditing({...editing,notes:e.target.value})}/></label>
        <label>Priority<select value={editing.priority} onChange={e=>setEditing({...editing,priority:e.target.value})}>{['low','medium','high'].map(v=><option key={v}>{v}</option>)}</select></label>
        <label>Category<input value={editing.category||''} onChange={e=>setEditing({...editing,category:e.target.value})}/></label>
        <label>Estimated minutes<input type="number" min="1" max="1440" value={editing.estimatedMinutes||''} onChange={e=>setEditing({...editing,estimatedMinutes:e.target.value?+e.target.value:null})}/></label>
        <div className="dialog-actions"><button type="button" className="secondary" onClick={()=>setEditing(null)}>Cancel</button><button className="primary">Save</button></div>
      </form>:<div className="extra-row"><div><h2>{item.title}</h2><p>{item.notes||'No notes yet.'}</p><small>{item.status} · {item.priority||'medium'} · {item.category||'General'}</small></div>
        <div className="card-actions">{item.status!=='processed'&&<button className="soft" onClick={()=>setConverting({title:item.title,description:item.notes,priority:item.priority,category:item.category,estimatedMinutes:item.estimatedMinutes,dueDate:item.dueDate,item})}>Convert</button>}
        <button className="icon-btn" aria-label="Edit thought" onClick={()=>setEditing(item)}><Icon name="edit" size={17}/></button>
        <button className="icon-btn" aria-label="Delete thought" onClick={()=>remove(item)}><Icon name="trash" size={17}/></button></div></div>}</section>)}</div>
    {!items.length&&<p className="empty">Your mind is clear. Capture a thought whenever you need to.</p>}
    {converting&&<TaskDialog initial={converting} profile={profile} onSave={convert} onClose={()=>setConverting(null)}/>}
  </>;
}
const empty={minutes:25,taskId:'',startedAt:null,runningSince:null,elapsedMs:0,endedAt:null,outcome:null};
function elapsed(s,now){return Math.min(s.minutes*60000,s.elapsedMs+(s.runningSince?Math.max(0,now-s.runningSince):0));}
export function Focus({tasks,sessions,user,changed,onError,onToggle}) {
  const key='daylight-focus-'+(user._id||user.id);
  const [session,setSession]=useState(()=>{try{return {...empty,...JSON.parse(localStorage.getItem(key)||'{}')};}catch{return empty;}});
  const [now,setNow]=useState(Date.now),[energy,setEnergy]=useState('medium'),[available,setAvailable]=useState(30),[notice,setNotice]=useState('');
  useEffect(()=>{try{localStorage.setItem(key,JSON.stringify(session));}catch{}},[key,session]);
  useEffect(()=>{if(!session.runningSince)return;const timer=setInterval(()=>setNow(Date.now()),250);return()=>clearInterval(timer);},[session.runningSince]);
  useEffect(()=>{if(session.runningSince&&elapsed(session,now)>=session.minutes*60000)
    setSession(s=>({...s,elapsedMs:s.minutes*60000,endedAt:s.runningSince+s.minutes*60000-s.elapsedMs,runningSince:null,outcome:'completed'}));},[now,session]);
  const used=elapsed(session,now), remaining=Math.max(0,Math.ceil((session.minutes*60000-used)/1000));
  const selected=tasks.find(t=>t.id===session.taskId);
  const suggestions=tasks.filter(t=>!['completed','archived'].includes(t.status)).sort((a,b)=>
    ((b.energyRequired===energy?2:0)+(b.estimatedMinutes<=available?1:0)+['low','medium','high'].indexOf(b.priority))-
    ((a.energyRequired===energy?2:0)+(a.estimatedMinutes<=available?1:0)+['low','medium','high'].indexOf(a.priority))).slice(0,5);
  function start(){const t=Date.now();setNow(t);setNotice('');setSession(s=>({...s,startedAt:s.startedAt||t,runningSince:t}));}
  function pause(stop=false){const t=Date.now();setNow(t);setSession(s=>({...s,elapsedMs:elapsed(s,t),runningSince:null,...(stop?{endedAt:t,outcome:'stopped'}:{})}));}
  async function save(){
    try{await window.adhd.entities.save('focus',{taskId:session.taskId||null,startedAt:new Date(session.startedAt).toISOString(),
      endedAt:new Date(session.endedAt).toISOString(),durationSeconds:Math.max(1,Math.round(session.elapsedMs/1000)),outcome:session.outcome});
      setSession({...empty,minutes:session.minutes,taskId:session.taskId});setNotice('Focus session saved. Every minute counts.');await changed();
    }catch(e){onError(e.message);}
  }
  return <><section className="page-heading"><div><div className="eyebrow">ONE THING AT A TIME</div><h1>Focus space</h1><p>Choose a task that fits your energy and give it a little room.</p></div></section>
    {notice&&<div className="banner" role="status">{notice}</div>}
    <div className="overview-grid"><section className="panel focus-timer"><div className="eyebrow">FOCUS TIMER</div><h2>{selected?.title||'Open focus session'}</h2>
      <div className="timer-ring" style={{'--progress':used/(session.minutes*60000)*100+'%'}}><div><strong>{String(Math.floor(remaining/60)).padStart(2,'0')}:{String(remaining%60).padStart(2,'0')}</strong><small>{session.outcome?'Session ended':session.runningSince?'Focusing':session.startedAt?'Paused':'Ready when you are'}</small></div></div>
      {!session.startedAt&&<div className="choices">{[5,15,25,45].map(n=><button className={'chip '+(session.minutes===n?'selected':'')} key={n} onClick={()=>setSession(s=>({...s,minutes:n}))}>{n} min</button>)}</div>}
      <div className="dialog-actions">{session.outcome?<><button className="primary" onClick={save}>Save session</button><button className="secondary" onClick={()=>setSession(empty)}>Discard</button></>
        :<><button className="primary" onClick={()=>session.runningSince?pause():start()}>{session.runningSince?'Pause':session.startedAt?'Resume':'Start focus'}</button>
        {session.startedAt&&<button className="secondary" onClick={()=>pause(true)}>End session</button>}</>}</div>
      {selected&&!session.outcome&&selected.status!=='completed'&&<button className="soft" onClick={()=>onToggle(selected)}>Mark task complete</button>}
    </section><section className="panel"><div className="eyebrow">ENERGY CHECK-IN</div><h2>What fits right now?</h2>
      <p className="muted">Suggestions balance your available time, priority and energy.</p>
      <div className="choices">{['low','medium','high'].map(v=><button className={'chip '+(energy===v?'selected':'')} key={v} onClick={()=>setEnergy(v)}>{v}</button>)}</div>
      <label>Available time <select value={available} onChange={e=>setAvailable(+e.target.value)}>{[5,15,30,45,60,90].map(n=><option key={n} value={n}>{n} minutes</option>)}</select></label>
      <div className="suggestions">{suggestions.map(t=><button key={t.id} disabled={Boolean(session.startedAt)} onClick={()=>setSession(s=>({...s,taskId:t.id,minutes:t.estimatedMinutes||25}))}><span><Icon name="spark" size={16}/></span><div><b>{t.title}</b><small>{t.energyRequired} energy · {t.estimatedMinutes||'Flexible'} min</small></div></button>)}</div>
      {!suggestions.length&&<p className="empty">Add a task to get suggestions.</p>}
      {!session.startedAt&&session.taskId&&<button className="soft" onClick={()=>setSession(s=>({...s,taskId:''}))}>Clear selection</button>}
    </section></div>
    <section className="panel planner-extra"><div className="eyebrow">YOUR PROGRESS</div><h2>Recent sessions</h2>
      {sessions.length?sessions.slice(0,10).map(s=><div className="extra-row" key={s.id}><span>{new Date(s.endedAt).toLocaleDateString()} · {s.outcome}</span><b>{Math.max(1,Math.round(s.durationSeconds/60))} min</b></div>):<p className="muted">Saved sessions will appear here.</p>}
    </section></>;
}
