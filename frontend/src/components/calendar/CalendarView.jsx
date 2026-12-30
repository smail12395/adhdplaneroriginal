import { useAuthStore } from "../../store/authStore.js";
import { weekDays, todayKey } from "../../lib/calendarUtils.js";
import { CalendarHeader } from "./CalendarHeader.jsx";
import { Timeline } from "./Timeline.jsx";
import { MonthView } from "./MonthView.jsx";
import { TaskEditorModal } from "./TaskEditorModal.jsx";
import { ExistingTaskSelector } from "./ExistingTaskSelector.jsx";
import { useCalendar } from "../../hooks/useCalendar.js";
import { useTodayScroll } from "../../hooks/useTodayScroll.js";

export function CalendarView({ user, view = "week", initialDate }) {
  const timeZone = user?.timeZone || user?.timezone || "UTC";
  const timeFormat = user?.timeFormat || "24h";
  const locale = user?.locale || "en-US";

  const calendar = useCalendar({ user, view, initialDate });

  const {
    tasks,
    loading,
    tasksForDate,
    selectedDate,
    calendarView,
    dragging,
    dragTarget,
    dragPoint,
    openEditor,
    openSelector,
    selectorTarget,
    onDragStart,
    onDragMove,
    onDragEnd,
    cancelDrag,
    openCreateEditor,
    openEditEditor,
    closeEditor,
    openSelectorModal,
    closeSelector,
    addExistingTasks,
    createTask,
    updateTask,
    deleteTask,
    toggleTask,
    resizeTask,
    setView,
    setSelectedDate,
    goToday,
    navigate,
    navigateMonth,
    tasksOn,
    formatTime
  } = calendar;

  const dateKeys =
    calendarView === "week"
      ? weekDays(selectedDate, timeZone, calendar.firstDayOfWeek).days.map((d) => d.key)
      : calendarView === "day"
      ? [selectedDate]
      : selectedDate.slice(0, 7) === todayKey(timeZone).slice(0, 7)
      ? [todayKey(timeZone)]
      : [];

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

  return (
    <div className="calendar-page">
      <CalendarHeader
        firstDayOfWeek={calendar.firstDayOfWeek}
        view={calendarView}
        dateKey={selectedDate}
        timeZone={timeZone}
        onViewChange={setView}
        onNavigate={(delta) => navigate(delta, calendarView === "month" ? "month" : calendarView === "week" ? "week" : "day")}
        onToday={handleTodayClick}
        onAddTask={() => openCreateEditor({ dateKey: selectedDate })}
        onAddExisting={() => openSelectorModal({ dateKey: selectedDate })}
        locale={locale}
      />

      {calendarView === "month" ? (
        <MonthView
          firstDayOfWeek={calendar.firstDayOfWeek}
          dateKey={selectedDate}
          timeZone={timeZone}
          timeFormat={timeFormat}
          tasksByDate={tasksForDate}
          onDateSelect={(key) => {
            setSelectedDate(key);
            setView("day");
          }}
          onDragStart={onDragStart}
          onDragMove={onDragMove}
          onDragEnd={onDragEnd}
          dragging={dragging}
          dragTarget={dragTarget}
          dragPoint={dragPoint}
          cancelDrag={cancelDrag}
        />
      ) : (
        <Timeline
          dateKeys={dateKeys}
          tasks={tasks}
          timeZone={timeZone}
          timeFormat={timeFormat}
          locale={locale}
          onSlotClick={openCreateEditor}
          onDragStart={onDragStart}
          onDragMove={onDragMove}
          dragging={dragging}
          dragTarget={dragTarget}
          dragPoint={dragPoint}
              onEdit={openEditEditor}
              onToggle={toggleTask}
              onDelete={deleteTask}
              onResizeEnd={resizeTask}
              selectedDate={selectedDate}
              showTodayButton
              onTodayClick={handleTodayClick}
            />
      )}

      <TaskEditorModal
        open={Boolean(openEditor)}
        mode={openEditor?.mode}
        task={openEditor?.mode === "edit" ? openEditor.task : undefined}
        dateKey={openEditor?.dateKey}
        minutes={openEditor?.minutes}
        startInstant={openEditor?.startInstant}
        timeZone={timeZone}
        onSave={async (payload) => {
          if (openEditor.mode === "edit") {
            await updateTask(openEditor.task._id, payload);
          } else {
            await createTask(payload);
          }
          closeEditor();
        }}
        onClose={closeEditor}
      />

      <ExistingTaskSelector
        open={openSelector}
        dateKey={selectorTarget?.dateKey || selectedDate}
        minutes={selectorTarget?.minutes}
        timeZone={timeZone}
        onAdd={addExistingTasks}
        onClose={closeSelector}
      />


    </div>
  );

}
