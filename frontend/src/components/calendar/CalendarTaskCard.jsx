import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "../../store/authStore.js";
import {
  Clock,
  Play,
  Trash2,
  Pencil,
  CheckCircle2,
  CalendarDays
} from "lucide-react";
import {
  formatTime,
  taskDurationMinutes,
  minutesOfDay,
  utcForLocal
} from "../../lib/calendarUtils.js";
import { api } from "../../lib/api.js";
import { notify } from "../../lib/toast.js";

export function CalendarTaskCard({
  task,
  top,
  height,
  dateKey,
  onDragStart,
  onEdit,
  onToggle,
  onDelete,
  onResizeEnd,
  timeZone,
  timeFormat,
  selected = false
}) {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const accent = user?.preferences?.accentColor || "#71886d";
  const cardRef = useRef(null);
  const [resizeHeight, setResizeHeight] = useState(null);
  const [resizing, setResizing] = useState(false);

  const duration = taskDurationMinutes(task);
  const start = task.scheduledStart
    ? formatTime(task.scheduledStart, timeZone, timeFormat)
    : "";
  const end = task.scheduledEnd
    ? formatTime(task.scheduledEnd, timeZone, timeFormat)
    : "";
  const categoryColor = defaultCategoryColor(task.category, accent);
  const isComplete = task.status === "completed";

  const cardStyle = {
    position: "absolute",
    left: "6px",
    right: "6px",
    top: `${top}px`,
    height: `${Math.max(resizeHeight ?? height, 28)}px`,
    borderRadius: 10,
    border: `1px solid ${isComplete ? "#d8dcd3" : categoryColor}`,
    background: isComplete
      ? "rgba(168, 174, 160, 0.15)"
      : `rgba(${hexToRgb(categoryColor)}, 0.12)`,
    color: isComplete ? "#9a9d90" : "#34372f",
    cursor: "pointer",
    overflow: "hidden",
    boxShadow:
      "0 2px 8px rgba(31, 35, 29, 0.08), 0 1px 2px rgba(31, 35, 29, 0.06)",
    transition: resizing ? "none" : "transform 0.12s ease, box-shadow 0.12s ease, border-color 0.12s ease"
  };

  function handleBodyPointerDown(event) {
    if (event.target.closest("[data-action], .resize-handle")) return;
    onDragStart(task, "move");
  }

  function handleToggle(event) {
    event.stopPropagation();
    onToggle(task._id);
  }

  function handleEdit(event) {
    event.stopPropagation();
    onEdit(task);
  }

  function handleDelete(event) {
    event.stopPropagation();
    if (!window.confirm("Delete this task?")) return;
    onDelete(task._id);
  }

  function handleFocus() {
    navigate(`/focus?task=${task._id}`);
  }

  function startResize(event) {
    event.stopPropagation();
    event.preventDefault();
    const column = cardRef.current.closest(".day-column");
    if (!column) return;
    const rect = column.getBoundingClientRect();
    const scale = rect.height / 1440;
    const startMin = task.scheduledStart ? minutesOfDay(task.scheduledStart, timeZone) : 0;
    setResizing(true);

    const onMove = (ev) => {
      const offsetY = ev.clientY - rect.top;
      const minutes = Math.max(Math.round(offsetY / scale), startMin + 15);
      setResizeHeight(minutes * scale);
    };

    const onUp = (ev) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      setResizing(false);
      setResizeHeight(null);
      const offsetY = ev.clientY - rect.top;
      const minutes = Math.max(Math.round(offsetY / scale), startMin + 15);
      const end = utcForLocal(dateKey, Math.floor(minutes / 60), minutes % 60, timeZone);
      onResizeEnd(task._id, end.toISOString());
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, { once: true });
  }

  return (
    <div
      ref={cardRef}
      style={cardStyle}
      className="calendar-task-card"
      data-task={task._id}
      onPointerDown={handleBodyPointerDown}
      onPointerEnter={(e) => {
        if (resizing) return;
        e.currentTarget.style.transform = "translateY(-2px)";
        e.currentTarget.style.boxShadow =
          "0 8px 24px rgba(31, 35, 29, 0.14), 0 2px 6px rgba(31, 35, 29, 0.1)";
      }}
      onPointerLeave={(e) => {
        if (resizing) return;
        e.currentTarget.style.transform = "";
        e.currentTarget.style.boxShadow =
          "0 2px 8px rgba(31, 35, 29, 0.08), 0 1px 2px rgba(31, 35, 29, 0.06)";
      }}
    >
      <div
        className="card-left"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "6px 8px",
          height: "100%",
          overflow: "hidden"
        }}
      >
        <div
          className="card-dot"
          style={{ width: 8, height: 8, borderRadius: "50%", background: categoryColor, flexShrink: 0 }}
        />
        <div className="card-body" style={{ minWidth: 0 }}>
          <div
            className="card-title"
            style={{
              fontSize: 12,
              fontWeight: 700,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              color: isComplete ? "#9a9d90" : "#34372f"
            }}
            title={task.title}
          >
            {task.title}
          </div>
          <div
            className="card-time"
            style={{
              fontSize: 9.5,
              color: isComplete ? "#85897d" : "#777d70",
              marginTop: 2,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis"
            }}
          >
            {start && end ? `${start} - ${end}` : start || "All day"}
            {task.category ? ` · ${task.category}` : ""}
          </div>
        </div>
      </div>

      <div className="card-actions" style={{ padding: "4px 6px", display: "flex", alignItems: "center", gap: 5 }}>
        <button
          type="button"
          data-action
          className="icon-button"
          aria-label="Toggle completion"
          onClick={handleToggle}
          style={{ padding: 4 }}
        >
          {isComplete ? (
            <CheckCircle2 size={13} stroke={isComplete ? categoryColor : "#b7bcb1"} fill={isComplete ? categoryColor : "none"} />
          ) : (
            <CalendarDays size={13} stroke="#b7bcb1" />
          )}
        </button>
        <button
          type="button"
          data-action
          className="icon-button"
          aria-label="Focus"
          title="Focus mode"
          onClick={handleFocus}
          style={{ padding: 4 }}
        >
          <Play size={13} stroke={categoryColor} />
        </button>
        {!isComplete && (
          <>
            <button
              type="button"
              data-action
              className="icon-button"
              aria-label="Edit"
              title="Edit task"
              onClick={handleEdit}
              style={{ padding: 4 }}
            >
              <Pencil size={13} stroke="#b7bcb1" />
            </button>
            <button
              type="button"
              data-action
              className="icon-button danger"
              aria-label="Delete"
              title="Delete task"
              onClick={handleDelete}
              style={{ padding: 4, color: "#a46052" }}
            >
              <Trash2 size={13} stroke="#a46052" />
            </button>
          </>
        )}
        {selected && (
          <span
            className="card-badge"
            style={{
              fontSize: 8,
              padding: "1px 5px",
              borderRadius: 9,
              background: categoryColor,
              color: "#fff",
              fontWeight: 700,
              marginLeft: 6
            }}
          >
            {duration} min
          </span>
        )}
      </div>

      <div
        className="resize-handle"
        style={{
          position: "absolute",
          right: 4,
          bottom: 4,
          width: 10,
          height: 10,
          cursor: "nwse-resize",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: categoryColor
        }}
        onPointerDown={startResize}
      >
        <span style={{ fontSize: 9, lineHeight: 1, opacity: 0.6 }}>↱</span>
      </div>
    </div>
  );
}

function defaultCategoryColor(category, accent) {
  const map = {
    work: "#6d7f9c",
    personal: "#8c6d9c",
    health: "#b06f64",
    errands: "#9b7a48"
  };
  return map[category] || accent;
}

function hexToRgb(hex) {
  const normalized = hex.replace("#", "");
  const value = Number.parseInt(normalized, 16);
  return {
    r: (value >> 16) & 255,
    g: (value >> 8) & 255,
    b: value & 255
  };
}
