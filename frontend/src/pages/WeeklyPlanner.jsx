import { useMemo, useState, useEffect } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { getLocalDateKey } from "@adhd-planner/core";
import { PageShell } from "../components/PageShell.jsx";
import { Timeline } from "../components/calendar/Timeline.jsx";
import { CalendarHeader } from "../components/calendar/CalendarHeader.jsx";
import { TaskEditorModal } from "../components/calendar/TaskEditorModal.jsx";
import { ExistingTaskSelector } from "../components/calendar/ExistingTaskSelector.jsx";
import { useCalendar } from "../hooks/useCalendar.js";
import { useTodayScroll } from "../hooks/useTodayScroll.js";
import { useAuthStore } from "../store/authStore.js";
import { weekDays } from "../lib/calendarUtils.js";
import { todayKey } from "../lib/calendarUtils.js";

export default function WeeklyPlanner() {
  const user = useAuthStore((state) => state.user);
  const timeZone = user?.timeZone || user?.timezone || "Africa/Casablanca";
  const [date, setDate] = useState(() => getLocalDateKey(new Date(), timeZone));

  const calendar = useCalendar({ user, view: "week", initialDate: date });

  const {
    tasks,
    loading,
    error,
    selectedDate,
    goToday,
    navigate,
    openCreateEditor,
    openSelectorModal,
    closeEditor,
    closeSelector,
    addExistingTasks
  } = calendar;

  const week = useMemo(() => weekDays(selectedDate, timeZone, calendar.firstDayOfWeek), [
    selectedDate,
    timeZone,
    calendar.firstDayOfWeek
  ]);
  const dateKeys = week.days.map((d) => d.key);

  const scrollToToday = useTodayScroll({ dateKeys, timeZone, enabled: !loading });

  function handleTodayClick() {
    const t = todayKey(timeZone);
    if (!dateKeys.includes(t)) {
      scrollToToday();
      goToday();
      return;
    }
    scrollToToday();
  }

  function prevWeek() {
    navigate(-1, "week");
  }
  function nextWeek() {
    navigate(1, "week");
  }

  return (
    <PageShell active="Weekly Planner" title="Weekly Planner">
      <section className="welcome-row planning-heading">
        <div>
          <div className="eyebrow">A GENTLE WEEKLY VIEW</div>
          <h1>Weekly Planner</h1>
          <p>See the week clearly and move tasks without guilt.</p>
        </div>
        <div className="week-controls" style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button className="icon-button" onClick={prevWeek} aria-label="Previous week"><ChevronLeft size={16} /></button>
        <button className="primary-button" style={{ fontSize: 11, padding: "6px 10px" }} onClick={handleTodayClick}>This week</button>
          <button className="icon-button" onClick={nextWeek} aria-label="Next week"><ChevronRight size={16} /></button>
        </div>
      </section>

      {error && <div className="notice error">{error}</div>}

      <CalendarHeader
        view="week"
        dateKey={selectedDate}
        timeZone={timeZone}
        onNavigate={(delta) => navigate(delta, "week")}
        onToday={handleTodayClick}
        onAddTask={() => openCreateEditor({ dateKey: selectedDate })}
        onAddExisting={() => openSelectorModal({ dateKey: selectedDate })}
        locale={user?.locale || "en-US"}
        showViewSelector={false}
      />

      <div className="planning-actions" style={{ marginBottom: 10, display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button className="primary-button" onClick={() => openCreateEditor({ dateKey: selectedDate })}>
          <Plus size={14} style={{ marginRight: 5 }} /> New task
        </button>
        <button className="secondary-button" onClick={() => openSelectorModal({ dateKey: selectedDate })}>
          Add existing
        </button>
      </div>

      {loading ? (
        <div className="empty-state">Loading your week…</div>
      ) : (
        <section className="panel" style={{ padding: 0 }}>
          <div style={{ padding: "0 22px 22px" }}>
          <Timeline
            dateKeys={dateKeys}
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
          {tasks.length === 0 && (
            <div className="empty-state" style={{ padding: 30, textAlign: "center", color: "#92958a" }}>No tasks scheduled this week.</div>
          )}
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
