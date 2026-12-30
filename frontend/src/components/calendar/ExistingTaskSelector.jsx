import { useState, useEffect } from "react";
import { Search, Slash, List, ChevronRight, X } from "lucide-react";
import { api } from "../../lib/api.js";
import { notify } from "../../lib/toast.js";

export function ExistingTaskSelector({
  open,
  dateKey,
  minutes,
  timeZone,
  onAdd,
  onClose
}) {
  const [tasks, setTasks] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [selected, setSelected] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!open) { setSelected([]); setSearch(""); setCategoryFilter(""); return; }
    setLoading(true);
    Promise.all([
      api.getTasks({ limit: 200 }),
      api.getTaskCategories()
    ])
      .then(([taskRes, catRes]) => {
        const all = taskRes.data || [];
        setTasks(
          all.filter(
            (t) =>
              t.status !== "completed" &&
              t.status !== "archived" &&
              !(t.scheduledStart && t.scheduledEnd)
          )
        );
        setCategories(catRes.data || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [open]);

  const filtered = tasks.filter((task) => {
    const matchSearch =
      !search ||
      task.title.toLowerCase().includes(search.toLowerCase()) ||
      (task.description || "").toLowerCase().includes(search.toLowerCase());
    const matchCat = !categoryFilter || task.category === categoryFilter;
    return matchSearch && matchCat;
  });

  const isSelected = (id) => selected.includes(id);
  const toggle = (id) =>
    setSelected((current) =>
      current.includes(id) ? current.filter((x) => x !== id) : [...current, id]
    );

  if (!open) return null;

  const selectedCount = selected.length;

  return (
    <div className="confirm-backdrop" role="presentation" onClick={onClose}>
      <div
        className="confirm-dialog task-dialog"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: 560, maxHeight: "88vh", display: "flex", flexDirection: "column" }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
          <div style={{ width: 34, height: 34, borderRadius: 9, background: "var(--accent-soft)", color: "var(--accent)", display: "grid", placeItems: "center" }}>
            <List size={16} />
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: 20, fontFamily: "'Playfair Display', serif", fontWeight: 500 }}>
              Add existing task
            </h2>
              <p style={{ margin: 0, fontSize: 10, color: "#92958a" }}>
                Select tasks to schedule on {dateKey}. Tasks already scheduled with both start and end times are hidden.
              </p>
          </div>
          <button type="button" className="icon-button" onClick={onClose} style={{ marginLeft: "auto", padding: 4 }}>
            <X size={18} stroke="#777d70" />
          </button>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 160px", gap: 10, marginBottom: 12 }}>
          <div style={{ position: "relative" }}>
            <Search size={13} style={{ position: "absolute", left: 9, top: "50%", transform: "translateY(-50%)", color: "#92958a" }} />
            <input
              className="input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by title or description"
              style={{ paddingLeft: 32 }}
            />
          </div>
          <select
            className="input"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            style={{ fontSize: 11 }}
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <div
          style={{ flex: 1, overflowY: "auto", border: "1px solid #eeeee8", borderRadius: 10, background: "#fff" }}
        >
          {loading ? (
            <div style={{ padding: 24, color: "#92958a", fontSize: 10, textAlign: "center" }}>Loading tasks…</div>
          ) : filtered.length === 0 ? (
            <div style={{ padding: 24, color: "#92958a", fontSize: 10, textAlign: "center" }}>No matching tasks.</div>
          ) : (
            <div style={{ display: "grid", gap: 0, borderTop: "1px solid #eeeee8" }}>
              {filtered.map((task) => {
                const already = Boolean(task.scheduledStart && task.scheduledEnd);
                const sel = isSelected(task._id);
                return (
                  <label
                    key={task._id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 9,
                      padding: 9,
                      borderBottom: "1px solid #f0f0eb",
                      cursor: sel || already ? "default" : "pointer",
                      background: sel ? "rgba(var(--accent-rgb), 0.08)" : "#fff"
                    }}
                  >
                      <input
                      type="checkbox"
                      checked={sel && !already}
                      disabled={already}
                      onChange={() => !already && toggle(task._id)}
                    />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: 10.5, fontWeight: 700, color: "#34372f", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }} title={task.title}>
                        {task.title}
                      </div>
                      <div style={{ fontSize: 8.5, color: "#92958a", marginTop: 2, display: "flex", gap: 8, alignItems: "center" }}>
                        {task.category ? (
                          <span
                            style={{
                              fontSize: 7.5,
                              padding: "1px 5px",
                              borderRadius: 9,
                              background: "var(--accent-soft)",
                              color: "var(--accent)",
                              fontWeight: 700
                            }}
                          >
                            {task.category}
                          </span>
                        ) : null}
                        <span>{task.estimatedMinutes != null ? `${task.estimatedMinutes} min` : "Flexible"}</span>
                        {already && (
                          <span style={{ fontSize: 7.5, color: "#92958a" }}>· Already scheduled</span>
                                                    )}
                      </div>
                    </div>
                    {sel && (
                      <div style={{ color: "var(--accent)", fontWeight: 700, fontSize: 12 }}>
                        <ChevronRight size={14} />
                      </div>
                    )}
                  </label>
                );
              })}
            </div>
          )}
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 12, paddingTop: 10, borderTop: "1px solid #eeeee8" }}>
          <button type="button" className="secondary-button" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="primary-button"
            disabled={selectedCount === 0}
            onClick={() => onAdd(selected.map(id => tasks.find(t => t._id === id)).filter(Boolean))}
          >
            Add {selectedCount} task{selectedCount > 1 ? "s" : ""}
          </button>
        </div>
      </div>
    </div>
  );
}
