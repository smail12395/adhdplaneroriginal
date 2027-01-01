import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Icon } from './Icons';
import { toWallTime, fromWallTime } from './dateTime.mjs';
import { localDateRange, addLocalDays, localWeekStart } from '../../../packages/core/src/timezones/timeZone.js';

function start(key,zone) { return localDateRange(key,zone).start.getTime(); }
function today(zone) { return toWallTime(new Date(),zone).slice(0,10); }
function label(ms,zone,format,options) {
  return new Intl.DateTimeFormat('en-US',{timeZone:zone,...options,...(options.hour?{hour12:format==='12h'}:{})}).format(new Date(ms));
}
const scale=56/60;

function layoutForDay(tasks,day,preview) {
  const entries=tasks.filter(t=>t.scheduledStart&&t.status!=='archived').map(t=>{
    const item=preview?.id===t.id?{...t,...preview}:t;
    const a=Date.parse(item.scheduledStart);
    const b=Date.parse(item.scheduledEnd)||a+(item.estimatedMinutes||30)*60000;
    return {task:t,a:Math.max(day.start,a),b:Math.min(day.end,b)};
  }).filter(x=>Number.isFinite(x.a)&&x.b>x.a).sort((a,b)=>a.a-b.a);
  let group=[],ends=[],limit=0;
  function finish(){for(const entry of group)entry.columns=ends.length;group=[];ends=[];limit=0;}
  for(const entry of entries){
    if(group.length&&entry.a>=limit)finish();
    let lane=ends.findIndex(end=>end<=entry.a);
    if(lane<0)lane=ends.length;
    ends[lane]=entry.b;entry.lane=lane;group.push(entry);limit=Math.max(limit,entry.b);
  }
  finish();return entries;
}

function Timeline({keys,tasks,profile,onCreate,onEdit,onToggle,onDelete,onUpdate,scrollRequest}) {
  const zone=profile.timeZone||'UTC', format=profile.timeFormat||'24h';
  const root=useRef(null), gesture=useRef(null);
  const [preview,setPreview]=useState(null),[now,setNow]=useState(Date.now);
  const days=keys.map(key=>({key,start:start(key,zone),end:start(addLocalDays(key,1),zone)}));
  useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),15000);return ()=>clearInterval(timer);},[]);
  function scrollToCurrent(smooth=false) {
    const day=days.find(d=>d.start<=Date.now()&&Date.now()<d.end);
    if(!day || !root.current)return;
    const block=root.current.querySelector('[data-day="'+day.key+'"]');
    const target=block?.querySelector('.current-line')||block;
    target?.scrollIntoView({block:'center',inline:'nearest',behavior:smooth&&!matchMedia('(prefers-reduced-motion: reduce)').matches?'smooth':'instant'});
  }
  useLayoutEffect(()=>{
    let second;
    const first=requestAnimationFrame(()=>{second=requestAnimationFrame(()=>scrollToCurrent(false));});
    return ()=>{cancelAnimationFrame(first);if(second)cancelAnimationFrame(second);};
  },[keys.join(','),zone,scrollRequest]);

  function slotAt(e,col) {
    const rect=col.getBoundingClientRect();
    const length=(+col.dataset.end- +col.dataset.start)/60000;
    const mins=Math.max(0,Math.min(length-15,Math.floor((e.clientY-rect.top)/scale/15)*15));
    return +col.dataset.start+mins*60000;
  }
  function begin(e,task,mode) {
    if(e.button!==0)return;
    e.stopPropagation();
    const col=e.currentTarget.closest('.planner-column');
    gesture.current={task,mode,pointer:e.pointerId,y:e.clientY,x:e.clientX,
      offset:slotAt(e,col)-Date.parse(task.scheduledStart),moved:false};
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e) {
    const g=gesture.current;if(!g||g.pointer!==e.pointerId)return;
    if(Math.hypot(e.clientX-g.x,e.clientY-g.y)<5&&!g.moved)return;
    g.moved=true;
    const col=document.elementFromPoint(e.clientX,e.clientY)?.closest('.planner-column');
    if(!col)return;
    const target=slotAt(e,col),a=Date.parse(g.task.scheduledStart),b=Date.parse(g.task.scheduledEnd)||a+30*60000;
    const next=g.mode==='resize-start'?{scheduledStart:new Date(Math.min(b-15*60000,target)).toISOString(),scheduledEnd:new Date(b).toISOString()}
      :g.mode==='resize'?{scheduledStart:new Date(a).toISOString(),scheduledEnd:new Date(Math.max(a+15*60000,target+15*60000)).toISOString()}
      :{scheduledStart:new Date(target-g.offset).toISOString(),scheduledEnd:new Date(target-g.offset+b-a).toISOString(),dueDate:new Date(start(col.dataset.key,zone)).toISOString()};
    g.next=next;setPreview({id:g.task.id,...next});
  }
  function end(e) {
    const g=gesture.current;if(!g||g.pointer!==e.pointerId)return;
    gesture.current=null;setPreview(null);
    if(g.moved&&g.next)void onUpdate(g.task,g.next);
    else if(!g.moved&&g.mode==='move')onEdit(g.task);
  }
  return <>
    <div className="timeline-scroll" ref={root}><div className="timeline">
      {days.map(day=><div className="timeline-day" data-day={day.key} key={day.key}>
        <div className={'timeline-header '+(day.key===today(zone)?'today':'')}>{label(day.start,zone,format,{weekday:'long',month:'long',day:'numeric'})}</div>
        <div className="planner-column" data-key={day.key} data-start={day.start} data-end={day.end} style={{height:(day.end-day.start)/60000*scale}}
          onClick={e=>{if(e.target===e.currentTarget)onCreate(new Date(slotAt(e,e.currentTarget)).toISOString());}}>
          {Array.from({length:Math.ceil((day.end-day.start)/3600000)},(_,i)=><div className="slot-line" key={i} style={{top:i*60*scale}}>
            <span>{label(day.start+i*3600000,zone,format,{hour:'numeric',minute:'2-digit'})}</span></div>)}
          {now>=day.start&&now<day.end&&<div className="current-line" style={{top:(now-day.start)/60000*scale}}/>}
          {layoutForDay(tasks,day,preview).map(({task:t,a,b,lane,columns})=><div className={'timeline-task '+(t.status==='completed'?'done':'')} key={t.id}
            style={{top:(a-day.start)/60000*scale,height:Math.max(30,(b-a)/60000*scale),
              left:'calc(72px + (100% - 80px) * '+lane/columns+')',width:'calc((100% - 80px) / '+columns+')',right:'auto','--task-color':t.color||'#71886d'}}
            onPointerDown={e=>begin(e,t,'move')} onPointerMove={move} onPointerUp={end}
            onPointerCancel={()=>{gesture.current=null;setPreview(null);}} onClick={e=>e.stopPropagation()}>
            <strong>{t.title}</strong><small>{label(a,zone,format,{hour:'numeric',minute:'2-digit'})} – {label(b,zone,format,{hour:'numeric',minute:'2-digit'})} · {t.priority} priority</small>
            {b-a>=60*60000&&t.description&&<p className="timeline-description">{t.description}</p>}
            <div className="timeline-actions" onPointerDown={e=>e.stopPropagation()}>
              <button title="Toggle completion" onClick={()=>onToggle(t)}><Icon name="check" size={15}/></button>
              <button title="Delete" onClick={()=>onDelete(t)}><Icon name="trash" size={15}/></button>
            </div>
            <div className="resize-handle resize-start" title="Resize start" onPointerDown={e=>begin(e,t,'resize-start')} onPointerMove={move} onPointerUp={end}/>
            <div className="resize-handle" title="Resize end" onPointerDown={e=>begin(e,t,'resize')} onPointerMove={move} onPointerUp={end}/>
          </div>)}
        </div>
      </div>)}
    </div></div>
    {days.some(d=>d.start<=now&&now<d.end)&&<button className="scroll-today" onClick={()=>scrollToCurrent(true)}>↑ Today</button>}
  </>;
}

