import { useState } from "react";
import { DatePicker } from "./DatePicker.jsx";
import { randomTaskColor, taskColor } from "@adhd-planner/core";
import { useAuthStore } from "../store/authStore.js";
import { currentDate } from "../lib/serverClock.js";
import { startOfDayUtc } from "../lib/calendarUtils.js";

export function TaskForm({ initial = {}, onSubmit, onCancel, submitLabel = "Save task" }) {
  const user = useAuthStore((state) => state.user);
  const timeZone = user?.timeZone || user?.timezone || "UTC";
  const locale = user?.locale || "en-US";
  const [form, setForm] = useState(() => ({
    title: initial.title || "",
    color: initial.color || (initial._id ? taskColor(initial) : randomTaskColor()),
    description: initial.description || "",
    priority: initial.priority || "medium",
    energyRequired: initial.energyRequired || "medium",
    status: initial.status || "todo",
    category: initial.category || "",
    estimatedMinutes: initial.estimatedMinutes || "",
    dueDate: initial.dueDate || "",
    scheduledStart: initial.scheduledStart || "",
    scheduledEnd: initial.scheduledEnd || "",
    recurrenceFrequency: initial.recurrence?.frequency || "",
    recurrenceInterval: initial.recurrence?.interval || 1,
    recurrenceWeekdays: initial.recurrence?.weekdays || []
  }));
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setErrors({});
    const nextErrors = {};
    if (!form.title.trim()) nextErrors.title = "Title is required.";
    if (
      form.recurrenceFrequency === "weekly" &&
      form.recurrenceWeekdays.length === 0
    ) {
      nextErrors.recurrenceWeekdays = "Choose at least one weekday.";
    }
    if (
      form.recurrenceFrequency === "selected-weekdays" &&
      form.recurrenceWeekdays.length === 0
    ) {
      nextErrors.recurrenceWeekdays = "Choose at least one weekday.";
    }
    if (
      form.scheduledStart &&
      form.scheduledEnd &&
      new Date(form.scheduledEnd) <= new Date(form.scheduledStart)
    ) {
      nextErrors.scheduledEnd = "End time must be after start time.";
    }
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      return;
    }

    const payload = {
      title: form.title,
      color: form.color,
      description: form.description,
      priority: form.priority,
      energyRequired: form.energyRequired,
      status: form.status,
      category: form.category || undefined,
      estimatedMinutes: form.estimatedMinutes
        ? Number(form.estimatedMinutes)
        : null,
      dueDate: form.dueDate || null,
      scheduledStart: form.scheduledStart || null,
      scheduledEnd: form.scheduledEnd || null
    };
    if (form.recurrenceFrequency) {
      const startDate = form.scheduledStart ? new Date(form.scheduledStart) :
        form.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(form.dueDate)
          ? startOfDayUtc(form.dueDate, timeZone) : form.dueDate ? new Date(form.dueDate) : currentDate();
      const weekday = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short" }).format(startDate);
      const defaultWeekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(weekday);
      payload.recurrence = {
        frequency: form.recurrenceFrequency,
        interval: Number(form.recurrenceInterval) || 1,
        weekdays: ["weekly", "selected-weekdays"].includes(form.recurrenceFrequency)
          ? form.recurrenceWeekdays.length
            ? form.recurrenceWeekdays
            : [defaultWeekday]
          : undefined,
        startDate: initial.recurrence?.startDate || startDate.toISOString(),
        timeZone: initial.recurrence?.timeZone || timeZone
      };
    } else if (initial.recurrence) {
      payload.recurrence = null;
    }
    setSubmitting(true);
    try {
      await onSubmit(payload);
    } catch (error) {
      const fieldErrors = {};
      for (const detail of error.details || []) {
        const rawField = detail.path.split(".").pop();
        const field =
          rawField === "weekdays"
            ? "recurrenceWeekdays"
            : ["startDate", "endDate", "frequency", "interval"].includes(rawField)
              ? "recurrence"
              : rawField;
        fieldErrors[field] = detail.message;
      }
      setErrors(fieldErrors);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="task-form" onSubmit={submit}>
      <label className="field-label">TITLE</label>
      <input className="input" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
      {errors.title && <span className="error">{errors.title}</span>}
      <label className="field-label" htmlFor="task-color">TASK COLOR</label>
      <input id="task-color" className="task-color-picker" type="color" value={form.color}
        onChange={e => setForm({ ...form, color: e.target.value })} />
      <label className="field-label">DESCRIPTION</label>
      <textarea className="input" rows="3" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
      <div className="form-grid">
        <div>
          <label className="field-label">PRIORITY</label>
          <select className="input" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
        </div>
        <div>
          <label className="field-label">STATUS</label>
          <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
            <option value="todo">To do</option>
            <option value="in-progress">In progress</option>
            <option value="completed">Completed</option>
            <option value="archived">Archived</option>
          </select>
        </div>
      </div>
      <label className="field-label">ENERGY NEEDED</label>
      <select className="input" value={form.energyRequired} onChange={(e) => setForm({ ...form, energyRequired: e.target.value })}>
        <option value="low">Low · light effort</option>
        <option value="medium">Medium · steady effort</option>
        <option value="high">High · deep work</option>
      </select>
      <label className="field-label">CATEGORY</label>
      <input className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
      <label className="field-label">ESTIMATED MINUTES</label>
      <input className="input" type="number" min="1" max="1440" value={form.estimatedMinutes} onChange={(e) => setForm({ ...form, estimatedMinutes: e.target.value })} />
      <DatePicker
        label="DEADLINE"
        value={form.dueDate}
        onChange={(value) => setForm({ ...form, dueDate: value })}
        timeZone={timeZone}
        locale={locale}
        includeTime
        help="Choose a deadline or leave it empty."
      />
      <div className="form-grid">
        <div>
          <DatePicker
            label="SCHEDULED START"
            value={form.scheduledStart}
            onChange={(value) => setForm({ ...form, scheduledStart: value })}
            timeZone={timeZone}
            locale={locale}
            includeTime
          />
        </div>
        <div>
          <DatePicker
            label="SCHEDULED END"
            value={form.scheduledEnd}
            onChange={(value) => setForm({ ...form, scheduledEnd: value })}
            timeZone={timeZone}
            locale={locale}
            includeTime
            error={errors.scheduledEnd}
          />
        </div>
      </div>
      <label className="field-label">RECURRENCE</label>
      <select className="input" value={form.recurrenceFrequency} onChange={(e) => setForm({ ...form, recurrenceFrequency: e.target.value })}>
        <option value="">Does not repeat</option>
        <option value="daily">Daily</option>
        <option value="weekdays">Weekdays</option>
        <option value="weekly">Weekly</option>
        <option value="selected-weekdays">Selected weekdays</option>
        <option value="monthly">Monthly</option>
        <option value="custom">Custom interval</option>
      </select>
      <small className="field-help">
        Weekly recurrence uses the selected weekdays. Daily and custom intervals use the start date.
      </small>
      {form.recurrenceFrequency && (
        <div className="recurrence-controls">
          <label className="field-label">EVERY</label>
          <input
            className="input"
            type="number"
            min="1"
            max="365"
            value={form.recurrenceInterval}
            onChange={(e) => setForm({ ...form, recurrenceInterval: e.target.value })}
          />
          <span>{form.recurrenceFrequency === "custom" ? "days" : "interval(s)"}</span>
        </div>
      )}
      {["weekly", "selected-weekdays"].includes(form.recurrenceFrequency) && (
        <div className="weekday-picker">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((label, index) => (
            <button
              type="button"
              key={label}
              className={form.recurrenceWeekdays.includes(index) ? "choice selected" : "choice"}
              onClick={() => {
                setErrors((current) => ({
                  ...current,
                  recurrenceWeekdays: undefined
                }));
                setForm({
                  ...form,
                  recurrenceWeekdays: form.recurrenceWeekdays.includes(index)
                    ? form.recurrenceWeekdays.filter((day) => day !== index)
                    : [...form.recurrenceWeekdays, index].sort()
                });
              }}
            >
              {label}
            </button>
          ))}
          {errors.recurrenceWeekdays && <span className="error">{errors.recurrenceWeekdays}</span>}
        </div>
      )}
      {errors.recurrence && <span className="error">{errors.recurrence}</span>}
      <div className="form-actions">
        {onCancel && <button type="button" className="secondary-button" onClick={onCancel}>Cancel</button>}
        <button type="submit" className="primary-button" disabled={submitting}>
          {submitting ? "Saving…" : submitLabel}
        </button>
      </div>
    </form>
  );
}
