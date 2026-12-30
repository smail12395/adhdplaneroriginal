import { useEffect, useRef, useState } from "react";
import "./tasks-responsive.css";
import { Plus, Search } from "lucide-react";
import { PageShell } from "../components/PageShell.jsx";
import { TaskForm } from "../components/TaskForm.jsx";
import { TaskList } from "../components/TaskList.jsx";
import { api } from "../lib/api.js";
import { notify } from "../lib/toast.js";
import { DeleteAllTasks } from "../components/DeleteAllTasks.jsx";

function TaskDialog({ initial, onSubmit, onClose }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => { if (dialog.open) dialog.close(); };
  }, []);
  return <dialog ref={ref} className="tasks-dialog" onCancel={onClose}
    onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="tasks-dialog-content">
      <h2>{initial ? "Edit task" : "Create task"}</h2>
      <TaskForm initial={initial || {}} submitLabel={initial ? "Update task" : "Create task"}
        onSubmit={onSubmit} onCancel={onClose} />
    </div>
  </dialog>;
}

const STATUS_VALUE = {
  all: undefined,
  inbox: "inbox",
  "next-up": "todo",
  "in-progress": "in-progress",
  completed: "completed",
  someday: "archived"
};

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
  const [categories, setCategories] = useState([]);
  const [categoriesLoaded, setCategoriesLoaded] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(() => window.matchMedia("(min-width: 768px)").matches);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const result = await api.getTasks({
        search,
        status: STATUS_VALUE[stage],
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

  async function loadCategories() {
    try {
      const result = await api.getTaskCategories();
      setCategories(result.data || []);
    } catch {
      // Categories are optional; the filter still works with a free value.
    } finally {
      setCategoriesLoaded(true);
    }
  }

  useEffect(() => {
    load();
    loadCategories();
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
      <div className="tasks-page">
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

      <div className="task-toolbar">
        <div style={{ position: "relative", flex: 1, minWidth: 200 }}>
          <Search size={13} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "#92958a" }} />
          <input
            className="input"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="Search title or description"
            style={{ paddingLeft: 32, minWidth: 0, flex: 1 }}
          />
        </div>
        <details className="task-filter-details" open={filtersOpen}
          onToggle={e => setFiltersOpen(e.currentTarget.open)}>
          <summary>Filter and sort</summary>
          <div className="task-filter-grid">
        <select
          className="input"
          value={priority}
          aria-label="Priority"
          onChange={(e) => { setPriority(e.target.value); setPage(1); }}
          style={{ minWidth: 110 }}
        >
          <option value="">All priorities</option>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
        </select>
        <select
          className="input"
          value={category}
          aria-label="Category"
          onChange={(e) => { setCategory(e.target.value); setPage(1); }}
          style={{ minWidth: 150 }}
          disabled={!categoriesLoaded}
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <input
          className="input"
          type="date"
          value={dueFrom}
          aria-label="Due from"
          onChange={(e) => { setDueFrom(e.target.value); setPage(1); }}
          style={{ minWidth: 130 }}
        />
        <input
          className="input"
          type="date"
          value={dueTo}
          aria-label="Due through"
          onChange={(e) => { setDueTo(e.target.value); setPage(1); }}
          style={{ minWidth: 130 }}
        />
        <select
          className="input"
          value={sort}
          aria-label="Sort by"
          onChange={(e) => { setSort(e.target.value); setPage(1); }}
          style={{ minWidth: 150 }}
        >
          <option value="updatedAt">Recently updated</option>
          <option value="dueDate">Due date</option>
          <option value="priority">Priority</option>
        </select>
          </div>
        </details>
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
            onClick={() => { setStage(value); setPage(1); }}
          >
            {label}
          </button>
        ))}
      </div>

      {showForm && <TaskDialog key={editing?._id || "new"} initial={editing} onSubmit={saveTask}
        onClose={() => { setEditing(null); setShowForm(false); }} />}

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
            empty={meta.total === 0 ? "No tasks match your filters." : "No tasks match this view."}
          />
        </section>
      )}
      <DeleteAllTasks onDeleted={() => { setTasks([]); setPage(1); load(); loadCategories(); }} />
      </div>
    </PageShell>
  );
}