export function Planner({kind,profile,tasks,onCreate,onEdit,onToggle,onDelete,onUpdate}) {
  const zone=profile.timeZone||'UTC',first=profile.preferences?.firstDayOfWeek??1;
  const [date,setDate]=useState(()=>today(zone)),[view,setView]=useState(kind==='Daily Planner'?'day':'week');
  const [selecting,setSelecting]=useState(false),[selected,setSelected]=useState([]),[scrollRequest,setScrollRequest]=useState(0);
  const monthRef=useRef(null),current=today(zone);
  const keys=useMemo(()=>view==='day'?[date]:Array.from({length:7},(_,i)=>addLocalDays(localWeekStart(date,first),i)),[date,view,first]);
  useEffect(()=>{if(view==='month')monthRef.current?.querySelector('[data-current=true]')?.scrollIntoView({block:'nearest'});},[date,view,current]);
  function shift(n){
    if(view!=='month')return setDate(addLocalDays(date,n*(view==='day'?1:7)));
    const d=new Date(date.slice(0,7)+'-01T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+n);setDate(d.toISOString().slice(0,10));
  }
  const monthKeys=Array.from({length:42},(_,i)=>addLocalDays(localWeekStart(date.slice(0,7)+'-01',first),i));
  const dayTasks=tasks.filter(t=>t.status!=='archived'&&(t.scheduledStart||t.dueDate)&&toWallTime(t.scheduledStart||t.dueDate,zone).slice(0,10)===date);
  function moveMonth(t,k) {
    const wall=toWallTime(t.scheduledStart||t.dueDate,zone);
    const ms=Date.parse(fromWallTime(k+'T'+(wall.slice(11)||'09:00'),zone));
    const duration=(Date.parse(t.scheduledEnd)-Date.parse(t.scheduledStart))||((t.estimatedMinutes||30)*60000);
    void onUpdate(t,{scheduledStart:new Date(ms).toISOString(),scheduledEnd:new Date(ms+duration).toISOString(),dueDate:new Date(start(k,zone)).toISOString()});
  }
  return <>
    <section className="page-heading"><div><div className="eyebrow">PLAN WITH SPACE</div><h1>{kind}</h1>
      <p>{view==='day'?'Plan a realistic day at your pace.':'See your schedule and move tasks where they fit.'}</p></div>
      <div className="card-actions"><button className="secondary" onClick={()=>{setSelected([]);setSelecting(true);}}>Add existing</button>
        <button className="primary" onClick={()=>onCreate(fromWallTime(date+'T09:00',zone))}><Icon name="plus" size={17}/> New task</button></div>
    </section>
    <section className="panel planner-panel"><div className="planner-toolbar">
      <button className="secondary" onClick={()=>shift(-1)} aria-label="Previous">‹</button>
      <button className="secondary" onClick={()=>{setDate(current);setScrollRequest(n=>n+1);}}>Today</button>
      <button className="secondary" onClick={()=>shift(1)} aria-label="Next">›</button>
      <input aria-label="Selected date" type="date" value={date} onChange={e=>e.target.value&&setDate(e.target.value)}/>
      {kind==='Calendar'&&<div className="choices">{['week','month'].map(v=><button key={v} className={'chip '+(view===v?'selected':'')} onClick={()=>setView(v)}>{v}</button>)}</div>}
      <small>{zone} · {profile.timeFormat||'24h'}</small>
    </div>
    {view==='month'?<div className="month-grid" ref={monthRef}>{monthKeys.map(k=><button key={k} data-current={k===current}
      className={'month-cell '+(k.slice(0,7)!==date.slice(0,7)?'outside':'')}
      onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const t=tasks.find(x=>x.id===e.dataTransfer.getData('text/plain'));if(t)moveMonth(t,k);}}
      onClick={()=>{setDate(k);setView('week');}}>
      <b>{Number(k.slice(-2))}</b>{tasks.filter(t=>{const v=t.scheduledStart||t.dueDate;return v&&toWallTime(v,zone).slice(0,10)===k;}).slice(0,3).map(t=>
        <small key={t.id} draggable onDragStart={e=>e.dataTransfer.setData('text/plain',t.id)} onClick={e=>{e.stopPropagation();onEdit(t);}}>{t.title}</small>)}
    </button>)}</div>:<Timeline {...{keys,tasks,profile,onCreate,onEdit,onToggle,onDelete,onUpdate,scrollRequest}}/>}
    </section>
    {selecting&&<div className="selection-backdrop"><section className="panel selection-panel" role="dialog" aria-modal="true" aria-label="Schedule existing tasks">
      <h2>Add existing tasks</h2><p className="muted">Schedule selected tasks on {date} at 09:00.</p>
      {tasks.filter(t=>!['completed','archived'].includes(t.status)).map(t=><label className="toggle" key={t.id}>
        <input type="checkbox" checked={selected.includes(t.id)} onChange={e=>setSelected(s=>e.target.checked?[...s,t.id]:s.filter(id=>id!==t.id))}/>{t.title}</label>)}
      <div className="dialog-actions"><button className="secondary" onClick={()=>setSelecting(false)}>Cancel</button>
      <button className="primary" disabled={!selected.length} onClick={async()=>{
        const ms=Date.parse(fromWallTime(date+'T09:00',zone));
        for(const t of tasks.filter(t=>selected.includes(t.id)))await onUpdate(t,{scheduledStart:new Date(ms).toISOString(),
          scheduledEnd:new Date(ms+((Date.parse(t.scheduledEnd)-Date.parse(t.scheduledStart))/60000||t.estimatedMinutes||30)*60000).toISOString(),
          dueDate:new Date(start(date,zone)).toISOString()});
        setSelecting(false);
      }}>Schedule</button></div>
    </section></div>}
    {view==='day'&&<>
      <section className="panel planner-extra"><div className="eyebrow">DAILY PROGRESS</div>
        <strong>{dayTasks.length?Math.round(dayTasks.filter(t=>t.status==='completed').length/dayTasks.length*100):0}% complete</strong></section>
      <section className="panel planner-extra"><div className="eyebrow">TOP PRIORITIES</div><h2>What matters most</h2>
        {dayTasks.filter(t=>t.status!=='completed').sort((a,b)=>['low','medium','high'].indexOf(b.priority)-['low','medium','high'].indexOf(a.priority)).slice(0,3).map(t=><p key={t.id}>{t.title}</p>)}</section>
      <section className="panel planner-extra"><h2>Unscheduled</h2>{dayTasks.filter(t=>!t.scheduledStart).map(t=><button className="secondary" key={t.id} onClick={()=>onEdit(t)}>{t.title}</button>)}</section>
    </>}
  </>;
}
