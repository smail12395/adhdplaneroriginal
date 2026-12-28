import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Pencil, Plus, Trash2 } from "lucide-react";
import { PageShell } from "../components/PageShell.jsx";
import { api } from "../lib/api.js";
import { notify } from "../lib/toast.js";

export default function BrainDump() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [title, setTitle] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [editing, setEditing] = useState(null);
  const [converting, setConverting] = useState(null);
  const [conversionForm, setConversionForm] = useState({});
  const [convertedTask, setConvertedTask] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const result = await api.getInbox({ search, status });
      setItems(result.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [search, status]);

  async function capture(event) {
    event.preventDefault();
    if (!title.trim()) return;
    try {
      await api.createInbox({ title });
      setTitle("");
      setNotice("Captured.");
      notify("Thought captured.");
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  function beginEdit(item) {
    setEditing(item._id);
    setEditForm({
      title: item.title,
      notes: item.notes || "",
      priority: item.priority,
      category: item.category || "",
      estimatedMinutes: item.estimatedMinutes || ""
    });
  }

  async function saveEdit(event) {
    event.preventDefault();
    try {
      await api.updateInbox(editing, {
        ...editForm,
        estimatedMinutes: editForm.estimatedMinutes
          ? Number(editForm.estimatedMinutes)
          : null
      });
      setEditing(null);
      setNotice("Inbox item updated.");
      notify("Inbox item updated.");
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function remove(item) {
    if (!window.confirm("Delete this inbox item?")) return;
    try {
      await api.deleteInbox(item._id);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  function beginConvert(item) {
    setConverting(item);
    setConversionForm({
      title: item.title,
      description: item.notes || "",
      priority: item.priority,
      category: item.category || "",
      energyRequired: "medium",
      estimatedMinutes: item.estimatedMinutes || "",
      dueDate: item.dueDate
        ? new Date(item.dueDate).toISOString().slice(0, 16)
        : ""
    });
  }

  async function confirmConvert(event) {
    event.preventDefault();
    try {
      const result = await api.convertInbox(converting._id, {
        title: conversionForm.title,
        description: conversionForm.description,
        priority: conversionForm.priority,
        energyRequired: conversionForm.energyRequired,
        category: conversionForm.category || undefined,
        estimatedMinutes: conversionForm.estimatedMinutes
          ? Number(conversionForm.estimatedMinutes)
          : null,
        dueDate: conversionForm.dueDate
          ? new Date(conversionForm.dueDate).toISOString()
          : null
      });
      setConvertedTask(result.data);
      setNotice("Converted to a task.");
      notify("Converted to a task.");
      setConverting(null);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <PageShell active="Brain Dump" title="Brain Dump">
      <section className="welcome-row planning-heading">
        <div>
          <div className="eyebrow">CAPTURE WITHOUT ORGANIZING</div>
          <h1>Brain Dump</h1>
          <p>Write it down now. Decide what it means later.</p>
        </div>
      </section>

      {error && <div className="notice error">{error}</div>}
      {notice && <div className="notice">{notice}</div>}

      <form className="quick-capture" onSubmit={capture}>
        <input
          autoFocus
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="What's on your mind?"
        />
        <button className="primary-button" type="submit"><Plus size={16} /> Capture</button>
      </form>

      <div className="planning-toolbar">
        <input className="input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search inbox" />
        <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All items</option>
          <option value="inbox">Unprocessed</option>
          <option value="processed">Processed</option>
        </select>
      </div>

      {loading ? (
        <div className="empty-state">Loading inbox…</div>
      ) : items.length === 0 ? (
        <div className="empty-state">Your mind is clear. Capture a thought whenever you need to.</div>
      ) : (
        <div className="planning-list">
          {items.map((item) => (
            <div className="planning-card" key={item._id}>
              {editing === item._id ? (
                <form className="task-form" onSubmit={saveEdit}>
                  <input className="input" value={editForm.title} onChange={(e) => setEditForm({ ...editForm, title: e.target.value })} />
                  <textarea className="input" rows="3" value={editForm.notes} onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })} />
                  <select className="input" value={editForm.priority} onChange={(e) => setEditForm({ ...editForm, priority: e.target.value })}>
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                  <input className="input" value={editForm.category} onChange={(e) => setEditForm({ ...editForm, category: e.target.value })} placeholder="Category" />
                  <input className="input" type="number" min="1" max="1440" value={editForm.estimatedMinutes} onChange={(e) => setEditForm({ ...editForm, estimatedMinutes: e.target.value })} placeholder="Estimated minutes" />
                  <div className="form-actions">
                    <button type="button" className="secondary-button" onClick={() => setEditing(null)}>Cancel</button>
                    <button type="submit" className="primary-button">Save</button>
                  </div>
                </form>
              ) : (
                <>
                  <div>
                    <strong>{item.title}</strong>
                    <p>{item.notes || "No notes yet."}</p>
                    <small>{item.priority} · {item.category || "General"} · {item.estimatedMinutes ?? "Flexible"} min</small>
                  </div>
                  <div className="card-actions">
                    {item.status !== "processed" && (
                      <button className="text-button" onClick={() => beginConvert(item)}>
                        Convert <ArrowRight size={15} />
                      </button>
                    )}

                    <button className="icon-button" onClick={() => beginEdit(item)} aria-label="Edit"><Pencil size={15} /></button>
                    <button className="icon-button" onClick={() => remove(item)} aria-label="Delete"><Trash2 size={15} /></button>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      )}

      {convertedTask && (
        <div className="success-action">
          <span>Task created successfully.</span>
          <button className="text-button" onClick={() => navigate("/tasks")}>
            Open Tasks
          </button>
        </div>
      )}

      {converting && (
        <div className="confirm-backdrop" role="presentation">
          <form className="confirm-dialog conversion-dialog" onSubmit={confirmConvert}>
            <h2>Convert to a task</h2>
            <p>Review the details. This will not schedule the task for today.</p>
            <label className="field-label">TITLE</label>
            <input className="input" required value={conversionForm.title} onChange={(e) => setConversionForm({ ...conversionForm, title: e.target.value })} />
            <label className="field-label">DESCRIPTION</label>
            <textarea className="input" rows="3" value={conversionForm.description} onChange={(e) => setConversionForm({ ...conversionForm, description: e.target.value })} />
            <div className="form-grid">
              <div>
                <label className="field-label">PRIORITY</label>
                <select className="input" value={conversionForm.priority} onChange={(e) => setConversionForm({ ...conversionForm, priority: e.target.value })}>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </div>
              <div>
                <label className="field-label">ESTIMATED MINUTES</label>
                <input className="input" type="number" min="1" max="1440" value={conversionForm.estimatedMinutes} onChange={(e) => setConversionForm({ ...conversionForm, estimatedMinutes: e.target.value })} />
              </div>
            </div>
            <label className="field-label">ENERGY NEEDED</label>
            <select className="input" value={conversionForm.energyRequired} onChange={e => setConversionForm({ ...conversionForm, energyRequired: e.target.value })}>
              <option value="low">Low · light effort</option>
              <option value="medium">Medium · steady effort</option>
              <option value="high">High · deep work</option>
            </select>
            <label className="field-label">CATEGORY</label>
            <input className="input" value={conversionForm.category} onChange={(e) => setConversionForm({ ...conversionForm, category: e.target.value })} />
            <label className="field-label">DUE DATE</label>
            <input className="input" type="datetime-local" value={conversionForm.dueDate} onChange={(e) => setConversionForm({ ...conversionForm, dueDate: e.target.value })} />
            <div className="form-actions">
              <button type="button" className="secondary-button" onClick={() => setConverting(null)}>Cancel</button>
              <button type="submit" className="primary-button">Create task</button>
            </div>
          </form>
        </div>
      )}
    </PageShell>
  );
}
