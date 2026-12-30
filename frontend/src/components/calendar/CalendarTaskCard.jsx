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
  utcForLocal,
  isSameDay,
  overlaps
} from "../../lib/calendarUtils.js";
import { api } from "../../lib/api.js";
import { notify } from "../../lib/toast.js";

const DRAG_THRESHOLD_PX = 6;
const PRESS_HOLD_MS = 150;

export function CalendarTaskCard({
  task,
  top,
  height,
  dateKey,
  columnIndex,
  totalColumns,
  columnLeft,
  columnWidth,
  onDragStart,
  onEdit,
  onToggle,
  onDelete,
  onResizeEnd,
  timeZone,
  timeFormat,
  selected = false,
  isSegment = false,
  segmentInfo
}) {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const accent = user?.preferences?.accentColor || "#71886d";
  const cardRef = useRef(null);
  const scaleRef = useRef(1);
  const [resizeHeight, setResizeHeight] = useState(null);
  const [resizing, setResizing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [dragMode, setDragMode] = useState(null);
  const pressStart = useRef(null);
  const clickTimeout = useRef(null);

  const duration = taskDurationMinutes(task);
  const start = task.scheduledStart
    ? formatTime(task.scheduledStart, timeZone, timeFormat)
    : "";
  const end = task.scheduledEnd
    ? formatTime(task.scheduledEnd, timeZone, timeFormat)
    : "";
  const categoryColor = defaultCategoryColor(task.category, accent);
  const isComplete = task.status === "completed";
  const originalId = segmentInfo?.originalTaskId ?? task._id;

  const cardWidth = columnWidth ?? "100%";
  const cardLeft = columnLeft ?? "0%";
  const isMultiDay = isSegment || (task._segment && (task._segment.isMiddle || task._segment.isFirst || task._segment.isLast));

  const cardStyle = {
    position: "absolute",
    left: cardLeft,
    right: cardWidth === "100%" ? undefined : "auto",
    width: cardWidth,
    top: `${top}px`,
    height: `${Math.max(resizeHeight ?? height, 28)}px`,
    borderRadius: 10,
    border: `1px solid ${isComplete ? "#d8dcd3" : categoryColor}`,
    background: isComplete
      ? "rgba(168, 174, 160, 0.15)"
      : `rgba(${hexToRgb(categoryColor)}, 0.12)`,
    color: isComplete ? "#9a9d90" : "#34372f",
    cursor: dragging || resizing ? "grabbing" : "pointer",
    overflow: "hidden",
    boxShadow:
      "0 2px 8px rgba(31, 35, 29, 0.08), 0 1px 2px rgba(31, 35, 29, 0.06)",
    transition: resizing || dragging ? "none" : "transform 0.12s ease, box-shadow 0.12s ease, border-color 0.12s ease",
    userSelect: "none",
    WebkitUserSelect: "none",
    borderLeft: totalColumns > 1 ? `3px solid ${categoryColor}` : `1px solid ${isComplete ? "#d8dcd3" : categoryColor}`
  };

  useEffect(() => {
    return () => {
      if (clickTimeout.current) clearTimeout(clickTimeout.current);
    };
  }, []);

  function clearPress() {
    pressStart.current = null;
  }

  function handleBodyPointerDown(event) {
    if (event.target.closest("[data-action], .resize-handle")) return;
    pressStart.current = {
      x: event.clientX,
      y: event.clientY,
      time: Date.now()
    };
    setDragging(false);
    setDragMode(null);
    document.body.style.userSelect = "none";
    document.addEventListener("pointermove", handleBodyPointerMove);
    document.addEventListener("pointerup", handleBodyPointerUp);
    document.addEventListener("pointercancel", handleBodyPointerCancel);
  }

  function handleBodyPointerMove(event) {
    if (!pressStart.current) return;
    const dx = Math.abs(event.clientX - pressStart.current.x);
    const dy = Math.abs(event.clientY - pressStart.current.y);
    const held = Date.now() - pressStart.current.time > PRESS_HOLD_MS;
    if ((dx > DRAG_THRESHOLD_PX || dy > DRAG_THRESHOLD_PX) && !dragging) {
      setDragging(true);
      setDragMode("move");
      const pos = {
        dateKey: segmentInfo?.dateKey ?? dateKey,
        minutes: top / scaleRef.current,
        start: new Date(task.scheduledStart),
        end: task.scheduledEnd ? new Date(task.scheduledEnd) : null,
        duration
      };
      onDragStart(task, "move", pos);
      document.body.style.cursor = "grabbing";
    }
  }

  function handleBodyPointerUp(event) {
    if (clickTimeout.current) {
      clearTimeout(clickTimeout.current);
      clickTimeout.current = null;
    }
    document.removeEventListener("pointermove", handleBodyPointerMove);
    document.removeEventListener("pointerup", handleBodyPointerUp);
    document.removeEventListener("pointercancel", handleBodyPointerCancel);
    document.body.style.userSelect = "";
    document.body.style.cursor = "";

    if (!pressStart.current) {
      setDragging(false);
      setDragMode(null);
      return;
    }

    const dx = Math.abs(event.clientX - pressStart.current.x);
    const dy = Math.abs(event.clientY - pressStart.current.y);
    const wasDragging = dragging || dx > DRAG_THRESHOLD_PX || dy > DRAG_THRESHOLD_PX;
    pressStart.current = null;

    if (wasDragging) {
      setDragging(false);
      setDragMode(null);
      return;
    }

    clickTimeout.current = setTimeout(() => {
      clickTimeout.current = null;
      onEdit(task);
    }, 120);
  }

  function handleBodyPointerCancel() {
    if (clickTimeout.current) {
      clearTimeout(clickTimeout.current);
      clickTimeout.current = null;
    }
    document.removeEventListener("pointermove", handleBodyPointerMove);
    document.removeEventListener("pointerup", handleBodyPointerUp);
    document.removeEventListener("pointercancel", handleBodyPointerCancel);
    document.body.style.userSelect = "";
    document.body.style.cursor = "";
    pressStart.current = null;
    setDragging(false);
    setDragMode(null);
  }

  function handleToggle(event) {
    event.stopPropagation();
    if (clickTimeout.current) {
      clearTimeout(clickTimeout.current);
      clickTimeout.current = null;
    }
    onToggle(originalId);
  }

  function handleEditClick(event) {
    event.stopPropagation();
    if (clickTimeout.current) {
      clearTimeout(clickTimeout.current);
      clickTimeout.current = null;
    }
    onEdit(task);
  }

  function handleDelete(event) {
    event.stopPropagation();
    if (clickTimeout.current) {
      clearTimeout(clickTimeout.current);
      clickTimeout.current = null;
    }
    if (!window.confirm("Delete this task?")) return;
    onDelete(originalId);
  }

  function handleFocus() {
    navigate(`/focus?task=${originalId}`);
  }

  function startResize(event, edge) {
    event.stopPropagation();
    event.preventDefault();
    const column = cardRef.current.closest(".day-column");
    if (!column) return;
    const rect = column.getBoundingClientRect();
    const scale = rect.height / 1440;
    const startMin = task.scheduledStart ? minutesOfDay(task.scheduledStart, timeZone) : 0;
    const endMin = task.scheduledEnd ? minutesOfDay(task.scheduledEnd, timeZone) : startMin + duration;
    setResizing(true);
    setDragMode("resize");
    document.body.style.userSelect = "none";

    const onMove = (ev) => {
      const offsetY = ev.clientY - rect.top;
      const minutes = Math.round(offsetY / scale);
      if (edge === "top") {
        const newStart = Math.min(Math.max(minutes, 0), endMin - 15);
        setResizeHeight((endMin - newStart) * scale);
      } else {
        const newEnd = Math.max(minutes, startMin + 15);
        setResizeHeight((newEnd - startMin) * scale);
      }
    };

    const onUp = (ev) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      setResizing(false);
      setDragMode(null);
      document.body.style.userSelect = "";
      const offsetY = ev.clientY - rect.top;
      const minutes = Math.round(offsetY / scale);

      if (edge === "top") {
        const newStartMin = Math.min(Math.max(minutes, 0), endMin - 15);
        const newStart = utcForLocal(dateKey, Math.floor(newStartMin / 60), newStartMin % 60, timeZone);
        if (newStart <= new Date(task.scheduledEnd)) {
          onResizeEnd(originalId, { scheduledStart: newStart.toISOString() });
        }
      } else {
        const newEndMin = Math.max(minutes, startMin + 15);
        const newEnd = utcForLocal(dateKey, Math.floor(newEndMin / 60), newEndMin % 60, timeZone);
        if (newEnd > new Date(task.scheduledStart)) {
          onResizeEnd(originalId, { scheduledEnd: newEnd.toISOString() });
        }
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, { once: true });
  }

  return (
    <div
      ref={cardRef}
      style={cardStyle}
      className={`calendar-task-card ${isMultiDay ? "multi-day-segment" : ""}`}
      data-task={originalId}
      onPointerDown={handleBodyPointerDown}
      onPointerEnter={(e) => {
        if (resizing || dragging) return;
        e.currentTarget.style.transform = "translateY(-2px)";
        e.currentTarget.style.boxShadow =
          "0 8px 24px rgba(31, 35, 29, 0.14), 0 2px 6px rgba(31, 35, 29, 0.1)";
      }}
      onPointerLeave={(e) => {
        if (resizing || dragging) return;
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
              onClick={handleEditClick}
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
        className="resize-handle resize-handle-bottom"
        style={{
          position: "absolute",
          right: 4,
          bottom: 2,
          width: 10,
          height: 10,
          cursor: "ns-resize",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: categoryColor,
          zIndex: 2
        }}
        onPointerDown={(e) => startResize(e, "bottom")}
      >
        <span style={{ fontSize: 9, lineHeight: 1, opacity: 0.6 }}>↕</span>
      </div>

      <div
        className="resize-handle resize-handle-top"
        style={{
          position: "absolute",
          left: 4,
          top: 2,
          width: 10,
          height: 10,
          cursor: "ns-resize",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: categoryColor,
          zIndex: 2
        }}
        onPointerDown={(e) => startResize(e, "top")}
      >
        <span style={{ fontSize: 9, lineHeight: 1, opacity: 0.6 }}>↕</span>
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
