import React, { useCallback, useEffect, useRef, useState } from 'react';
import AuthScreen from './AuthScreen.jsx';

function userIdOf(user) {
  return user?._id || user?.id;
}

export default function App() {
  const [status, setStatus] = useState('loading');
  const [user, setUser] = useState(null);
  const [session, setSession] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [sync, setSync] = useState(null);
  const [bootstrap, setBootstrap] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [title, setTitle] = useState('');
  const userRef = useRef(null);

  const refreshTasks = useCallback(async (account) => {
    if (!account) {
      setTasks([]);
      return [];
    }
    try {
      const list = await window.adhd.tasks.getAll(userIdOf(account));
      const next = Array.isArray(list) ? list : [];
      setTasks(next);
      return next;
    } catch (loadError) {
      setError(loadError.message);
      return [];
    }
  }, []);

  const refreshSync = useCallback(async () => {
    try {
      setSync(await window.adhd.sync.status());
    } catch {
      setSync(null);
    }
  }, []);

  const syncNow = useCallback(async (showError = false, account = userRef.current) => {
    try {
      let local = null;
      try {
        local = await window.adhd.profile.get();
      } catch {
        local = null;
      }

      if (local && !local.initialized) {
        try {
          const bootstrap = await window.adhd.auth.retryImport(false);
          if (bootstrap && bootstrap.status === 'imported') {
            setBootstrap(bootstrap);
            await refreshTasks(account);
          }
        } catch {
          // Fall through to the sync attempt so the user sees the real result.
        }
      }

      const result = await window.adhd.auth.sync();
      await refreshSync();

      if (result.state === 'revoked') {
        userRef.current = null;
        setUser(null);
        setSession(null);
        setTasks([]);
        setBootstrap(null);
        setSync(null);
        setStatus('login');
        setError('');
        setNotice('Your session was revoked or expired. Sign in again to continue; local data is preserved on this device.');
        return result;
      }

      if (result.state === 'offline' || result.state === 'error') {
        if (showError) setError(result.error || 'Sync is unavailable; local data is still available.');
        else setError('');
        return result;
      }

      setError('');
      if (result.pulled > 0 || result.deleted > 0) await refreshTasks(account);
      return result;
    } catch (syncError) {
      await refreshSync();
      if (showError) setError(syncError.message);
      return null;
    }
  }, [refreshTasks, refreshSync]);

  useEffect(() => {
    let cancelled = false;

    async function boot() {
      try {
        setStatus('loading');
        const restored = await window.adhd.auth.restore();

        if (cancelled) return;

        if (restored.authenticated) {
          userRef.current = restored.user;
          setUser(restored.user);
          setSession({ ...restored, offline: false, revoked: false });
          setBootstrap(restored.bootstrap || null);
          setError('');
          setNotice('');
          setStatus('overview');
          await refreshTasks(restored.user);
          await syncNow(false, restored.user);
        } else if (restored.offline && restored.user) {
          userRef.current = restored.user;
          setUser(restored.user);
          setSession({ ...restored, offline: true, revoked: false });
          setBootstrap(restored.localUser?.initialized
            ? { status: 'already-initialized' }
            : null);
          setError('');
          setStatus('overview');
          await refreshTasks(restored.user);
        } else {
          userRef.current = null;
          setUser(null);
          setSession(null);
          setTasks([]);
          setBootstrap(null);
          setSync(null);
          setError('');
          if (restored.revoked) {
            setNotice('Your session expired or was revoked. Sign in again to sync; your local data is preserved on this device.');
          } else if (restored.reason === 'no-session') {
            setNotice('');
          } else {
            setNotice('Could not reach the sign-in server. You can sign in when you are online.');
          }
          setStatus('login');
        }
      } catch (bootError) {
        if (cancelled) return;
        userRef.current = null;
        setUser(null);
        setSession(null);
        setTasks([]);
        setBootstrap(null);
        setSync(null);
        setError('');
        setNotice(bootError.message || 'Could not start the app.');
        setStatus('login');
      }
    }

    boot();
    return () => { cancelled = true; };
  }, [refreshTasks, refreshSync, syncNow]);

  const handleAuthenticated = useCallback(async (result) => {
    setError('');
    setNotice('');
    userRef.current = result.user;
    setUser(result.user);
    setSession({ ...result, offline: false, revoked: false });
    setBootstrap(result.bootstrap || null);
    setStatus('overview');
    await refreshTasks(result.user);
    await syncNow(false, result.user);
  }, [refreshTasks, syncNow]);

  const handleLogout = useCallback(async () => {
    try {
      await window.adhd.auth.logout();
    } catch (logoutError) {
      setError(logoutError.message);
      return;
    }
    userRef.current = null;
    setUser(null);
    setSession(null);
    setTasks([]);
    setBootstrap(null);
    setSync(null);
    setError('');
    setNotice('Signed out. Your local data is preserved on this device.');
    setStatus('login');
  }, []);

  const handleRetryImport = useCallback(async () => {
    setError('');
    try {
      const result = await window.adhd.auth.retryImport(false);
      setBootstrap(result);
      if (result.status === 'imported' || result.status === 'already-initialized') {
        await refreshTasks(user);
        await syncNow(false, user);
      } else {
        setError(result.error || 'Could not download cloud data');
      }
    } catch (retryError) {
      setError(retryError.message);
    }
  }, [refreshTasks, syncNow, user]);

  const handleSync = useCallback(async () => {
    setError('');
    await syncNow(true, user);
  }, [syncNow, user]);

  async function addTask() {
    const value = title.trim();
    if (!value || !user) return;
    try {
      const created = await window.adhd.tasks.create({
        userId: userIdOf(user),
        data: { title: value }
      });
      setTasks((current) => [created, ...current]);
      setTitle('');
      await handleSync();
    } catch (taskError) {
      setError(taskError.message);
    }
  }

  async function removeTask(task) {
    if (!user) return;
    try {
      await window.adhd.tasks.delete(task.id, userIdOf(user));
      setTasks((current) => current.filter((item) => item.id !== task.id));
      await handleSync();
    } catch (taskError) {
      setError(taskError.message);
    }
  }

  if (status === 'loading') {
    return (
      <div style={{ padding: 40, fontFamily: 'Segoe UI, system-ui, sans-serif' }}>
        <h1>ADHD Planner</h1>
        <p>Restoring session…</p>
      </div>
    );
  }

  if (status === 'login' || !user) {
    return <AuthScreen onAuthenticated={handleAuthenticated} notice={notice} />;
  }

  const offline = Boolean(session?.offline);
  const importPending = bootstrap
    && bootstrap.status !== 'imported'
    && bootstrap.status !== 'already-initialized';

  return (
    <div style={{ padding: 24, maxWidth: 900, fontFamily: 'Segoe UI, system-ui, sans-serif' }}>
      <h1>ADHD Planner</h1>
      <p>Signed in as {user.email || user.name}</p>

      {offline && (
        <div role="alert" style={{ background: '#fff3cd', border: '1px solid #ffe08a', padding: 10, margin: '12px 0' }}>
          You are offline. Local data is available; connect and sync to update the cloud.
        </div>
      )}

      {importPending && (
        <div role="alert" style={{ background: '#fff3cd', border: '1px solid #ffe08a', padding: 10, margin: '12px 0' }}>
          {bootstrap?.status === 'failed'
            ? `Initial cloud download incomplete: ${bootstrap.error}`
            : 'Waiting for the initial cloud download.'}
          <button onClick={handleRetryImport} style={{ marginLeft: 10 }}>Retry download</button>
        </div>
      )}

      {error && <div role="alert" style={{ color: '#b00020', margin: '12px 0' }}>{error}</div>}

      <nav style={{ display: 'flex', gap: 8, margin: '12px 0' }}>
        <button onClick={handleSync}>Sync now</button>
        <button onClick={handleLogout}>Log out</button>
      </nav>

      <h2>Overview</h2>
      <p>Tasks on this device: {tasks.length}</p>
      <p>
        Sync: {sync ? sync.state : 'unknown'}
        {sync?.pending ? ` (pending ${sync.pending})` : ''}
        {sync?.lastSync ? ` · last sync ${new Date(sync.lastSync).toLocaleString()}` : ''}
      </p>

      <h2>Tasks</h2>
      <input
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder="New task"
      />
      <button onClick={addTask}>Add</button>
      <ul>
        {tasks.map((task) => (
          <li key={task.id}>
            {task.title}
            {' '}
            <button onClick={() => removeTask(task)}>Delete</button>
          </li>
        ))}
      </ul>

      <details style={{ marginTop: 20 }}>
        <summary>Profile</summary>
        <p>{user.name} / {user.email}</p>
        <p>Time zone: {user.timeZone || 'UTC'}</p>
      </details>
    </div>
  );
}