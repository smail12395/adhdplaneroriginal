import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import { calendarDropTarget, movedSchedule } from "../lib/calendarDrag.js";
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
  const dragRef = useRef(null);
  const dragHandlers = useRef(null);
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

  async function load(background = false) {
    if (!background) setLoading(true);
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
      if (!background) setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [selectedDate, calendarView, timeZone, firstDayOfWeek]);

  const isDragging = Boolean(dragging);
  useEffect(() => {
    if (!isDragging) return;
    const previousCursor = document.body.style.cursor;
    const previousSelect = document.body.style.userSelect;
    document.body.style.cursor = "grabbing";
    document.body.style.userSelect = "none";
    function targetAt(event) {
      return calendarDropTarget(document.elementFromPoint(event.clientX, event.clientY), event.clientY, dragRef.current, timeZone);
    }
    function move(event) {
      if (event.pointerId !== dragRef.current?.pointerId) return;
      setDragPoint({ x: event.clientX, y: event.clientY });
      setDragTarget(targetAt(event));
    }
    function up(event) {
      if (event.pointerId !== dragRef.current?.pointerId) return;
      // The release can produce a click on the calendar beneath the moved card.
      const suppressClick = e => { e.preventDefault(); e.stopImmediatePropagation(); };
      window.addEventListener("click", suppressClick, true);
      setTimeout(() => window.removeEventListener("click", suppressClick, true), 250);
      dragHandlers.current.end(targetAt(event));
    }
    function cancel() { dragHandlers.current.cancel(); }
    function key(event) { if (event.key === "Escape") cancel(); }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("blur", cancel);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("blur", cancel);
      window.removeEventListener("keydown", key);
      document.body.style.cursor = previousCursor;
      document.body.style.userSelect = previousSelect;
    };
  }, [isDragging, timeZone]);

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

  function onDragStart(task, mode = "move", info = {}) {
    if (!task.scheduledStart || !task.scheduledEnd) return;
    const drag = {
      taskId: task._id, mode, start: task.scheduledStart, end: task.scheduledEnd,
      grabOffsetMinutes: info.grabOffsetMinutes || 0, pointerId: info.pointerId
    };
    dragRef.current = drag;
    setDragging(drag);
    setDragTarget(null);
    if (info.point) setDragPoint(info.point);
  }

  function onDragMove(target) { setDragTarget(target); }

  function cancelDrag() {
    dragRef.current = null;
    setDragging(null);
    setDragTarget(null);
    setDragPoint(null);
  }

  function onDragEnd(target) {
    const drag = dragRef.current;
    cancelDrag();
    if (!drag || !target) return;
    const task = tasks.find(t => t._id === drag.taskId);
    if (!task) return;
    const schedule = movedSchedule(drag, target, timeZone);
    if (schedule.scheduledStart === new Date(drag.start).toISOString()) return;
    const patch = { ...schedule, dueDate: startOfDayUtc(target.dateKey, timeZone).toISOString() };
    const previous = { ...task };
    setTasks(current => current.map(t => t._id === task._id ? { ...t, ...patch } : t));
    api.rescheduleTask(task._id, patch).then(() => {
      notify("Task rescheduled.");
      return load(true);
    }).catch(err => {
      setTasks(current => current.map(t => t._id === task._id ? previous : t));
      setError(err.message || "Move failed. Reverted.");
    });
  }

  dragHandlers.current = { end: onDragEnd, cancel: cancelDrag };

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
      0,
      0,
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
