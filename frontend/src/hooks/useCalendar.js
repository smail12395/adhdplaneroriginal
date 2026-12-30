import { useState, useCallback, useEffect, useMemo } from "react";
import {
  addDays,
  dayRange,
  todayKey,
  utcForLocal,
  minutesOfDay,
  taskDurationMinutes,
  taskPosition,
  formatTime,
  startOfDayUtc,
  DEFAULT_DURATION_MINUTES,
  DEFAULT_START_HOUR
} from "../lib/calendarUtils.js";
import { monthGrid, getLocalWeekRange, getLocalDateKey } from "../lib/calendarUtils.js";
import { api } from "../lib/api.js";
import { notify } from "../lib/toast.js";

const DEFAULT_VIEW = "week";

export function useCalendar({ user, view = DEFAULT_VIEW, initialDate }) {
  const timeZone = user?.timeZone || user?.timezone || "Africa/Casablanca";
  const timeFormat = user?.timeFormat || "24h";
  const firstDayOfWeek = user?.preferences?.firstDayOfWeek ?? 1;

  const [tasks, setTasks] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selectedDate, setSelectedDate] = useState(
    initialDate || todayKey(timeZone)
  );
  const [calendarView, setCalendarView] = useState(view);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [dragging, setDragging] = useState(null);
  const [dragTarget, setDragTarget] = useState(null);
  const [dragPoint, setDragPoint] = useState(null);
  const [openEditor, setOpenEditor] = useState(null);
  const [openSelector, setOpenSelector] = useState(false);
  const [selectorTarget, setSelectorTarget] = useState(null);

  function rangeForView(dateKey, view) {
    if (view === "day") return dayRange(dateKey, timeZone);
    if (view === "week") {
      const { range } = weekDaysLocal(dateKey, timeZone, firstDayOfWeek);
      return range;
    }
    const grid = monthGridLocal(dateKey, timeZone, firstDayOfWeek);
    const start = new Date(grid[0][0].date);
    const end = new Date(grid[grid.length - 1][6].date);
    end.setDate(end.getDate() + 1);
    return { start, end };
  }

  function weekDaysLocal(dateKey, timeZone, firstDayOfWeek) {
    const [year, month, day] = dateKey.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    const range = getLocalWeekRange(date, timeZone, firstDayOfWeek);
    const days = [];
    let cursor = new Date(range.start);
    const end = new Date(range.end);
    while (cursor < end) {
      days.push({ date: new Date(cursor), key: getLocalDateKey(cursor, timeZone) });
      cursor = new Date(cursor.getTime() + 86_400_000);
    }
    return { range, days };
  }

  function monthGridLocal(dateKey, timeZone, firstDayOfWeek) {
    const [year, month] = dateKey.split("-").map(Number);
    return monthGrid(year, month, timeZone, firstDayOfWeek);
  }

  async function load() {
    setLoading(true);
    setError("");
    try {
      const range = rangeForView(selectedDate, calendarView);
      const from = range.start.toISOString();
      const to = range.end.toISOString();
      const [scheduledRes, allDayRes, categoriesRes] = await Promise.all([
        api.getTasks({ scheduledFrom: from, scheduledTo: to, limit: 200 }),
        api.getTasks({ dueFrom: from, dueTo: to, limit: 200 }),
        api.getTaskCategories()
      ]);
      const scheduled = scheduledRes.data || [];
      const allDay = (allDayRes.data || []).filter((t) => !t.scheduledStart);
      const seen = new Set();
      const merged = [];
      for (const t of [...scheduled, ...allDay]) {
        if (!seen.has(t._id)) {
          seen.add(t._id);
          merged.push(t);
        }
      }
      setTasks(merged);
      setCategories(categoriesRes.data || []);
    } catch (err) {
      setError(err.message || "Failed to load tasks.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [selectedDate, calendarView, timeZone, firstDayOfWeek]);

  useEffect(() => {
    if (!dragging) {
      setDragPoint(null);
      return undefined;
    }
    const onMove = (event) => setDragPoint({ x: event.clientX, y: event.clientY });
    const onUp = () => onDragEnd();
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [dragging, onDragEnd]);

  function setView(view) {
    setCalendarView(view);
  }

  function goToday() {
    setSelectedDate(todayKey(timeZone));
  }

  function navigate(delta, unit) {
    const [year, month, day] = selectedDate.split("-").map(Number);
    let next;
    if (unit === "day") next = addDays(selectedDate, delta);
    else if (unit === "week") next = addDays(selectedDate, delta * 7);
    else {
      const d = new Date(Date.UTC(year, month - 1, day + delta * 30));
      next = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
    }
    setSelectedDate(next);
  }

  function navigateMonth(delta) {
    const [year, month] = selectedDate.split("-").map(Number);
    const d = new Date(Date.UTC(year, month - 1 + delta, 1));
    setSelectedDate(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-01`);
  }

  const tasksForDate = useMemo(() => {
    const byDate = new Map();
    for (const task of tasks) {
      const pos = taskPosition(task, timeZone);
      let key = pos ? pos.dateKey : null;
      if (!key && task.dueDate) {
        key = getLocalDateKey(new Date(task.dueDate), timeZone);
      }
      if (!key) continue;
      if (!byDate.has(key)) byDate.set(key, []);
      byDate.get(key).push(task);
    }
    return byDate;
  }, [tasks, timeZone]);

  function tasksOn(dateKey) {
    return (tasksForDate.get(dateKey) || []).sort((a, b) => {
      const pa = taskPosition(a, timeZone);
      const pb = taskPosition(b, timeZone);
      const ma = pa ? pa.minutes : 0;
      const mb = pb ? pb.minutes : 0;
      return ma - mb;
    });
  }

  async function refresh() {
    await load();
  }

  async function createTask(payload) {
    const optimistic = {
      _id: `temp-${Date.now()}`,
      title: payload.title,
      description: payload.description || "",
      category: payload.category || "",
      priority: payload.priority || "medium",
      energyRequired: payload.energyRequired || "medium",
      estimatedMinutes: payload.estimatedMinutes || null,
      status: payload.status || "todo",
      scheduledStart: payload.scheduledStart || null,
      scheduledEnd: payload.scheduledEnd || null,
      dueDate: payload.dueDate || null,
      userId: user._id,
      temp: true
    };
    setTasks((current) => [optimistic, ...current]);
    try {
      const result = await api.createTask(payload);
      const created = result.data;
      setTasks((current) =>
        current.map((t) => (t.temp ? created : t))
      );
      notify("Task created.");
      await load();
      return created;
    } catch (err) {
      setTasks((current) => current.filter((t) => !t.temp));
      setError(err.message || "Failed to create task.");
      throw err;
    }
  }

  async function updateTask(id, patch) {
    const existing = tasks.find((t) => t._id === id);
    const previous = existing ? { ...existing } : null;
    setTasks((current) =>
      current.map((t) => (t._id === id ? { ...t, ...patch } : t))
    );
    try {
      await api.updateTask(id, patch);
      notify("Task updated.");
      await load();
    } catch (err) {
      if (previous) setTasks((current) => current.map((t) => (t._id === id ? previous : t)));
      setError(err.message || "Failed to update task.");
      throw err;
    }
  }

  async function deleteTask(id) {
    const existing = tasks.find((t) => t._id === id);
    const previous = existing ? { ...existing } : null;
    setTasks((current) => current.filter((t) => t._id !== id));
    try {
      await api.deleteTask(id);
      notify("Task deleted.");
      await load();
    } catch (err) {
      if (previous) setTasks((current) => [...current, previous]);
      setError(err.message || "Failed to delete task.");
      throw err;
    }
  }

  async function toggleTask(id) {
    const existing = tasks.find((t) => t._id === id);
    const previous = existing ? { ...existing } : null;
    const nextStatus = existing.status === "completed" ? "todo" : "completed";
    setTasks((current) =>
      current.map((t) =>
        t._id === id
          ? {
              ...t,
              status: nextStatus,
              completedAt: nextStatus === "completed" ? new Date().toISOString() : null
            }
          : t
      )
    );
    try {
      await api.updateTask(id, { status: nextStatus });
      notify(nextStatus === "completed" ? "Task completed." : "Task reopened.");
      await load();
    } catch (err) {
      if (previous) setTasks((current) => current.map((t) => (t._id === id ? previous : t)));
      setError(err.message || "Failed to update task.");
      throw err;
    }
  }

  async function resizeTask(taskId, updates) {
    const task = tasks.find((t) => t._id === taskId);
    const previous = task ? { ...task } : null;
    if (!task) return;
    setTasks((current) =>
      current.map((t) => (t._id === taskId ? { ...t, ...updates } : t))
    );
    try {
      await api.rescheduleTask(taskId, {
        dueDate: task.dueDate,
        scheduledStart: updates.scheduledStart ?? task.scheduledStart,
        scheduledEnd: updates.scheduledEnd ?? task.scheduledEnd
      });
      notify("Duration updated.");
      await load();
    } catch (err) {
      if (previous) setTasks((current) => current.map((t) => (t._id === taskId ? previous : t)));
      setError(err.message || "Resize failed. Reverted.");
      throw err;
    }
  }

  function onDragStart(task, mode = "move", pos = null) {
    const position = pos || taskPosition(task, timeZone);
    setDragging({
      taskId: task._id,
      mode,
      original: position
        ? {
            dateKey: position.dateKey,
            minutes: position.minutes,
            start: new Date(task.scheduledStart),
            end: task.scheduledEnd ? new Date(task.scheduledEnd) : null,
            duration: taskDurationMinutes(task)
          }
        : null
    });
    setDragTarget(null);
  }

  function onDragMove(target) {
    setDragTarget(target);
  }

  function onDragEnd() {
    if (!dragging || !dragTarget) {
      setDragging(null);
      setDragTarget(null);
      return;
    }
    const task = tasks.find((t) => t._id === dragging.taskId);
    if (!task) {
      setDragging(null);
      setDragTarget(null);
      return;
    }

    if (dragging.mode === "resize") {
      const start = dragging.original ? dragging.original.start : new Date(task.scheduledStart);
      const endMinutes = Math.max(dragTarget.minutes, minutesOfDay(start.toISOString(), timeZone) + 15);
      const end = utcForLocal(dragTarget.dateKey, Math.floor(endMinutes / 60), endMinutes % 60, timeZone);
      if (end <= start) {
        setDragging(null);
        setDragTarget(null);
        return;
      }
      const previous = { ...task };
      setTasks((current) =>
        current.map((t) =>
          t._id === task._id ? { ...t, scheduledEnd: end.toISOString() } : t
        )
      );
      setDragging(null);
      setDragTarget(null);
      resizeTask(task._id, { scheduledEnd: end.toISOString() })
        .then(() => {
          notify("Duration updated.");
        })
        .catch((err) => {
          setTasks((current) => current.map((t) => (t._id === task._id ? previous : t)));
          setError(err.message || "Resize failed. Reverted.");
        });
      return;
    }

    // move mode
    const duration = dragging.original ? dragging.original.duration : taskDurationMinutes(task);
    const start = utcForLocal(
      dragTarget.dateKey,
      Math.floor(dragTarget.minutes / 60),
      dragTarget.minutes % 60,
      timeZone
    );
    const end = new Date(start.getTime() + duration * 60_000);
    const dueStart = startOfDayUtc(dragTarget.dateKey, timeZone);

    const previous = { ...task };
    setTasks((current) =>
      current.map((t) =>
        t._id === task._id
          ? {
              ...t,
              scheduledStart: start.toISOString(),
              scheduledEnd: end.toISOString(),
              dueDate: dueStart.toISOString()
            }
          : t
      )
    );
    setDragging(null);
    setDragTarget(null);

    api.rescheduleTask(task._id, {
      dueDate: dueStart.toISOString(),
      scheduledStart: start.toISOString(),
      scheduledEnd: end.toISOString()
    })
      .then(() => {
        notify("Task rescheduled.");
        return load();
      })
      .catch((err) => {
        setTasks((current) =>
          current.map((t) => (t._id === task._id ? previous : t))
        );
        setError(err.message || "Move failed. Reverted.");
      });
  }

  function cancelDrag() {
    setDragging(null);
    setDragTarget(null);
  }

  function openCreateEditor({ dateKey, minutes } = {}) {
    const startMinutes = minutes != null ? minutes : DEFAULT_START_HOUR * 60;
    setOpenEditor({ mode: "create", dateKey, minutes: startMinutes });
    setSelectorTarget({ dateKey, minutes: startMinutes });
  }

  function openEditEditor(task) {
    setOpenEditor({ mode: "edit", task });
  }

  function closeEditor() {
    setOpenEditor(null);
  }

  function openSelectorModal({ dateKey, minutes } = {}) {
    setSelectorTarget({
      dateKey,
      minutes: minutes != null ? minutes : 0
    });
    setOpenSelector(true);
  }

  function closeSelector() {
    setOpenSelector(false);
  }

  async function addExistingTasks(taskIds) {
    if (!selectorTarget || !taskIds.length) return;
    const start = utcForLocal(
      selectorTarget.dateKey,
      Math.floor(selectorTarget.minutes / 60),
      selectorTarget.minutes % 60,
      timeZone
    );
    const dueStart = startOfDayUtc(selectorTarget.dateKey, timeZone);
    const previous = new Map(tasks.map((t) => [t._id, { ...t }]));
    const updates = taskIds
      .map((id) => {
        const task = tasks.find((t) => t._id === id);
        if (!task) return null;
        if (task.scheduledStart && task.scheduledEnd) return null;
        const end = new Date(start.getTime() + 60 * 60_000);
        return {
          id,
          patch: {
            scheduledStart: start.toISOString(),
            scheduledEnd: end.toISOString(),
            dueDate: dueStart.toISOString()
          }
        };
      })
      .filter(Boolean);

    for (const u of updates) {
      setTasks((current) =>
        current.map((t) => (t._id === u.id ? { ...t, ...u.patch } : t))
      );
    }

    try {
      await Promise.all(updates.map((u) => api.rescheduleTask(u.id, u.patch)));
      notify("Existing tasks added.");
      closeSelector();
      await load();
    } catch (err) {
      for (const u of updates) {
        const p = previous.get(u.id);
        if (p) setTasks((current) => current.map((t) => (t._id === u.id ? p : t)));
      }
      setError(err.message || "Failed to add tasks.");
    }
  }

  return {
    tasks,
    tasksForDate,
    categories,
    selectedDate,
    calendarView,
    loading,
    error,
    dragging,
    dragTarget,
    dragPoint,
    openEditor,
    openSelector,
    selectorTarget,
    timeZone,
    timeFormat,
    firstDayOfWeek,
    setView,
    setSelectedDate,
    goToday,
    navigate,
    navigateMonth,
    tasksOn,
    taskDurationMinutes,
    taskPosition,
    formatTime,
    createTask,
    updateTask,
    deleteTask,
    toggleTask,
    resizeTask,
    refresh,
    onDragStart,
    onDragMove,
    onDragEnd,
    cancelDrag,
    openCreateEditor,
    openEditEditor,
    closeEditor,
    openSelectorModal,
    closeSelector,
    addExistingTasks
  };
}
