import { useEffect, useRef, useState } from "react";
import { Bell, Check, Clock } from "lucide-react";
import { api } from "../lib/api.js";
import { useAuthStore } from "../store/authStore.js";
import { useNotificationStore } from "../store/notificationStore.js";
import "./notifications.css";

function formatTime(value, user) {
  const date = new Date(value);
  try {
    return date.toLocaleString(user?.locale || undefined, {
      timeZone: user?.timeZone || user?.timezone || undefined,
      hour12: user?.timeFormat === "12h"
    });
  } catch {
    return date.toLocaleString();
  }
}

export function NotificationBell() {
  const { count, error: syncError, refresh, initialize } = useNotificationStore();
  const user = useAuthStore(state => state.user);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [pending, setPending] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [more, setMore] = useState(false);
  const [readRetry, setReadRetry] = useState(0);
  const root = useRef(null);
  const button = useRef(null);
  const generation = useRef(0);
  const reading = useRef(false);

  async function load(append = false) {
    const current = ++generation.current;
    setLoading(true);
    setError("");
    try {
      const result = await api.getNotifications();
      if (current !== generation.current) return;
      setItems(previous => append ? [...previous, ...result.data] : result.data);
      setPending(result.data.map(item => item._id));
      setMore(result.meta.hasMore);
    } catch (err) {
      if (current === generation.current) setError(err.message || "Could not load notifications.");
    } finally {
      if (current === generation.current) setLoading(false);
    }
  }

  function close() {
    generation.current++;
    setOpen(false);
    setLoading(false);
    setPending([]);
  }

  useEffect(() => {
    if (!open) return;
    function outside(event) {
      if (!root.current?.contains(event.target)) close();
    }
    function keydown(event) {
      if (event.key === "Escape") { close(); button.current?.focus(); }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", keydown);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", keydown);
    };
  }, [open]);

  useEffect(() => {
    if (!open || !pending.length || reading.current) return;
    reading.current = true;
    const ids = pending;
    api.readNotifications(ids).then(() => {
      setPending(previous => previous === ids ? [] : previous);
      setError("");
      void refresh();
    }).catch(err => setError(err.message || "Could not mark notifications as read."))
      .finally(() => { reading.current = false; });
  }, [open, pending, readRetry, refresh]);

  function toggle() {
    if (open) return close();
    setItems([]);
    setPending([]);
    setMore(false);
    setOpen(true);
    void load();
  }

  function retrySync() {
    void initialize(user?._id || user?.id, user?.preferences?.notifications !== false, true);
  }

  return <div className="notification-bell" ref={root}>
    <button ref={button} type="button" className="notification-trigger" onClick={toggle}
      aria-label={`Notifications${count ? `, ${count} unread` : ""}`} aria-expanded={open} aria-controls="notification-panel">
      <Bell size={20} aria-hidden="true" />
      {count > 0 && <span className="notification-dot" />}
    </button>
    {open && <section className="notification-panel" id="notification-panel" aria-label="Notifications">
      <div className="notification-heading"><strong>Notifications</strong><span>Today’s reminders</span></div>
      {loading && <p className="notification-empty" role="status">Loading notifications…</p>}
      {(error || syncError) && <div className="notification-error" role="alert">
        <span>{error || syncError}</span>
        <button type="button" onClick={() => {
          if (error && pending.length) { setError(""); setReadRetry(n => n + 1); }
          else if (error) void load(items.length > 0);
          else retrySync();
        }}>Try again</button>
      </div>}
      {!loading && !error && !syncError && !items.length &&
        <div className="notification-empty"><Check size={22} aria-hidden="true" /><strong>You’re all caught up!</strong></div>}
      <div className="notification-list">
        {items.map(item => <article className="notification-item" key={item._id}>
          <strong>{item.taskInfo?.title || item.title}</strong>
          <p>{item.message}</p>
          {item.taskInfo?.priority && <small>{item.taskInfo.priority} priority</small>}
          {item.taskInfo?.scheduledStart && <small>Scheduled {formatTime(item.taskInfo.scheduledStart, user)}</small>}
          <time dateTime={item.createdAt}><Clock size={13} aria-hidden="true" /> {formatTime(item.createdAt, user)}</time>
        </article>)}
      </div>
      {more && !pending.length && <button className="notification-more" type="button" disabled={loading} onClick={() => void load(true)}>Load more</button>}
    </section>}
  </div>;
}
