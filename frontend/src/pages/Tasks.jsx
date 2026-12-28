import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { PageShell } from "../components/PageShell.jsx";
import { TaskForm } from "../components/TaskForm.jsx";
import { TaskList } from "../components/TaskList.jsx";
import { api } from "../lib/api.js";
import { notify } from "../lib/toast.js";

export default function Tasks() {
  const [tasks, setTasks] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, totalPages: 1 });
  const [search, setSearch] = useState("");
  const [stage, setStage] = useState("all");
  const [priority, setPriority] = useState("");
  const [category, setCategory] = useState("");
  const [dueFrom, setDueFrom] = useState("");
  const [dueTo, setDueTo] = useState("");
  const [sort, setSort] = useState("updatedAt");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const status = {
        all: undefined,
        inbox: "inbox",
        "next-up": "todo",
        "in-progress": "in-progress",
        completed: "completed",
        someday: "archived"
      }[stage];
      const result = await api.getTasks({
        search,
        status,
        priority,
        category,
        dueFrom,
        dueTo,
        sort,
        page,
        limit: 20,
        includeMeta: true
      });
      setTasks(result.data);
      setMeta(result.meta);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [search, stage, priority, category, dueFrom, dueTo, sort, page]);

  async function saveTask(payload) {
    try {
      if (editing) {
        await api.updateTask(editing._id, payload);
      } else {
        await api.createTask(payload);
      }
      setEditing(null);
      setShowForm(false);
      notify(editing ? "Task updated." : "Task created.");
      await load();
    } catch (err) {
      setError(err.message);
      throw err;
    }
  }

  async function toggle(task) {
    const status = task.status === "completed" ? "todo" : "completed";
    try {
      await api.updateTask(task._id, { status });
      notify(status === "completed" ? "Task completed." : "Task reopened.");
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function changeStage(task, status) {
    try {
      await api.updateTask(task._id, { status });
      await load();
    } catch (err) {
      setError(err.message);
      throw err;
    }
  }

  async function remove(task) {
    if (!window.confirm("Delete this task?")) return;
    try {
      await api.deleteTask(task._id);
      notify("Task deleted.");
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <PageShell active="Tasks" title="Tasks">
      <section className="welcome-row planning-heading">
        <div>
          <div className="eyebrow">KEEP THE LIST CLEAR</div>
          <h1>Tasks</h1>
          <p>Capture, organize, complete, and reopen tasks at your pace.</p>
        </div>
        <button className="primary-button" onClick={() => { setEditing(null); setShowForm(true); }}>
          <Plus size={16} /> Add task
        </button>
      </section>

      {error && <div className="notice error">{error}</div>}

      <div className="planning-toolbar">
        <input className="input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search title or description" />
        <select className="input" value={priority} onChange={(e) => setPriority(e.target.value)}>
          <option value="">All priorities</option>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
        </select>
        <input className="input" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" />
        <input className="input" type="date" value={dueFrom} onChange={(e) => setDueFrom(e.target.value)} />
        <input className="input" type="date" value={dueTo} onChange={(e) => setDueTo(e.target.value)} />
        <select className="input" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="updatedAt">Recently updated</option>
          <option value="dueDate">Due date</option>
          <option value="priority">Priority</option>
        </select>
      </div>

      <div className="task-count">All task count: {meta.total}</div>

      <div className="stage-tabs" role="tablist">
        {[
          ["all", "All Tasks"],
          ["inbox", "Inbox"],
          ["next-up", "Next Up"],
          ["in-progress", "In Progress"],
          ["completed", "Completed"],
          ["someday", "Someday"]
        ].map(([value, label]) => (
          <button
            key={value}
            className={stage === value ? "choice selected" : "choice"}
            onClick={() => setStage(value)}
          >
            {label}
          </button>
        ))}
      </div>

      {showForm && (
        <section className="panel task-form-panel">
          <TaskForm
            initial={editing || {}}
            submitLabel={editing ? "Update task" : "Create task"}
            onSubmit={saveTask}
            onCancel={() => { setEditing(null); setShowForm(false); }}
          />
        </section>
      )}

      {!loading && meta.totalPages > 1 && (
        <div className="pagination">
          <button className="secondary-button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button>
          <span>Page {meta.page} of {meta.totalPages}</span>
          <button className="secondary-button" disabled={page >= meta.totalPages} onClick={() => setPage((value) => value + 1)}>Next</button>
        </div>
      )}

      {loading ? (
        <div className="empty-state">Loading tasks…</div>
      ) : (
        <section className="panel">
          <TaskList
            tasks={tasks}
            onToggle={toggle}
            onEdit={(task) => { setEditing(task); setShowForm(true); }}
            onDelete={remove}
            onStageChange={changeStage}
            empty="No tasks match this view."
          />
        </section>
      )}
    </PageShell>
  );
}
