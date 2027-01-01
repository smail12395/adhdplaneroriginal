import React, { useEffect, useState } from 'react';
import { Icon } from './Icons';
import { TaskDialog } from './TaskDialog';
import { rankTasks } from '../../../packages/core/src/tasks/taskLogic.js';
import { useSuggestionPreferences } from './useSuggestionPreferences.js';

const levels = ['low','medium','high'];
const stages = [['all','All tasks'],['inbox','Inbox'],['todo','Next up'],['in-progress','In progress'],['completed','Completed'],['archived','Someday']];
const accents = ['#71886d','#6d7f9c','#8c6d9c','#b06f64','#9b7a48'];
const uid = u => u?._id || u?.id;
function appearance(profile) {
  const p = profile?.preferences || {};
  const root = document.documentElement;
  const color = /^#[0-9a-f]{6}$/i.test(p.accentColor || '') ? p.accentColor : accents[0];
  root.style.setProperty('--accent', color);
  root.dataset.theme = p.theme === 'system' || !p.theme
    ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : p.theme;
  root.dataset.calm = String(Boolean(p.calmMode));
}
function formatDate(value, profile, opts) {
  try { return new Intl.DateTimeFormat(profile?.locale || 'en-US', {
    timeZone: profile?.timeZone || 'UTC', ...opts,
    ...(opts.hour ? {hour12: profile?.timeFormat === '12h'} : {})
  }).format(new Date(value)); } catch { return ''; }
}
function TaskRow({task, profile, toggle, edit, remove, stage}) {
  const color = /^#[0-9a-f]{6}$/i.test(task.color || '') ? task.color : '#71886d';
  return <div className={'task-row '+(task.status==='completed'?'done':'')} style={{'--task-color':color}}>
    <button className="check-btn" aria-label={task.status==='completed'?'Reopen task':'Complete task'} onClick={()=>toggle(task)}>{task.status==='completed' && <Icon name="check" size={15}/>}</button>
    <div className="task-copy"><strong>{task.title}</strong><small>{task.estimatedMinutes ? task.estimatedMinutes+' min' : 'Flexible'} · {task.category || 'General'}{task.dueDate ? ' · Due '+formatDate(task.dueDate,profile,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}) : ''}</small></div>
    <span className={'priority '+task.priority}>{task.priority}</span>
    {stage && <select className="stage-select" aria-label={'Status of '+task.title} value={task.status} onChange={e=>stage(task,e.target.value)}>{stages.slice(1).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select>}
    <button className="icon-btn" onClick={()=>edit(task)} aria-label={'Edit '+task.title}><Icon name="edit" size={17}/></button>
    {remove && <button className="icon-btn" onClick={()=>remove(task)} aria-label={'Delete '+task.title}><Icon name="trash" size={17}/></button>}
  </div>;
}
export function Overview({tasks, profile, add, toggle, edit, go, onSavePreferences}) {
  const completed = tasks.filter(t=>t.status==='completed').length;
  const open = tasks.filter(t=>!['completed','archived'].includes(t.status));
  const progress = tasks.length ? Math.round(completed/tasks.length*100) : 0;
  const savePreferences = async (desired) => {
    if (!onSavePreferences) throw new Error('Preferences are not available.');
    await onSavePreferences(desired);
  };
  const { energy, minutes, setEnergy, setMinutes, saving, error, retry } =
    useSuggestionPreferences(profile, savePreferences);
  const suggestions = rankTasks(open, { energyLevel: energy, availableMinutes: minutes }, 3);
  return <>
    <section className="welcome"><div><div className="eyebrow">YOUR SPACE TO RESET & BEGIN</div><h1>A little progress<br/><em>is still progress.</em></h1><p>Take a breath. Let's make today feel a little lighter.</p></div>
      <div className="date-card"><small>TODAY</small><strong>{formatDate(new Date(),profile,{weekday:'long'})}</strong><span>{formatDate(new Date(),profile,{month:'long',day:'numeric',year:'numeric'})}</span></div></section>
    <div className="stats">
      <div className="stat"><span className="stat-icon"><Icon name="check"/></span><div className="eyebrow">LIST PROGRESS</div><strong>{progress}%</strong><div className="progress"><i style={{width:progress+'%'}}/></div><small>{completed} of {tasks.length} tasks completed</small></div>
      <div className="stat"><span className="stat-icon lilac"><Icon name="tasks"/></span><div className="eyebrow">ON YOUR LIST</div><strong>{open.length}</strong><small>One thing at a time</small></div>
      <div className="stat"><span className="stat-icon peach"><Icon name="clock"/></span><div className="eyebrow">TIME PLANNED</div><strong>{open.reduce((n,t)=>n+(t.estimatedMinutes||0),0)} <sub>min</sub></strong><small>Across your open tasks</small></div>
    </div>
    <div className="overview-grid"><section className="panel"><div className="panel-head"><div><div className="eyebrow">MAKE SPACE FOR WHAT MATTERS</div><h2>Your tasks</h2></div><button className="soft" onClick={add}><Icon name="plus" size={16}/> Add task</button></div>
      <div className="rows">{tasks.slice(0,5).map(t=><TaskRow key={t.id} task={t} profile={profile} toggle={toggle} edit={edit}/>)}</div>
      {!tasks.length && <p className="empty">Your list is clear. Add a small task when you're ready.</p>}
      <button className="text-link" onClick={()=>go('Tasks')}>View all tasks →</button>
    </section><section className="panel gentle"><div className="panel-head"><span className="stat-icon"><Icon name="spark"/></span><div><div className="eyebrow">A GENTLE NUDGE</div><h2>Find your next step</h2></div></div>
      <p>Find something that fits the energy you have right now.</p><div className="eyebrow">MY ENERGY RIGHT NOW</div>
      <div className="choices">{levels.map(v=><button className={'chip '+(energy===v?'selected':'')} key={v} onClick={()=>setEnergy(v)}>{v}</button>)}</div>
      <div className="panel-head"><span className="eyebrow">TIME I HAVE</span><b>{minutes} min</b></div>
      <input className="range" type="range" min="5" max="120" step="5" value={minutes} onChange={e=>setMinutes(+e.target.value)}/>
      <div className="suggestions">{suggestions.map((t,i)=><button key={t.id} onClick={()=>edit(t)}><span>0{i+1}</span><div><b>{t.title}</b><small>{t.estimatedMinutes || 'Flexible'} min · {t.energyRequired} energy</small></div></button>)}</div>
      {!suggestions.length && <p>No tasks fit your current energy and time. Try changing your energy level or available time.</p>}
      <div className="nudge-status">
        {error ? <><span>Couldn't save your preferences.</span><button className="text-link" onClick={retry}>Retry</button></> : null}
        {!error && (saving ? 'Saving your plan…' : 'You can change your plan at any time.')}
      </div>
    </section></div>
    <div className="note"><Icon name="wind"/><div><b>It's okay to begin again.</b><small>Your planner is here to support you, one day at a time.</small></div></div>
  </>;
}
export function Tasks({tasks,profile,add,toggle,edit,remove,stage}) {
  const [filter,setFilter]=useState('all'), [search,setSearch]=useState(''), [priority,setPriority]=useState(''), [sort,setSort]=useState('updated');
  const filtered=tasks.filter(t=>(filter==='all'||t.status===filter)&&(!priority||t.priority===priority)&&
    ((t.title+' '+(t.description||'')+' '+(t.category||'')).toLowerCase().includes(search.toLowerCase())))
    .sort((a,b)=>sort==='due' ? (a.dueDate||'9999').localeCompare(b.dueDate||'9999') : sort==='priority' ?
      levels.indexOf(b.priority)-levels.indexOf(a.priority) : (b.updatedAt||'').localeCompare(a.updatedAt||''));
  return <><section className="page-heading"><div><div className="eyebrow">KEEP THE LIST CLEAR</div><h1>Tasks</h1><p>Capture, organize, complete, and reopen tasks at your pace.</p></div><button className="primary" onClick={add}><Icon name="plus" size={18}/> Add task</button></section>
    <section className="panel"><div className="toolbar"><label className="search"><Icon name="search" size={18}/><input placeholder="Search title or description" value={search} onChange={e=>setSearch(e.target.value)}/></label>
      <select aria-label="Priority filter" value={priority} onChange={e=>setPriority(e.target.value)}><option value="">All priorities</option>{levels.map(v=><option key={v}>{v}</option>)}</select>
      <select aria-label="Sort tasks" value={sort} onChange={e=>setSort(e.target.value)}><option value="updated">Recently updated</option><option value="due">Due date</option><option value="priority">Priority</option></select></div>
      <div className="choices wrap">{stages.map(([v,l])=><button key={v} className={'chip '+(filter===v?'selected':'')} onClick={()=>setFilter(v)}>{l}</button>)}</div>
      <div className="eyebrow">{filtered.length} TASKS</div><div className="rows">{filtered.map(t=><TaskRow key={t.id} {...{task:t,profile,toggle,edit,remove,stage}}/>)}</div>
      {!filtered.length && <p className="empty">No tasks match this view.</p>}</section></>;
}
export function Profile({profile,save,logout}) {
  const [form,setForm]=useState(()=>{
    const saved = profile.preferences || {};
    const savedSuggestion = saved.suggestionPreferences || {};
    return {name:profile.name||'', timeZone:profile.timeZone||'UTC',timeZoneMode:profile.timeZoneMode||'manual',
      locale:profile.locale||'en-US',timeFormat:profile.timeFormat||'24h',preferences:{
        theme:'light',accentColor:accents[0],calmMode:false,notifications:true,preferredEnergy:'medium',firstDayOfWeek:1,
        defaultPlanningPreferences:{defaultMinutes:30,defaultEnergy:'medium'},
        ...saved,
        suggestionPreferences:{
          energyLevel: savedSuggestion.energyLevel || saved.preferredEnergy || 'medium',
          availableTime: savedSuggestion.availableTime || saved.defaultPlanningPreferences?.defaultMinutes || 30
        }
      }};
  });
  const [message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  const zones=typeof Intl.supportedValuesOf==='function'?['UTC',...Intl.supportedValuesOf('timeZone')]:['UTC',profile.timeZone];
  const set=(k,v)=>setForm(f=>({...f,[k]:v}));
  const pref=(k,v)=>setForm(f=>({...f,preferences:{...f.preferences,[k]:v}}));
  async function submit(e) {e.preventDefault();setBusy(true);try{await save(form);setMessage('Profile saved on this device.');}catch(err){setMessage(err.message);}finally{setBusy(false);}}
  return <><section className="page-heading"><div><div className="eyebrow">YOUR WORKSPACE</div><h1>Profile</h1><p>Make your planner feel like yours.</p></div></section>
    <form onSubmit={submit} className="profile-grid"><section className="panel profile-panel"><div className="eyebrow">ACCOUNT</div><h2>Personal details</h2>
      <div className="identity"><span>{(form.name||profile.email||'?')[0].toUpperCase()}</span><div><b>{form.name}</b><small>{profile.email}</small></div></div>
      <label>Name<input required maxLength={100} value={form.name} onChange={e=>set('name',e.target.value)}/></label>
      <label>Time zone mode<select value={form.timeZoneMode} onChange={e=>{set('timeZoneMode',e.target.value);if(e.target.value==='automatic')set('timeZone',Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC');}}><option value="automatic">Automatic</option><option value="manual">Manual</option></select></label>
      <small>{form.timeZoneMode==='automatic'?'The planner checks the computer timezone automatically.':'Your selected timezone stays fixed until you change it.'}</small>
      <label>Time zone<select disabled={form.timeZoneMode==='automatic'} value={form.timeZone} onChange={e=>set('timeZone',e.target.value)}>{[...new Set([form.timeZone,...zones])].map(z=><option key={z}>{z}</option>)}</select></label>
      <label>Locale<input required value={form.locale} onChange={e=>set('locale',e.target.value)}/></label>
      <label>Time format<select value={form.timeFormat} onChange={e=>set('timeFormat',e.target.value)}><option value="12h">12 hour</option><option value="24h">24 hour</option></select></label>
    </section><section className="panel profile-panel"><div className="eyebrow">PREFERENCES</div><h2>Appearance & planning</h2>
      <label>Theme<select value={form.preferences.theme} onChange={e=>pref('theme',e.target.value)}>{['light','dark','system'].map(v=><option key={v}>{v}</option>)}</select></label>
      <fieldset><legend>Accent color</legend><div className="swatches">{accents.map(c=><button type="button" key={c} className={'swatch '+(form.preferences.accentColor===c?'chosen':'')} style={{background:c}} aria-label={'Accent '+c} onClick={()=>pref('accentColor',c)}/>)}<input type="color" aria-label="Custom accent color" value={form.preferences.accentColor} onChange={e=>pref('accentColor',e.target.value)}/></div></fieldset>
      <label className="toggle"><input type="checkbox" checked={form.preferences.calmMode} onChange={e=>pref('calmMode',e.target.checked)}/> Calm mode</label>
      <label className="toggle"><input type="checkbox" checked={form.preferences.notifications} onChange={e=>pref('notifications',e.target.checked)}/> Notifications preference</label>
      <label>Preferred energy<select value={form.preferences.suggestionPreferences.energyLevel} onChange={e=>pref('suggestionPreferences',{...form.preferences.suggestionPreferences,energyLevel:e.target.value})}>{levels.map(v=><option key={v}>{v}</option>)}</select></label>
      <small>Used by Overview to suggest tasks that fit your energy and time.</small>
      <label>Available time (minutes)<input type="number" min="5" max="1440" value={form.preferences.suggestionPreferences.availableTime} onChange={e=>pref('suggestionPreferences',{...form.preferences.suggestionPreferences,availableTime:Number(e.target.value)})}/></label>
      <label>First day of week<select value={form.preferences.firstDayOfWeek} onChange={e=>pref('firstDayOfWeek',+e.target.value)}>{['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'].map((d,i)=><option key={d} value={i}>{d}</option>)}</select></label>
      <button className="primary" disabled={busy}>{busy?'Saving…':'Save profile'}</button>{message && <p role="status">{message}</p>}
    </section></form><button className="secondary logout" onClick={logout}><Icon name="logout" size={17}/> Sign out</button></>;
}
