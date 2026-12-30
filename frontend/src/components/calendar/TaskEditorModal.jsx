import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { Plus, ChevronLeft, X, Clock, CalendarDays, Pin } from "lucide-react";
import { TaskForm } from "../TaskForm.jsx";
import { startOfDayUtc, utcForLocal } from "../../lib/calendarUtils.js";
import { taskColor } from "@adhd-planner/core";

export function TaskEditorModal({
  open,
  mode = "create",
  task,
  dateKey,
  minutes,
  startInstant,
  timeZone,
  onSave,
  onClose
}) {
  const [initial, setInitial] = useState(null);

  useEffect(() => {
    if (!open) { setInitial(null); return; }
    if (mode === "edit" && task) {
      setInitial({
        title: task.title,
        color: taskColor(task),
        description: task.description || "",
        priority: task.priority || "medium",
        energyRequired: task.energyRequired || "medium",
        status: task.status || "todo",
        category: task.category || "",
        estimatedMinutes: task.estimatedMinutes || "",
        dueDate: task.dueDate || null,
        scheduledStart: task.scheduledStart || null,
        scheduledEnd: task.scheduledEnd || null,
        recurrence: task.recurrence || null
      });
      return;
    }
    const localMinute = minutes ?? 540;
    const start = startInstant ? new Date(startInstant) :
      utcForLocal(dateKey, Math.floor(localMinute / 60), localMinute % 60, timeZone);
    const end = new Date(start.getTime() + 30 * 60_000);
    setInitial({
      title: "",
      description: "",
      priority: "medium",
      energyRequired: "medium",
      status: "todo",
      category: "",
      estimatedMinutes: "30",
      dueDate: startOfDayUtc(dateKey, timeZone).toISOString(),
      scheduledStart: start.toISOString(),
      scheduledEnd: end.toISOString(),
      recurrence: null
    });
  }, [open, mode, task, dateKey, minutes, startInstant, timeZone]);

  if (!open || !initial) return null;

  const submitLabel = mode === "edit" ? "Save changes" : "Create task";

  return createPortal(
    <div className="confirm-backdrop" role="presentation" onClick={onClose}>
      <div
        className="confirm-dialog task-dialog"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: 520, maxHeight: "88vh" }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
          <div style={{ width: 34, height: 34, borderRadius: 9, background: "var(--accent-soft)", color: "var(--accent)", display: "grid", placeItems: "center" }}>
            <Plus size={16} />
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: 20, fontFamily: "'Playfair Display', serif", fontWeight: 500 }}>
              {mode === "edit" ? "Edit task" : "New task"}
            </h2>
            <p style={{ margin: 0, fontSize: 10, color: "#92958a" }}>
              {mode === "edit" ? "Update scheduling and details." : "Pick when you want to work on this."}
            </p>
          </div>
          <button type="button" className="icon-button" onClick={onClose} style={{ marginLeft: "auto", padding: 4 }}>
            <X size={18} stroke="#777d70" />
          </button>
        </div>

        <TaskForm
          initial={initial || {}}
          submitLabel={submitLabel}
          onSubmit={async (payload) => {
            await onSave(payload);
            onClose();
          }}
          onCancel={onClose}
        />
      </div>
    </div>,
    document.body
  );
}
