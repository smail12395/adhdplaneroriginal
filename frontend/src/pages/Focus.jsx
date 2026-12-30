import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Battery, Clock3, Pause, Play, RotateCcw, Sparkles } from "lucide-react";
import { PageShell } from "../components/PageShell.jsx";
import { taskPaintStyle } from "../lib/taskPaint.js";
import { api } from "../lib/api.js";
import { useAuthStore } from "../store/authStore.js";

const STORAGE = "daylight-focus-v1";
const initial = { minutes: 25, taskId: "", taskTitle: "", taskCompleted: false, startedAt: null, runningSince: null, elapsedMs: 0, endedAt: null, outcome: null };
function restore(storageKey) {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    return saved && Number.isFinite(saved.minutes) ? { ...initial, ...saved } : initial;
  } catch { return initial; }
}
function elapsed(session, now) {
  return Math.min(session.minutes * 60000, session.elapsedMs + (session.runningSince ? Math.max(0, now - session.runningSince) : 0));
}

export default function Focus() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const user = useAuthStore(s => s.user);
  const storageKey = `${STORAGE}-${user?._id || user?.id || "current"}`;
  const [session, setSession] = useState(() => restore(storageKey));
  const [now, setNow] = useState(Date.now);
  const [energy, setEnergy] = useState("medium");
  const [available, setAvailable] = useState(30);
  const [suggestions, setSuggestions] = useState([]);
  const [history, setHistory] = useState([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(session)); } catch { /* Storage may be unavailable. */ }
  }, [session, storageKey]);
  useEffect(() => {
    const id = params.get("task");
    let active = true;
    if (id) api.getTask(id).then(r => {
      if (active) setSession(s => s.startedAt ? s : { ...s, taskId: r.data._id, taskTitle: r.data.title,
        minutes: r.data.estimatedMinutes || 25, elapsedMs: 0 });
    }).catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [params]);
  useEffect(() => {
    if (!session.runningSince) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [session.runningSince]);
  useEffect(() => {
    if (session.runningSince && elapsed(session, now) >= session.minutes * 60000) {
      setSession(s => ({ ...s, elapsedMs: s.minutes * 60000, runningSince: null,
        endedAt: s.runningSince + Math.max(0, s.minutes * 60000 - s.elapsedMs), outcome: "completed" }));
    }
  }, [now, session]);
  useEffect(() => {
    let active = true;
    api.getTaskSuggestions({ energyLevel: energy, availableMinutes: available })
      .then(r => { if (active) setSuggestions(r.data); })
      .catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [energy, available]);
  function loadHistory() {
    api.getFocusSessions(10).then(r => setHistory(r.data)).catch(e => setError(e.message));
  }
  useEffect(loadHistory, []);

  const used = elapsed(session, now);
  const remaining = Math.max(0, Math.ceil((session.minutes * 60000 - used) / 1000));
  const time = `${String(Math.floor(remaining / 60)).padStart(2, "0")}:${String(remaining % 60).padStart(2, "0")}`;
  const started = Boolean(session.startedAt);
  function start() {
    const timestamp = Date.now();
    setNow(timestamp);
    setNotice("");
    setSession(s => ({ ...s, startedAt: s.startedAt || timestamp, runningSince: timestamp }));
  }
  function pause() {
    const timestamp = Date.now();
    setNow(timestamp);
    setSession(s => ({ ...s, elapsedMs: elapsed(s, timestamp), runningSince: null }));
  }
  function stop() {
    const timestamp = Date.now();
    setSession(s => ({ ...s, elapsedMs: elapsed(s, timestamp), runningSince: null, endedAt: timestamp, outcome: "stopped" }));
  }
  async function save() {
    setSaving(true);
    setError("");
    try {
      await api.createFocusSession({
        taskId: session.taskId || null,
        startedAt: new Date(session.startedAt).toISOString(),
        endedAt: new Date(session.endedAt).toISOString(),
        durationSeconds: Math.max(1, Math.min(86400, Math.round(session.elapsedMs / 1000))),
        outcome: session.outcome
      });
      setSession(s => ({ ...initial, minutes: s.minutes, taskId: s.taskCompleted ? "" : s.taskId, taskTitle: s.taskCompleted ? "" : s.taskTitle }));
      setNotice("Focus session saved. Every minute counts.");
      loadHistory();
    } catch (e) { setError(e.message); }
    finally { setSaving(false); }
  }
  async function completeTask() {
    if (!session.taskId) return;
    setCompleting(true);
    setError("");
    try {
      await api.updateTask(session.taskId, { status: "completed" });
      setSession(s => s.startedAt ? { ...s, taskCompleted: true } : { ...s, taskId: "", taskTitle: "", taskCompleted: false });
      setNotice("Task completed. Nice work.");
      const result = await api.getTaskSuggestions({ energyLevel: energy, availableMinutes: available });
      setSuggestions(result.data);
    } catch (e) { setError(e.message); }
    finally { setCompleting(false); }
  }
  return <PageShell active="Focus" title="Focus">
    <section className="welcome-row planning-heading">
      <div><div className="eyebrow">ONE THING AT A TIME</div><h1>Focus space</h1>
        <p>Choose a task that fits your energy and give it a little room.</p></div>
    </section>
    {error && <div className="notice error" role="alert">{error}<button onClick={() => setError("")}>Dismiss</button></div>}
    {notice && <div className="notice" role="status">{notice}</div>}
    <div className="focus-grid">
      <section className="panel focus-timer">
        <div className="eyebrow"><Clock3 size={15} /> FOCUS TIMER</div>
        <h2>{session.taskTitle || "Open focus session"}</h2>
        <div className="timer-ring" style={{ "--progress": `${used / (session.minutes * 60000) * 100}%` }}>
          <div><strong>{time}</strong><span>{session.outcome ? "Session ended" : session.runningSince ? "Focusing" : started ? "Paused" : "Ready when you are"}</span></div>
        </div>
        {!started && <div className="choice-row" aria-label="Session duration">
          {[5, 15, 25, 45].map(n => <button key={n} className={session.minutes === n ? "choice selected" : "choice"} onClick={() => setSession(s => ({ ...s, minutes: n }))}>{n} min</button>)}
        </div>}
        <div className="focus-actions">
          {session.outcome ? <>
            <button className="primary-button" disabled={saving} onClick={save}>{saving ? "Saving…" : "Save session"}</button>
            <button className="secondary-button" disabled={saving} onClick={() => setSession(initial)}>Discard</button>
          </> : <>
            <button className="primary-button" onClick={session.runningSince ? pause : start}>
              {session.runningSince ? <><Pause size={16} /> Pause</> : <><Play size={16} /> {started ? "Resume" : "Start focus"}</>}
            </button>
            {started && <button className="secondary-button" onClick={stop}><RotateCcw size={15} /> End session</button>}
          </>}
        </div>
        {session.taskId && !session.taskCompleted && !session.outcome && <button className="text-button focus-complete" disabled={completing} onClick={completeTask}>
          {completing ? "Completing…" : "Mark task complete"}
        </button>}
      </section>
      <section className="panel">
        <div className="eyebrow"><Battery size={15} /> ENERGY CHECK-IN</div>
        <h2>What fits right now?</h2>
        <p className="panel-description">Suggestions balance your available time, priority and energy.</p>
        <div className="choice-row">
          {["low", "medium", "high"].map(level => <button key={level} className={energy === level ? "choice selected" : "choice"} onClick={() => setEnergy(level)}>{level}</button>)}
        </div>
        <label className="field-label" htmlFor="focus-available">AVAILABLE TIME</label>
        <select id="focus-available" className="input focus-select" value={available} onChange={e => setAvailable(Number(e.target.value))}>
          {[5, 15, 30, 45, 60, 90].map(n => <option key={n} value={n}>{n} minutes</option>)}
        </select>
        <div className="focus-suggestions">
          {suggestions.map(task => <div className="focus-suggestion task-painted" style={taskPaintStyle(task)} key={task._id}>
            <div><strong>{task.title}</strong><small>{task.energyRequired || "medium"} energy · {task.estimatedMinutes || "Flexible"} min</small></div>
            <button className="text-button" disabled={started} onClick={() => setSession(s => ({
              ...s, taskId: task._id, taskTitle: task.title, minutes: task.estimatedMinutes || 25, elapsedMs: 0
            }))}>Select</button>
          </div>)}
          {!suggestions.length && <div className="empty-state">Add a task to get suggestions here.</div>}
        </div>
        {!started && session.taskId && <button className="text-button" onClick={() => setSession(s => ({ ...s, taskId: "", taskTitle: "" }))}>Clear selection</button>}
        <button className="text-button" onClick={() => navigate("/tasks")}>Browse tasks</button>
      </section>
    </div>
    <section className="panel focus-history"><div className="eyebrow"><Sparkles size={15} /> YOUR PROGRESS</div><h2>Recent sessions</h2>
      {history.length ? history.map(item => <div className="focus-suggestion" key={item._id}>
        <span>{new Date(item.endedAt).toLocaleDateString()} · {item.outcome}</span>
        <strong>{Math.max(1, Math.round(item.durationSeconds / 60))} min</strong>
      </div>) : <p className="panel-description">Saved sessions will appear here.</p>}
    </section>
  </PageShell>;
}
