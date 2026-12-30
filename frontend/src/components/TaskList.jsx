import { CheckCircle2, Circle, Pencil, Trash2 } from "lucide-react";
import { taskPaintStyle } from "../lib/taskPaint.js";

export function TaskList({ tasks, onToggle, onEdit, onDelete, onStageChange, empty = "No tasks yet." }) {
  if (!tasks.length) return <div className="empty-state">{empty}</div>;

  return (
    <div className="task-list">
      {tasks.map((task) => (
        <div className={`task-row task-painted ${task.status === "completed" ? "is-complete" : ""}`}
          style={taskPaintStyle(task)} key={task._id}>
          <button className="check-button" onClick={() => onToggle(task)} aria-label="Toggle task">
            {task.status === "completed" ? <CheckCircle2 size={19} /> : <Circle size={19} />}
          </button>
          <div className="task-copy">
            <strong>{task.title}</strong>
            <span>
              {task.estimatedMinutes ?? "Flexible"} min · {task.category || "General"}
              {task.dueDate ? ` · Due ${new Date(task.dueDate).toLocaleDateString()}` : ""}
              {task.subtasks?.length ? ` · ${task.subtasks.length} subtasks` : ""}
            </span>
          </div>
          <span className={`priority ${task.priority}`}>{task.priority}</span>
          <div className="task-row-actions">
          {onStageChange && (
            <select
              className="input stage-select"
              value={task.status}
              onChange={(e) => onStageChange(task, e.target.value)}
              aria-label="Move task stage"
            >
              <option value="inbox">Inbox</option>
              <option value="todo">Next Up</option>
              <option value="in-progress">In Progress</option>
              <option value="completed">Completed</option>
              <option value="archived">Someday</option>
            </select>
          )}
          {onEdit && <button className="icon-button" onClick={() => onEdit(task)} aria-label="Edit task"><Pencil size={15} /></button>}
          {onDelete && <button className="icon-button" onClick={() => onDelete(task)} aria-label="Delete task"><Trash2 size={15} /></button>}
          </div>
        </div>
      ))}
    </div>
  );
}
