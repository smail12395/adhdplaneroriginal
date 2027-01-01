import React, { useCallback, useEffect, useRef, useState } from 'react';
import AuthScreen from './AuthScreen';
import { Icon } from './Icons';
import { Overview, Tasks, Profile } from './Workspace';
import { TaskDialog } from './TaskDialog';
import { Planner } from './Planner';
import { BrainDump, Focus } from './Extras';

const uid = user => user?._id || user?.id;
export default function App() {
  const [status,setStatus]=useState('loading'), [user,setUser]=useState(null), [profile,setProfile]=useState(null);
  const [tasks,setTasks]=useState([]), [page,setPage]=useState('Overview'), [sync,setSync]=useState(null);
  const [offline,setOffline]=useState(false), [error,setError]=useState(''), [notice,setNotice]=useState('');
  const [dialog,setDialog]=useState(null), [busy,setBusy]=useState(false), [inbox,setInbox]=useState([]), [focus,setFocus]=useState([]);
  const account=useRef(null);
  const reload=useCallback(async u=>{
    if (!u || uid(account.current)!==uid(u)) return;
    const [list,p]=await Promise.all([window.adhd.tasks.getAll(uid(u)),window.adhd.profile.get()]);
    if (uid(account.current)!==uid(u)) return;
    setTasks(list || []);setProfile(p || u);
    const [i,f]=await Promise.all([window.adhd.entities.list('inbox'),window.adhd.entities.list('focus')]);
    setInbox(i);setFocus(f);
  },[]);
  const syncNow=useCallback(async (show=false)=>{
    const u=account.current;
    if (!u) return;
    setBusy(true);
    try {
      const local=await window.adhd.profile.get();
      if(local && !local.initialized) {
        try { await window.adhd.auth.retryImport(false); }
        catch(e) { if(show) setError('Initial download incomplete: '+e.message); }
      }
      const result=await window.adhd.auth.sync();
      if(uid(account.current)!==uid(u)) return;
      setSync(result);setOffline(result.state==='offline');
      if(result.state==='revoked') {
        account.current=null;setUser(null);setProfile(null);setTasks([]);setStatus('login');
        setNotice('Your session expired. Sign in again to sync your local changes.');return;
      }
      if(show && result.error) setError(result.error);
      await reload(u);
    } catch(e) {if(show)setError(e.message);} finally {setBusy(false);}
  },[reload]);
  const enter=useCallback(async result=>{
    account.current=result.user;setUser(result.user);setOffline(Boolean(result.offline));setStatus('workspace');
    setPage('Overview');setError('');setNotice('');
    await reload(result.user);
    if(!result.offline) await syncNow();
  },[reload,syncNow]);
  useEffect(()=>{
    let live=true;
    window.adhd.auth.restore().then(async result=>{
      if(!live)return;
      if((result.authenticated || result.offline) && result.user) await enter(result);
      else {setStatus('login');setNotice(result.revoked?'Sign in again to sync your local data.':'');}
    }).catch(e=>{if(live){setNotice(e.message);setStatus('login');}});
    return ()=>{live=false;};
  },[enter]);
  useEffect(()=>{
    const online=()=>{if(account.current)syncNow();};
    const offlineEvent=()=>setOffline(true);
    window.addEventListener('online',online);window.addEventListener('offline',offlineEvent);
    const timer=setInterval(()=>{if(account.current && navigator.onLine) syncNow();},60000);
    return ()=>{clearInterval(timer);window.removeEventListener('online',online);window.removeEventListener('offline',offlineEvent);};
  },[syncNow]);
  useEffect(()=>{
    if(!user) return;
    let live=true;
    async function detect() {
      try {
        const zone=Intl.DateTimeFormat().resolvedOptions().timeZone;
        const current=await window.adhd.profile.get();
        if(!live || current?.timeZoneMode!=='automatic' || !zone || zone===current.timeZone) return;
        const updated=await window.adhd.profile.detectTimeZone(zone);
        if(live && updated) {setProfile(updated);if(navigator.onLine) void syncNow();}
      } catch {}
    }
    void detect();
    const timer=setInterval(detect,60000);
    window.addEventListener('focus',detect);
    return ()=>{live=false;clearInterval(timer);window.removeEventListener('focus',detect);};
  },[user,syncNow]);
  useEffect(()=>{
    const p=profile?.preferences || {};
    const root=document.documentElement;
    root.style.setProperty('--accent',/^#[0-9a-f]{6}$/i.test(p.accentColor||'')?p.accentColor:'#71886d');
    const media=matchMedia('(prefers-color-scheme: dark)');
    const apply=()=>{root.dataset.theme=(!p.theme||p.theme==='system')?(media.matches?'dark':'light'):p.theme;root.dataset.calm=String(Boolean(p.calmMode));};
    apply();media.addEventListener('change',apply);return ()=>media.removeEventListener('change',apply);
  },[profile]);
  async function changed() {
    await reload(account.current);
    try {setSync(await window.adhd.sync.status());} catch {}
    if(!offline && navigator.onLine) void syncNow();
  }
  async function saveTask(data) {
    if(dialog?.task) await window.adhd.tasks.update(dialog.task.id,{userId:uid(user),data});
    else await window.adhd.tasks.create({userId:uid(user),data});
    setDialog(null);await changed();
  }
  async function updateTask(task,data) {
    try {await window.adhd.tasks.update(task.id,{userId:uid(user),data});await changed();}
    catch(e){setError(e.message);}
  }
  async function toggle(task) {
    try {await window.adhd.tasks.markCompleted(task.id,uid(user),task.status!=='completed');await changed();}
    catch(e){setError(e.message);}
  }
  async function remove(task) {
    if(!window.confirm('Delete this task?'))return;
    try{await window.adhd.tasks.delete(task.id,uid(user));await changed();}catch(e){setError(e.message);}
  }
  async function saveProfile(data) {
    const p=await window.adhd.profile.update(data);setProfile(p);
    if(!offline && navigator.onLine) void syncNow();
  }
  async function saveSuggestionPreferences(preferences) {
    if (!profile) return;
    const next = { ...(profile.preferences || {}), ...preferences };
    await saveProfile({ ...profile, preferences: next });
  }
  async function logout() {
    try{await window.adhd.auth.logout();account.current=null;setUser(null);setProfile(null);setTasks([]);setSync(null);
      setDialog(null);setStatus('login');setNotice('Signed out. Local data is preserved on this device.');setError('');}
    catch(e){setError(e.message);}
  }
  if(status==='loading') return <div className="loading">Restoring your workspace…</div>;
  if(status==='login' || !user) return <AuthScreen onAuthenticated={enter} notice={notice}/>;
  const add=slot=>setDialog({task:null,slot:typeof slot==='string'?slot:null}), edit=task=>setDialog({task});
  return <div className="workspace">
    <aside className="sidebar"><div className="brand"><span className="brand-icon"><Icon name="wind" size={25}/></span><div><strong>daylight</strong><small>YOUR GENTLE PLANNER</small></div></div>
      <div className="nav-label">WORKSPACE</div><nav aria-label="Workspace">{[['Overview','overview'],['Tasks','tasks'],['Calendar','overview'],['Daily Planner','clock'],['Weekly Planner','tasks'],['Brain Dump','spark'],['Focus','clock'],['Profile','user']].map(([label,icon])=>
        <button key={label} className={page===label?'active':''} aria-current={page===label?'page':undefined} onClick={()=>{setPage(label);setError('');}}><Icon name={icon}/>{label}</button>)}</nav>
      <div className="side-account"><span className="avatar">{(profile?.name||user.email||'?')[0].toUpperCase()}</span><div><strong>{profile?.name||user.name}</strong><small>{user.email}</small></div></div>
    </aside>
    <main className="main"><header className="topbar"><div><span>Workspace / </span><b>{page}</b></div><div className="top-actions">
      <span className={'connection '+(offline?'off':'')}><i/>{offline?'Offline':sync?.pending?'Pending sync':'Connected'}</span>
      <button className="icon-btn" title="Sync now" aria-label="Sync now" disabled={busy} onClick={()=>{setError('');syncNow(true);}}><Icon name="sync" size={19}/></button>
    </div></header>
    <div className="page-wrap">
      {profile && !profile.initialized && <div className="banner">Your initial cloud download is incomplete. <button className="soft" onClick={()=>syncNow(true)}>Retry download</button></div>}
      {offline && <div className="banner">You’re offline. Changes are saved on this device and will sync when you reconnect.</div>}
      {error && <div className="banner error-text" role="alert">{error}<button className="icon-btn" onClick={()=>setError('')} aria-label="Dismiss"><Icon name="close" size={16}/></button></div>}
      {page==='Overview' && <Overview {...{tasks,profile,add,toggle,edit}} go={setPage} onSavePreferences={saveSuggestionPreferences}/>}
      {page==='Tasks' && <Tasks {...{tasks,profile,add,toggle,edit,remove}} stage={(t,status)=>updateTask(t,{status})}/>}
      {['Calendar','Daily Planner','Weekly Planner'].includes(page) && profile && <Planner kind={page} profile={profile} tasks={tasks}
        onCreate={add} onEdit={edit} onToggle={toggle} onDelete={remove} onUpdate={updateTask}/>}
      {page==='Brain Dump' && <BrainDump items={inbox} profile={profile} changed={changed} onError={setError}/>}
      {page==='Focus' && <Focus tasks={tasks} sessions={focus} user={user} changed={changed} onError={setError} onToggle={toggle}/>}
      {page==='Profile' && profile && <Profile profile={profile} save={saveProfile} logout={logout}/>}
    </div></main>
    {dialog && <TaskDialog task={dialog.task} slot={dialog.slot} profile={profile} onSave={saveTask} onClose={()=>setDialog(null)}/>}
  </div>;
}
