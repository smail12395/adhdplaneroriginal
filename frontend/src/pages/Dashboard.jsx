import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CalendarDays, Check, CheckCircle2, Circle, Clock3,
  Inbox, LayoutDashboard, ListTodo, Plus, Sparkles, Timer,
  UserRound, Wind, X
} from "lucide-react";
import { rankTasks } from "@adhd-planner/core";
import { api } from "../lib/api.js";
import { GettingStarted } from "../components/GettingStarted.jsx";

const navItems = [
  ["Overview", LayoutDashboard],
  ["Brain Dump", Inbox],
  ["Focus", Timer],
  ["Tasks", ListTodo],
  ["Calendar", CalendarDays],
  ["Daily Planner", CalendarDays],
  ["Weekly Planner", CalendarDays],
  ["Profile", UserRound]
];

export default function Dashboard() {
  const navigate = useNavigate();
  const [tasks, setTasks] = useState([]);
  const [connected, setConnected] = useState(false);
  const [activeNav, setActiveNav] = useState("Overview");
  const [energy, setEnergy] = useState("medium");
  const [minutes, setMinutes] = useState(30);
  const [newTask, setNewTask] = useState("");
  const [showComposer, setShowComposer] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let alive = true;
    api.getTasks()
      .then((result) => {
        if (!alive) return;
        setTasks(result.data);
        setConnected(true);
      })
      .catch(() => {
        if (alive) setConnected(false);
      });
    return () => { alive = false; };
  }, []);

  const suggestions = useMemo(
    () => rankTasks(tasks, { energyLevel: energy, availableMinutes: minutes }, 3),
    [tasks, energy, minutes]
  );

  const completed = tasks.filter((task) => task.status === "completed").length;
  const progress = tasks.length ? Math.round((completed / tasks.length) * 100) : 0;

  async function addTask(event) {
    event.preventDefault();
    const title = newTask.trim();
    if (!title) return;

    const optimistic = {
      _id: `local-${Date.now()}`,
      title,
      priority: "medium",
      status: "todo",
      estimatedMinutes: 25,
      energyRequired: "medium"
    };
    setTasks((current) => [optimistic, ...current]);
    setNewTask("");
    setShowComposer(false);

    try {
      const result = await api.createTask({
        title,
        priority: "medium",
        status: "todo",
        estimatedMinutes: 25,
        energyRequired: "medium"
      });
      setTasks((current) => current.map((task) =>
        task._id === optimistic._id ? result.data : task
      ));
      setConnected(true);
    } catch {
      setNotice("API unavailable. This item is currently only in this session.");
      setConnected(false);
    }
  }

  async function toggleTask(task) {
    const status = task.status === "completed" ? "todo" : "completed";
    setTasks((current) => current.map((item) =>
      item._id === task._id ? { ...item, status } : item
    ));
    if (String(task._id).startsWith("local-")) return;
    try {
      await api.updateTask(task._id, { status });
    } catch {
      setNotice("Could not sync this change. Please retry when the API is available.");
    }
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><Wind size={19} /></div>
          <div><strong>daylight</strong><span>YOUR GENTLE PLANNER</span></div>
        </div>

        <div className="workspace-label">WORKSPACE</div>
        <nav className="nav-list">
          {navItems.map(([label, Icon]) => (
            <button
              className={`nav-item ${activeNav === label ? "active" : ""}`}
              key={label}
              onClick={() => {
                const routes = {
                  "Brain Dump": "/brain-dump",
                  Focus: "/focus",
                  Tasks: "/tasks",
                  Calendar: "/calendar",
                  "Daily Planner": "/planner/daily",
                  "Weekly Planner": "/planner/weekly",
                  Profile: "/profile"
                };
                if (routes[label]) {
                  navigate(routes[label]);
                } else {
                  setActiveNav(label);
                }
              }}
            >
              <Icon size={17} strokeWidth={1.8} />
              <span>{label}</span>
              {label === "Tasks" && <small>{tasks.length}</small>}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-tip">
            <Sparkles size={17} />
            <strong>Small steps count.</strong>
            <p>You don't have to do everything today. Just start somewhere.</p>
          </div>
          <div
            className="profile"
            onClick={() => navigate("/profile")}
            role="button"
            tabIndex={0}
          >
            <div className="avatar">Y</div>
            <div><strong>Your space</strong><span>Personal planner</span></div>
            <span className="more">···</span>
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb">Workspace <span>/</span> {activeNav}</div>
          <div className="top-actions">
            <div className={`connection ${connected ? "online" : ""}`}>
              <span /> {connected ? "Synced" : "Not synced"}
            </div>
            <button className="icon-button" aria-label="Search tasks" onClick={() => navigate("/tasks")}><ListTodo size={18} /></button>
            <div className="avatar small-avatar">Y</div>
          </div>
        </header>

        <div className="page-wrap">
          <section className="welcome-row">
            <div>
              <div className="eyebrow">YOUR SPACE TO RESET & BEGIN</div>
              <h1>A little progress<br /><em>is still progress.</em></h1>
              <p className="welcome-sub">Take a breath. Let's make today feel a little lighter.</p>
            </div>
            <div className="date-card">
              <span>TODAY</span>
              <strong>{new Intl.DateTimeFormat("en", { weekday: "long" }).format(new Date())}</strong>
              <small>{new Intl.DateTimeFormat("en", { month: "long", day: "numeric", year: "numeric" }).format(new Date())}</small>
            </div>
          </section>

          <GettingStarted />

          {notice && <div className="notice" role="status">{notice}<button onClick={() => setNotice("")}><X size={14}/></button></div>}

          <section className="stat-grid">
            <div className="stat-card accent-card">
              <div className="stat-icon"><CheckCircle2 size={18}/></div>
              <span>LIST PROGRESS</span>
              <div className="stat-value">{progress}<small>%</small></div>
              <div className="progress-track"><div style={{ width: `${progress}%` }} /></div>
              <p>{completed} of {tasks.length} tasks completed</p>
            </div>
            <div className="stat-card">
              <div className="stat-icon lilac"><ListTodo size={18}/></div>
              <span>ON YOUR LIST</span>
              <div className="stat-value">{tasks.filter(t => t.status !== "completed").length}</div>
              <p>One thing at a time</p>
            </div>
            <div className="stat-card">
              <div className="stat-icon peach"><Clock3 size={18}/></div>
              <span>FOCUS TIME</span>
              <button className="focus-launch" onClick={() => navigate("/focus")}>Start <small>focus →</small></button>
              <p>A gentle place to begin</p>
            </div>
          </section>

          <section className="content-grid">
            <div className="panel task-panel">
              <div className="panel-heading">
                <div><div className="eyebrow">MAKE SPACE FOR WHAT MATTERS</div><h2>Your tasks</h2></div>
                <button className="text-button" onClick={() => setShowComposer(true)}><Plus size={16}/> Add task</button>
              </div>

              {showComposer && (
                <form className="task-composer" onSubmit={addTask}>
                  <input autoFocus value={newTask} onChange={(e) => setNewTask(e.target.value)} placeholder="What's one thing on your mind?" />
                  <button className="primary-button" type="submit">Add</button>
                  <button className="icon-button" type="button" onClick={() => setShowComposer(false)}><X size={17}/></button>
                </form>
              )}

              <div className="task-list">
                {tasks.map((task) => (
                  <div className={`task-row ${task.status === "completed" ? "is-complete" : ""}`} key={task._id}>
                    <button className="check-button" onClick={() => toggleTask(task)} aria-label="Toggle task">
                      {task.status === "completed" ? <CheckCircle2 size={19}/> : <Circle size={19}/>}
                    </button>
                    <div className="task-copy">
                      <strong>{task.title}</strong>
                      <span>{task.estimatedMinutes ?? 25} min · {task.energyRequired ?? "medium"} energy</span>
                    </div>
                    <span className={`priority ${task.priority}`}>{task.priority}</span>
                  </div>
                ))}
                {tasks.length === 0 && <div className="empty-state">Your list is clear. Add a small task when you're ready.</div>}
              </div>
              <button className="view-all" onClick={() => navigate("/tasks")}>View all tasks <span>→</span></button>
            </div>

            <div className="panel rescue-panel">
              <div className="rescue-title"><div className="rescue-icon"><Sparkles size={18}/></div><div><div className="eyebrow">A GENTLE NUDGE</div><h2>Find your next step</h2></div></div>
              <p className="panel-description">Let's find something that fits the energy you have right now.</p>

              <label className="field-label">MY ENERGY RIGHT NOW</label>
              <div className="choice-row">
                {["low", "medium", "high"].map(value => (
                  <button key={value} className={energy === value ? "choice selected" : "choice"} onClick={() => setEnergy(value)}>{value}</button>
                ))}
              </div>

              <div className="minutes-heading"><label className="field-label">TIME I HAVE</label><strong>{minutes} min</strong></div>
              <input className="range" type="range" min="5" max="120" step="5" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}/>

              <div className="suggestion-list">
                {suggestions.length ? suggestions.map((task, index) => (
                  <div className="suggestion" key={task._id}>
                    <span className="suggestion-number">0{index + 1}</span>
                    <div><strong>{task.title}</strong><small>{task.estimatedMinutes ?? "Flexible"} min · {task.energyRequired ?? "medium"} energy</small></div>
                    <button className="text-button" onClick={() => navigate(`/focus?task=${task._id}`)}>Focus</button>
                  </div>
                )) : <div className="empty-state">No open tasks. Enjoy the breathing room.</div>}
              </div>
              <div className="rescue-foot"><Wind size={15}/> You can change your plan at any time.</div>
            </div>
          </section>

          <section className="bottom-note">
            <div className="note-icon"><Wind size={19}/></div>
            <div><strong>It's okay to begin again.</strong><p>Your planner is here to support you, not give you another thing to keep up with.</p></div>
            <span>ONE DAY AT A TIME</span>
          </section>
        </div>
      </main>
    </div>
  );
}
