import { useRef, useState, useEffect } from "react";
import { Trash2 } from "lucide-react";
import { api } from "../lib/api.js";
import { notify } from "../lib/toast.js";

export function DeleteAllTasks({ onDeleted }) {
  const dialog = useRef(null);
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (open) dialog.current?.showModal();
    else { dialog.current?.close(); setConfirmation(""); setError(""); }
  }, [open]);
  async function remove() {
    if (confirmation !== "DELETE" || busy) return;
    setBusy(true);
    try {
      const result = await api.deleteAllTasks();
      onDeleted();
      notify(`Deleted ${result.data.deletedCount} tasks.`);
      setOpen(false);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  return <section className="delete-tasks-area">
    <button className="delete-tasks-button" onClick={() => setOpen(true)}><Trash2 size={16} /> Delete all your tasks</button>
    <dialog ref={dialog} className="tasks-dialog" onCancel={e => { if (busy) e.preventDefault(); else setOpen(false); }}>
      <div className="tasks-dialog-content">
        <h2>Delete all your tasks?</h2>
        <p>This permanently deletes every task in your account, including scheduled and completed tasks.</p>
        <label className="field-label" htmlFor="delete-tasks-confirm">Type DELETE to confirm</label>
        <input id="delete-tasks-confirm" className="input" value={confirmation} onChange={e => setConfirmation(e.target.value)} />
        {error && <p role="alert">{error}</p>}
        <div className="form-actions">
          <button className="secondary-button" disabled={busy} onClick={() => setOpen(false)}>Cancel</button>
          <button className="delete-tasks-button" disabled={busy || confirmation !== "DELETE"} onClick={remove}>Delete all tasks</button>
        </div>
      </div>
    </dialog>
  </section>;
}
