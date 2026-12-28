import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarDays, CheckCircle2, Clock3, Plus } from "lucide-react";
import { getLocalDateKey } from "@adhd-planner/core";
import { PageShell } from "../components/PageShell.jsx";
import { TaskForm } from "../components/TaskForm.jsx";
import { DatePicker, dateKeyToUtc } from "../components/DatePicker.jsx";
import { api } from "../lib/api.js";
import { useAuthStore } from "../store/authStore.js";
import { notify } from "../lib/toast.js";

export default function DailyPlanner() {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const timeZone = user?.timeZone || user?.timezone || "Africa/Casablanca";
  const [date, setDate] = useState(() =>
    getLocalDateKey(new Date(), timeZone)
  );
  const [tasks, setTasks] = useState([]);
  const [existingTasks, setExistingTasks] = useState([]);
  const [blocks, setBlocks] = useState([]);
  const [recovery, setRecovery] = useState([]);
  const [quickTitle, setQuickTitle] = useState("");
  const [showNewTask, setShowNewTask] = useState(false);
  const [showExisting, setShowExisting] = useState(false);
  const [existingSearch, setExistingSearch] = useState("");
  const [selectedExisting, setSelectedExisting] = useState([]);
  const [schedule, setSchedule] = useState({
    taskId: "",
    startAt: "",
    endAt: ""
  });
  const [view, setView] = useState("list");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [today, recoveryResult, allTasks] = await Promise.all([
        api.getPlannerToday(date),
        api.getPlannerRecovery(date),
        api.getTasks({ limit: 100 })
      ]);
      setTasks(today.data.tasks);
      setRecovery(recoveryResult.data.tasks);
      setExistingTasks(allTasks.data);
      const blockResult = await api.getTimeBlocks(
        today.data.range.start,
        today.data.range.end
      );
      setBlocks(blockResult.data);
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [date]);

  const scheduled = useMemo(
    () => tasks.filter((task) => task.scheduledStart && task.status !== "completed"),
    [tasks]
  );
  const unscheduled = useMemo(
    () => tasks.filter((task) => !task.scheduledStart && task.status !== "completed"),
    [tasks]
  );
  const completed = useMemo(
    () => tasks.filter((task) => task.status === "completed"),
    [tasks]
  );
  const topThree = useMemo(
    () => [...tasks]
      .filter((task) => task.status !== "completed")
      .sort((a, b) => {
        const priority = { high: 3, medium: 2, low: 1 };
        return priority[b.priority] - priority[a.priority];
      })
      .slice(0, 3),
    [tasks]
  );
  const progress = tasks.length
    ? Math.round((completed.length / tasks.length) * 100)
    : 0;
  const existingCandidates = useMemo(() => {
    const selectedDay = getLocalDateKey(new Date(`${date}T12:00:00`), timeZone);
    return existingTasks.filter((task) =>
      task.status !== "completed" &&
      task.status !== "archived" &&
      !task.scheduledStart &&
      (!task.dueDate || getLocalDateKey(new Date(task.dueDate), timeZone) !== selectedDay) &&
      task.title.toLowerCase().includes(existingSearch.toLowerCase())
    );
  }, [existingTasks, existingSearch, date, timeZone]);

  async function quickCapture(event) {
    event.preventDefault();
    if (!quickTitle.trim()) return;
    try {
      await api.createTask({
        title: quickTitle,
        dueDate: dateKeyToUtc(date, timeZone).toISOString()
      });
      setQuickTitle("");
      notify("Task added to this day.");
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function createNewTask(payload) {
    try {
      await api.createTask({
        ...payload,
        dueDate: payload.dueDate || dateKeyToUtc(date, timeZone).toISOString()
      });
      setShowNewTask(false);
      notify("Task created.");
      await load();
    } catch (err) {
      setError(err.message);
      throw err;
    }
  }

  async function addExistingTasks() {
    try {
      await Promise.all(
        selectedExisting.map((id) =>
          api.rescheduleTask(id, {
            dueDate: dateKeyToUtc(date, timeZone).toISOString()
          })
        )
      );
      setSelectedExisting([]);
      setShowExisting(false);
      notify("Existing tasks added.");
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function complete(task) {
    try {
      await api.updateTask(task._id, {
        status: task.status === "completed" ? "todo" : "completed"
      });
      notify(task.status === "completed" ? "Task reopened." : "Task completed.");
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function createBlock(event) {
    event.preventDefault();
    try {
      await api.createTimeBlock({
        taskId: schedule.taskId || null,
        startAt: new Date(schedule.startAt).toISOString(),
        endAt: new Date(schedule.endAt).toISOString(),
        flexible: true
      });
      setSchedule({ taskId: "", startAt: "", endAt: "" });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function reschedule(task, nextDate) {
    try {
      await api.rescheduleTask(task._id, {
        dueDate: dateKeyToUtc(nextDate, timeZone).toISOString()
      });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function skip(task) {
    try {
      await api.skipTask(task._id);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <PageShell active="Daily Planner" title="Daily Planner">
      <section className="welcome-row planning-heading">
        <div>
          <div className="eyebrow">ONE DAY AT A TIME</div>
          <h1>Daily Planner</h1>
          <p>Plan a realistic day without forcing every minute.</p>
        </div>
        <DatePicker
          label="PLANNER DATE"
          value={date}
          onChange={setDate}
          timeZone={timeZone}
          locale={user?.locale || "en-US"}
          allowClear={false}
        />
      </section>

      {error && <div className="notice error">{error}</div>}

      <form className="quick-capture" onSubmit={quickCapture}>
        <input value={quickTitle} onChange={(e) => setQuickTitle(e.target.value)} placeholder="Add a task for this day" />
        <button className="primary-button" type="submit"><Plus size={16} /> Add</button>
      </form>

      <div className="planning-actions">
        <button className="primary-button" onClick={() => setShowNewTask(true)}>
          <Plus size={16} /> Create New Task
        </button>
        <button className="secondary-button" onClick={() => setShowExisting(true)}>
          Add Existing Task
        </button>
      </div>

      <section className="top-three">
        <div>
          <div className="eyebrow">TOP 3 PRIORITIES</div>
          <h2>What matters most today</h2>
          <p>Choose three priorities that matter most today.</p>
        </div>
        <div className="top-three-list">
          {topThree.map((task, index) => (
            <div key={task._id}><span>0{index + 1}</span><strong>{task.title}</strong></div>
          ))}
          {!topThree.length && <div className="empty-state">No priorities yet.</div>}
        </div>
      </section>

      <div className="daily-progress">
        <span>Daily progress</span>
        <strong>{progress}%</strong>
        <div className="progress-track"><div style={{ width: `${progress}%` }} /></div>
      </div>

      <div className="planning-toolbar">
        <button className={view === "list" ? "choice selected" : "choice"} onClick={() => setView("list")}>Task list</button>
        <button className={view === "timeline" ? "choice selected" : "choice"} onClick={() => setView("timeline")}>Timeline</button>
      </div>

      {loading ? (
        <div className="empty-state">Loading your day…</div>
      ) : (
        <div className="planner-grid">
          <section className="panel">
            <div className="panel-heading"><div><div className="eyebrow">TODAY'S PLAN</div><h2>{view === "timeline" ? "Timeline" : "Task list"}</h2></div></div>
            {view === "timeline" ? (
              blocks.length ? blocks.map((block) => (
                <div className="time-block" key={block._id}>
                  <Clock3 size={16} />
                  <div>
                    <strong>{block.title || "Time block"}</strong>
                    <small>{new Date(block.startAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} – {new Date(block.endAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</small>
                  </div>
                </div>
              )) : <div className="empty-state">No time blocks yet.</div>
            ) : (
              <>
                {[...scheduled, ...unscheduled].map((task) => (
                  <div className="planning-card" key={task._id}>
                    <button className="check-button" onClick={() => complete(task)}>
                      {task.status === "completed" ? <CheckCircle2 size={18} /> : <CalendarDays size={18} />}
                    </button>
                    <div>
                      <strong>{task.title}</strong>
                      <small>{task.scheduledStart ? new Date(task.scheduledStart).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "Unscheduled"} · {task.estimatedMinutes ?? "Flexible"} min · {task.energyRequired || "medium"} energy</small>
                    </div>
                    <button className="text-button" onClick={() => navigate(`/focus?task=${task._id}`)}>Focus</button>
                  </div>
                ))}
                {completed.length > 0 && (
                  <div className="completed-section">
                    <div className="eyebrow">COMPLETED</div>
                    {completed.map((task) => (
                      <div className="planning-card compact" key={task._id}>
                        <button className="check-button" onClick={() => complete(task)}>
                          <CheckCircle2 size={18} />
                        </button>
                        <div><strong>{task.title}</strong><small>Completed</small></div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {showNewTask && (
              <div className="confirm-backdrop" role="presentation">
                <div className="confirm-dialog task-dialog">
                  <h2>Create a task for this day</h2>
                  <p>Optional details can be added later.</p>
                  <TaskForm onSubmit={createNewTask} onCancel={() => setShowNewTask(false)} submitLabel="Create task" />
                </div>
              </div>
            )}

            {showExisting && (
              <div className="confirm-backdrop" role="presentation">
                <div className="confirm-dialog existing-dialog">
                  <h2>Add an existing task</h2>
                  <p>Choose unscheduled tasks to add to this day without assigning a time.</p>
                  <input className="input" value={existingSearch} onChange={(e) => setExistingSearch(e.target.value)} placeholder="Search tasks" />
                  <div className="existing-task-list">
                    {existingCandidates.map((task) => (
                      <label key={task._id}>
                        <input
                          type="checkbox"
                          checked={selectedExisting.includes(task._id)}
                          onChange={(e) => setSelectedExisting((current) =>
                            e.target.checked
                              ? [...current, task._id]
                              : current.filter((id) => id !== task._id)
                          )}
                        />
                        <span><strong>{task.title}</strong><small>{task.estimatedMinutes ?? "Flexible"} min · {task.priority}</small></span>
                      </label>
                    ))}
                    {!existingCandidates.length && <div className="empty-state">No unscheduled tasks match.</div>}
                  </div>
                  <div className="form-actions">
                    <button className="secondary-button" onClick={() => setShowExisting(false)}>Cancel</button>
                    <button className="primary-button" disabled={!selectedExisting.length} onClick={addExistingTasks}>Add selected</button>
                  </div>
                </div>
              </div>
            )}
          </section>

          <aside className="planner-side">
            <section className="panel">
              <div className="panel-heading"><div><div className="eyebrow">ADD A TIME BLOCK</div><h2>Schedule</h2></div></div>
              <p className="panel-description">Choose when you want to work on this task.</p>
              <form className="task-form" onSubmit={createBlock}>
                <select className="input" value={schedule.taskId} onChange={(e) => setSchedule({ ...schedule, taskId: e.target.value })}>
                  <option value="">Choose a task</option>
                  {tasks.map((task) => <option key={task._id} value={task._id}>{task.title}</option>)}
                </select>
                <input className="input" type="datetime-local" value={schedule.startAt} onChange={(e) => setSchedule({ ...schedule, startAt: e.target.value })} />
                <input className="input" type="datetime-local" value={schedule.endAt} onChange={(e) => setSchedule({ ...schedule, endAt: e.target.value })} />
                <button className="primary-button" type="submit">Add block</button>
              </form>
            </section>

            <section className="panel">
              <div className="panel-heading"><div><div className="eyebrow">RECOVERY</div><h2>Unfinished tasks</h2></div></div>
              <p className="panel-description">Move unfinished tasks forward without losing progress.</p>
              {recovery.length ? recovery.map((task) => (
                <div className="planning-card compact" key={task._id}>
                  <div><strong>{task.title}</strong><small>{task.dueDate ? new Date(task.dueDate).toLocaleDateString() : "No deadline"}</small></div>
                  <div className="card-actions">
                    <button className="text-button" onClick={() => reschedule(task, date)}>Today</button>
                    <button className="icon-button" onClick={() => skip(task)}>Skip</button>
                  </div>
                </div>
              )) : <div className="empty-state">No unfinished tasks need recovery.</div>}
            </section>
          </aside>
        </div>
      )}
    </PageShell>
  );
}
