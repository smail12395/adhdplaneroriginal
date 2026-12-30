import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, CheckCircle2, Plus, CalendarDays } from "lucide-react";
import { getLocalDateKey } from "@adhd-planner/core";
import { PageShell } from "../components/PageShell.jsx";
import { Timeline } from "../components/calendar/Timeline.jsx";
import { TaskEditorModal } from "../components/calendar/TaskEditorModal.jsx";
import { ExistingTaskSelector } from "../components/calendar/ExistingTaskSelector.jsx";
import { useCalendar } from "../hooks/useCalendar.js";
import { useTodayScroll } from "../hooks/useTodayScroll.js";
import { useAuthStore } from "../store/authStore.js";
import { todayKey } from "../lib/calendarUtils.js";
import { taskPaintStyle } from "../lib/taskPaint.js";

export default function DailyPlanner() {
  const user = useAuthStore((state) => state.user);
  const timeZone = user?.timeZone || user?.timezone || "Africa/Casablanca";
  const [date] = useState(() => getLocalDateKey(new Date(), timeZone));

  const calendar = useCalendar({ user, view: "day", initialDate: date });

  const {
    tasks,
    loading,
    error,
    selectedDate,
    setSelectedDate,
    goToday,
    navigate,
    tasksOn,
    openCreateEditor,
    openSelectorModal,
    closeEditor,
    closeSelector,
    addExistingTasks
  } = calendar;

  const dayTasks = useMemo(() => tasksOn(selectedDate), [tasks, selectedDate, calendar.timeZone]);

  const scrollToToday = useTodayScroll({ dateKeys: [selectedDate], timeZone });

  function handleTodayClick() {
    const t = todayKey(timeZone);
    if (selectedDate !== t) {
      goToday();
      return;
    }
    scrollToToday();
  }

  const unscheduled = dayTasks.filter((t) => !t.scheduledStart && t.status !== "completed");
  const completed = dayTasks.filter((t) => t.status === "completed");
  const progress = dayTasks.length ? Math.round((completed.length / dayTasks.length) * 100) : 0;

  const topThree = useMemo(() => {
    return [...dayTasks]
      .filter((t) => t.status !== "completed")
      .sort((a, b) => {
        const p = { high: 3, medium: 2, low: 1 };
        return p[b.priority] - p[a.priority];
      })
      .slice(0, 3);
  }, [dayTasks]);

  useEffect(() => {
    if (date !== selectedDate) setSelectedDate(date);
  }, [date, selectedDate, setSelectedDate]);

  function prevDay() {
    navigate(-1, "day");
  }
  function nextDay() {
    navigate(1, "day");
  }

  return (
    <PageShell active="Daily Planner" title="Daily Planner">
      <section className="welcome-row planning-heading">
        <div>
          <div className="eyebrow">ONE DAY AT A TIME</div>
          <h1>Daily Planner</h1>
          <p>Plan a realistic day without forcing every minute.</p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button className="icon-button" onClick={prevDay} aria-label="Previous day"><ChevronLeft size={16} /></button>
          <button className="primary-button" style={{ fontSize: 11, padding: "6px 10px" }} onClick={goToday}>Today</button>
          <button className="icon-button" onClick={nextDay} aria-label="Next day"><ChevronRight size={16} /></button>
        </div>
      </section>

      {error && <div className="notice error">{error}</div>}

      <div className="planning-actions" style={{ marginBottom: 10, display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button className="primary-button" onClick={() => openCreateEditor({ dateKey: selectedDate })}>
          <Plus size={14} style={{ marginRight: 5 }} /> New task
        </button>
        <button className="secondary-button" onClick={() => openSelectorModal({ dateKey: selectedDate })}>
          Add existing
        </button>
      </div>

      <div className="top-three">
        <div>
          <div className="eyebrow">TOP 3 PRIORITIES</div>
          <h2>What matters most today</h2>
          <p>Choose three priorities that matter most today.</p>
        </div>
        <div className="top-three-list">
          {topThree.map((task, index) => (
            <div key={task._id} className="task-painted" style={taskPaintStyle(task)}><span>0{index + 1}</span><strong>{task.title}</strong></div>
          ))}
          {!topThree.length && <div className="empty-state">No priorities yet.</div>}
        </div>
      </div>

      <div className="daily-progress">
        <span>Daily progress</span>
        <strong>{progress}%</strong>
        <div className="progress-track"><div style={{ width: `${progress}%` }} /></div>
      </div>

      {loading ? (
        <div className="empty-state">Loading your day…</div>
      ) : (
        <section className="panel" style={{ padding: 0 }}>
          <div className="panel-heading" style={{ padding: "18px 22px 10px" }}>
            <div>
              <div className="eyebrow">TODAY'S SCHEDULE</div>
              <h2 style={{ margin: 0 }}>{dayTasks.length === 0 ? "No tasks scheduled" : `${dayTasks.length} task${dayTasks.length !== 1 ? "s" : ""} today`}</h2>
            </div>
          </div>
          <div style={{ padding: "0 22px 22px" }}>
            <Timeline
              dateKeys={[selectedDate]}
              tasks={tasks}
              timeZone={timeZone}
              timeFormat={calendar.timeFormat}
              locale={user?.locale || "en-US"}
              onSlotClick={openCreateEditor}
              onDragStart={calendar.onDragStart}
              onDragMove={calendar.onDragMove}
              dragging={calendar.dragging}
              dragTarget={calendar.dragTarget}
              dragPoint={calendar.dragPoint}
              onEdit={calendar.openEditEditor}
              onToggle={calendar.toggleTask}
              onDelete={calendar.deleteTask}
              onResizeEnd={calendar.resizeTask}
              selectedDate={selectedDate}
              showTodayButton
              onTodayClick={handleTodayClick}
            />
          </div>
          {dayTasks.length === 0 && (
            <div className="empty-state" style={{ padding: 30, textAlign: "center", color: "#92958a" }}>No tasks scheduled for this day yet.</div>
          )}
        </section>
      )}

      {unscheduled.length > 0 && (
        <section className="panel" style={{ marginTop: 16, padding: 18 }}>
          <div className="panel-heading">
            <div>
              <div className="eyebrow">UNSCHEDULED</div>
              <h2 style={{ margin: 0, fontSize: 18 }}>Add to your day</h2>
            </div>
          </div>
          <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
            {unscheduled.map((task) => (
              <div key={task._id} className="task-painted" style={{ ...taskPaintStyle(task), display: "flex", alignItems: "center", gap: 10, padding: 10, borderStyle: "solid", borderWidth: "1px 1px 1px 3px", borderRadius: 10 }}>
                <button className="check-button" onClick={() => calendar.toggleTask(task._id)}>
                  {task.status === "completed" ? <CheckCircle2 size={18} /> : <CalendarDays size={18} />}
                </button>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <strong style={{ display: "block", fontSize: 12 }}>{task.title}</strong>
                  <small style={{ color: "#9a9d90", fontSize: 9 }}>{task.category || "No category"} · {task.estimatedMinutes != null ? `${task.estimatedMinutes} min` : "Flexible"}</small>
                </div>
                <button type="button" className="text-button" style={{ fontSize: 10, padding: "6px 10px" }} onClick={() => openCreateEditor({ dateKey: selectedDate, minutes: 9 * 60 })}>
                  Schedule
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {completed.length > 0 && (
        <section className="completed-section" style={{ marginTop: 16 }}>
          <div className="eyebrow">COMPLETED</div>
          {completed.map((task) => (
            <div className="planning-card compact task-painted" style={taskPaintStyle(task)} key={task._id}>
              <button className="check-button" onClick={() => calendar.toggleTask(task._id)}><CheckCircle2 size={18} /></button>
              <div><strong>{task.title}</strong><small>Completed</small></div>
            </div>
          ))}
        </section>
      )}

      <TaskEditorModal
        open={Boolean(calendar.openEditor)}
        mode={calendar.openEditor?.mode}
        task={calendar.openEditor?.mode === "edit" ? calendar.openEditor.task : undefined}
        dateKey={calendar.openEditor?.dateKey}
        minutes={calendar.openEditor?.minutes}
        timeZone={timeZone}
        onSave={async (payload) => {
          if (calendar.openEditor.mode === "edit") {
            await calendar.updateTask(calendar.openEditor.task._id, payload);
          } else {
            await calendar.createTask(payload);
          }
          closeEditor();
          setTimeout(() => scrollToToday(), 0);
        }}
        onClose={closeEditor}
      />

      <ExistingTaskSelector
        open={calendar.openSelector}
        dateKey={calendar.selectorTarget?.dateKey || selectedDate}
        minutes={calendar.selectorTarget?.minutes}
        timeZone={timeZone}
        onAdd={addExistingTasks}
        onClose={closeSelector}
      />
    </PageShell>
  );
}
