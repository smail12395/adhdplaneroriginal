import { createPortal } from "react-dom";
import { taskPaintStyle } from "../../lib/taskPaint.js";

export function DragPreview({ dragging, point, tasks }) {
  const task = tasks.find(t => t._id === dragging?.taskId);
  if (!task || !point) return null;
  const minutes = (new Date(dragging.end) - new Date(dragging.start)) / 60000;
  return createPortal(
    <div className="calendar-drag-preview task-painted" style={{
      ...taskPaintStyle(task), left: point.x + 14, top: point.y + 12,
      minHeight: Math.min(110, Math.max(38, minutes * 56 / 60))
    }}>
      <strong>{task.title}</strong><small>{minutes} min</small>
    </div>, document.body
  );
}
