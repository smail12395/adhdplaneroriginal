import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getLocalDateKey } from "@adhd-planner/core";
import { PageShell } from "../components/PageShell.jsx";
import { DatePicker, dateKeyToUtc } from "../components/DatePicker.jsx";
import { api } from "../lib/api.js";
import { useAuthStore } from "../store/authStore.js";
import { notify } from "../lib/toast.js";

function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export default function WeeklyPlanner() {
  const user = useAuthStore((state) => state.user);
  const timeZone = user?.timeZone || user?.timezone || "Africa/Casablanca";
  const [date, setDate] = useState(() =>
    getLocalDateKey(new Date(), timeZone)
  );
  const [tasks, setTasks] = useState([]);
  const [range, setRange] = useState(null);
  const [overdue, setOverdue] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [week, recovery] = await Promise.all([
        api.getPlannerWeek(date),
        api.getPlannerRecovery(date)
      ]);
      setTasks(week.data.tasks);
      setRange(week.data.range);
      setOverdue(recovery.data.tasks);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [date]);

  const days = useMemo(() => {
    if (!range) return [];
    const start = new Date(range.start);
    if (!Number.isFinite(start.getTime())) {
      console.error("[WeeklyPlanner] Invalid week range start", {
        rangeStart: range.start
      });
      return [];
    }
    return Array.from({ length: 7 }, (_, index) => {
      const day = addDays(start, index);
      const dayKey = getLocalDateKey(day, timeZone);
      return {
        date: day,
        key: dayKey,
        tasks: tasks.filter((task) => {
          if (!task.dueDate) return false;
          try {
            return getLocalDateKey(task.dueDate, timeZone) === dayKey;
          } catch {
            console.error("[WeeklyPlanner] Invalid task date", {
              taskId: task._id
            });
            return false;
          }
        })
      };
    });
  }, [range, tasks, timeZone]);

  async function moveTask(task, day) {
    try {
      await api.rescheduleTask(task._id, {
        dueDate: dateKeyToUtc(
          getLocalDateKey(day, timeZone),
          timeZone
        ).toISOString()
      });
      notify("Task moved.");
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  function navigateWeek(direction) {
    const [year, month, day] = date.split("-").map(Number);
    const next = new Date(Date.UTC(year, month - 1, day + direction * 7));
    setDate(
      `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}-${String(next.getUTCDate()).padStart(2, "0")}`
    );
  }

  return (
    <PageShell active="Weekly Planner" title="Weekly Planner">
      <section className="welcome-row planning-heading">
        <div>
          <div className="eyebrow">A GENTLE WEEKLY VIEW</div>
          <h1>Weekly Planner</h1>
          <p>See the week clearly and move tasks without guilt.</p>
        </div>
        <div className="week-controls">
          <button className="icon-button" onClick={() => navigateWeek(-1)} aria-label="Previous week"><ChevronLeft size={18} /></button>
          <DatePicker
            value={date}
            onChange={setDate}
            timeZone={timeZone}
            locale={user?.locale || "en-US"}
            allowClear={false}
          />
          <button className="icon-button" onClick={() => navigateWeek(1)} aria-label="Next week"><ChevronRight size={18} /></button>
        </div>
      </section>

      {error && <div className="notice error">{error}</div>}

      {loading ? (
        <div className="empty-state">Loading your week…</div>
      ) : (
        <>
          <section className="week-summary">
            <div><span>TASKS THIS WEEK</span><strong>{tasks.length}</strong></div>
            <div><span>COMPLETED</span><strong>{tasks.filter((task) => task.status === "completed").length}</strong></div>
            <div><span>OVERDUE</span><strong>{overdue.length}</strong></div>
          </section>

          <div className="week-grid">
            {days.map((day) => (
              <section className="panel week-day" key={day.key}>
                <div className="week-day-heading">
                  <strong>{day.date.toLocaleDateString(undefined, { weekday: "short" })}</strong>
                  <span>{day.date.toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>
                </div>
                <small className="week-workload">
                  {day.tasks.reduce((sum, task) => sum + (task.estimatedMinutes || 0), 0)} min planned
                </small>
                {day.tasks.length ? day.tasks.map((task) => (
                  <div className="week-task" key={task._id}>
                    <strong>{task.title}</strong>
                    <small>{task.status} · {task.estimatedMinutes ?? "Flexible"} min</small>
                    <select
                      className="input"
                      value={day.key}
                      onChange={(e) => moveTask(task, new Date(`${e.target.value}T12:00:00`))}
                    >
                      {days.map((option) => (
                        <option key={option.key} value={option.key}>
                          {option.date.toLocaleDateString(undefined, { weekday: "short" })}
                        </option>
                      ))}
                    </select>
                  </div>
                )) : <div className="empty-state">Nothing planned.</div>}
              </section>
            ))}
          </div>

          {overdue.length > 0 && (
            <section className="panel overdue-panel">
              <div className="panel-heading"><div><div className="eyebrow">NEEDS A GENTLE RESET</div><h2>Overdue tasks</h2></div></div>
              {overdue.map((task) => (
                <div className="planning-card compact" key={task._id}>
                  <div><strong>{task.title}</strong><small>{task.dueDate ? new Date(task.dueDate).toLocaleDateString() : "No deadline"}</small></div>
                  <button className="text-button" onClick={() => moveTask(task, new Date())}>Move to today</button>
                </div>
              ))}
            </section>
          )}
        </>
      )}
    </PageShell>
  );
}
