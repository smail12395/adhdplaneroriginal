import React, { useEffect, useRef, useState } from 'react';
import { Icon } from './Icons';
import { toWallTime, fromWallTime } from './dateTime.mjs';

const colors = ['#71886d','#6d7f9c','#8c6d9c','#b06f64','#9b7a48','#52918a'];
const statuses = [['inbox','Inbox'],['todo','Next up'],['in-progress','In progress'],['completed','Completed'],['archived','Someday']];
const levels = ['low','medium','high'];
export function TaskDialog({ task, initial, slot, profile, onSave, onClose }) {
  const source = task || initial;
  const zone = profile?.timeZone || 'UTC';
  const localInput = value => toWallTime(value, zone);
  const iso = value => fromWallTime(value, zone);
  const dialog = useRef(null);
  const [form, setForm] = useState(() => ({
    title: source?.title || '', color: source?.color || colors[Math.floor(Math.random()*colors.length)],
    description: source?.description || '', priority: source?.priority || 'medium',
    status: source?.status || 'todo', energyRequired: source?.energyRequired || 'medium',
    category: source?.category || '', estimatedMinutes: source?.estimatedMinutes || '',
    dueDate: localInput(source?.dueDate || slot), scheduledStart: localInput(source?.scheduledStart || slot),
    scheduledEnd: localInput(source?.scheduledEnd || (slot ? new Date(Date.parse(slot)+30*60000) : null)), frequency: source?.recurrence?.frequency || '',
    interval: source?.recurrence?.interval || 1, weekdays: source?.recurrence?.weekdays || []
  }));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => { const d = dialog.current; d.showModal(); return () => { if (d.open) d.close(); }; }, []);
  const set = (key, value) => setForm(f => ({...f, [key]: value}));
  async function submit(e) {
    e.preventDefault();
    if (!form.title.trim()) return setError('Title is required.');
    if (form.scheduledStart && form.scheduledEnd && form.scheduledEnd <= form.scheduledStart) return setError('End time must be after start time.');
    if (['weekly','selected-weekdays'].includes(form.frequency) && !form.weekdays.length) return setError('Choose at least one weekday.');
    const {frequency, interval, weekdays, ...fields} = form;
    setError('');
    try {
    const start = iso(form.scheduledStart) || iso(form.dueDate) || new Date().toISOString();
    const payload = {...fields, title: form.title.trim(), estimatedMinutes: form.estimatedMinutes ? Number(form.estimatedMinutes) : null,
      dueDate: iso(form.dueDate), scheduledStart: iso(form.scheduledStart), scheduledEnd: iso(form.scheduledEnd),
      recurrence: frequency ? {frequency, interval: Number(interval), weekdays, startDate: task?.recurrence?.startDate || start,
        timeZone: task?.recurrence?.timeZone || zone} : null};
    setSaving(true); setError('');
    await onSave(payload); } catch (err) { setError(err.message); } finally { setSaving(false); }
  }
  return <dialog ref={dialog} className="task-dialog" onCancel={onClose} onClick={e => {if(e.target === e.currentTarget) onClose();}}>
    <div className="dialog-head"><div><div className="eyebrow">YOUR TASK LIST</div><h2>{task ? 'Edit task' : 'Create task'}</h2></div>
      <button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="close" /></button></div>
    <form className="task-form" onSubmit={submit}>
      <label>Title<input autoFocus required maxLength={160} value={form.title} onChange={e=>set('title',e.target.value)} placeholder="What's on your mind?" /></label>
      <fieldset><legend>Task color</legend><div className="swatches">{colors.map(c=><button type="button" key={c} className={'swatch '+(form.color===c?'chosen':'')} style={{background:c}} aria-label={'Color '+c} aria-pressed={form.color===c} onClick={()=>set('color',c)} />)}
        <input type="color" aria-label="Custom task color" value={form.color} onChange={e=>set('color',e.target.value)} /></div></fieldset>
      <label>Description<textarea maxLength={2000} rows={3} value={form.description} onChange={e=>set('description',e.target.value)} placeholder="Add a few details" /></label>
      <div className="form-grid">
        <label>Priority<select value={form.priority} onChange={e=>set('priority',e.target.value)}>{levels.map(v=><option key={v} value={v}>{v}</option>)}</select></label>
        <label>Status<select value={form.status} onChange={e=>set('status',e.target.value)}>{statuses.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
        <label>Energy needed<select value={form.energyRequired} onChange={e=>set('energyRequired',e.target.value)}>{levels.map(v=><option key={v} value={v}>{v}</option>)}</select></label>
        <label>Category<input maxLength={80} value={form.category} onChange={e=>set('category',e.target.value)} placeholder="General" /></label>
        <label>Estimated minutes<input type="number" min="1" max="1440" value={form.estimatedMinutes} onChange={e=>set('estimatedMinutes',e.target.value)} /></label>
        <label>Deadline<input type="datetime-local" value={form.dueDate} onChange={e=>set('dueDate',e.target.value)} /></label>
        <label>Scheduled start<input type="datetime-local" value={form.scheduledStart} onChange={e=>set('scheduledStart',e.target.value)} /></label>
        <label>Scheduled end<input type="datetime-local" value={form.scheduledEnd} onChange={e=>set('scheduledEnd',e.target.value)} /></label>
        <label>Recurrence<select value={form.frequency} onChange={e=>set('frequency',e.target.value)}>{['','daily','weekdays','weekly','selected-weekdays','monthly','custom'].map(v=><option key={v} value={v}>{v || 'Does not repeat'}</option>)}</select></label>
        {form.frequency && <label>Interval<input type="number" min="1" max="365" value={form.interval} onChange={e=>set('interval',e.target.value)} /></label>}
      </div>
      {['weekly','selected-weekdays'].includes(form.frequency) && <div className="swatches">{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((day,i)=><button type="button" key={day} className={'chip '+(form.weekdays.includes(i)?'selected':'')} onClick={()=>set('weekdays',form.weekdays.includes(i)?form.weekdays.filter(d=>d!==i):[...form.weekdays,i].sort())}>{day}</button>)}</div>}
      {error && <p role="alert" className="error-text">{error}</p>}
      <div className="dialog-actions"><button type="button" className="secondary" onClick={onClose}>Cancel</button><button className="primary" disabled={saving}>{saving?'Saving…':task?'Update task':'Create task'}</button></div>
    </form>
  </dialog>;
}
