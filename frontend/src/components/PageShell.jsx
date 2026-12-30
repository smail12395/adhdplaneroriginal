import { useEffect, useRef, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { CalendarDays, Inbox, LayoutDashboard, ListTodo, Timer, UserRound, Wind, Menu, X, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import "./navigation.css";
import { NotificationBell } from "./NotificationBell.jsx";

const destinations = [
  ["/", "Overview", LayoutDashboard],
  ["/brain-dump", "Brain Dump", Inbox],
  ["/focus", "Focus", Timer],
  ["/tasks", "Tasks", ListTodo],
  ["/calendar", "Calendar", CalendarDays],
  ["/planner/daily", "Daily Planner", CalendarDays],
  ["/planner/weekly", "Weekly Planner", CalendarDays],
  ["/profile", "Profile", UserRound]
];

function Brand({ compact = false }) {
  return <div className="workspace-brand">
    <span className="workspace-mark"><Wind size={22} aria-hidden="true" /></span>
    {!compact && <span className="workspace-brand-copy"><strong>daylight</strong><small>YOUR GENTLE PLANNER</small></span>}
  </div>;
}

export function PageShell({ title, children, headerActions }) {
  const location = useLocation();
  const [mobile, setMobile] = useState(() => window.matchMedia("(max-width: 767px)").matches);
  const [compact, setCompact] = useState(() => {
    try {
      const saved = localStorage.getItem("workspace-nav-compact");
      return saved === null ? window.matchMedia("(max-width: 1023px)").matches : saved === "true";
    } catch { return false; }
  });
  const [drawer, setDrawer] = useState(false);
  const menuRef = useRef(null);
  const closeRef = useRef(null);
  const drawerRef = useRef(null);

  useEffect(() => {
    const query = window.matchMedia("(max-width: 767px)");
    const change = () => { setMobile(query.matches); setDrawer(false); };
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);
  useEffect(() => { setDrawer(false); }, [location.key]);
  useEffect(() => {
    if (!mobile || !drawer) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    function keydown(e) {
      if (e.key === "Escape") { e.preventDefault(); setDrawer(false); }
      if (e.key === "Tab") {
        const items = [...(drawerRef.current?.querySelectorAll("button, a[href]") || [])];
        if (!items.length) return;
        if (e.shiftKey && document.activeElement === items[0]) { e.preventDefault(); items.at(-1).focus(); }
        else if (!e.shiftKey && document.activeElement === items.at(-1)) { e.preventDefault(); items[0].focus(); }
      }
    }
    document.addEventListener("keydown", keydown);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", keydown);
      menuRef.current?.focus();
    };
  }, [mobile, drawer]);

  function toggleCompact() {
    setCompact(value => {
      try { localStorage.setItem("workspace-nav-compact", String(!value)); } catch { /* storage unavailable */ }
      return !value;
    });
  }
  const collapsed = !mobile && compact;
  const nav = <nav className="workspace-links" aria-label="Workspace">
    {destinations.map(([path, label, Icon]) =>
      <NavLink key={path} to={path} end={path === "/"} className={({isActive}) => `workspace-link${isActive ? " current" : ""}`}
        aria-label={label} title={collapsed ? label : undefined} onClick={() => setDrawer(false)}>
        <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
        <span className="workspace-link-label">{label}</span>
        {collapsed && <span className="workspace-tooltip" aria-hidden="true">{label}</span>}
      </NavLink>)}
  </nav>;

  return <div className={`app-shell workspace-layout${collapsed ? " nav-compact" : ""}`}>
    {!mobile && <aside className="workspace-sidebar">
      <div className="workspace-sidebar-head">
        <Brand compact={collapsed} />
        <button className="workspace-toggle" onClick={toggleCompact} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!collapsed}>
          {collapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
        </button>
      </div>
      {!collapsed && <div className="workspace-caption">WORKSPACE</div>}
      {nav}
    </aside>}
    {mobile && <div className={`workspace-overlay${drawer ? " is-open" : ""}`} aria-hidden={!drawer}
      inert={!drawer ? "" : undefined} onClick={() => setDrawer(false)}>
      <aside ref={drawerRef} className="workspace-drawer" role="dialog" aria-modal="true" aria-label="Navigation" onClick={e => e.stopPropagation()}>
        <div className="workspace-drawer-head"><Brand />
          <button ref={closeRef} className="workspace-toggle" onClick={() => setDrawer(false)} aria-label="Close navigation"><X size={22} /></button>
        </div>
        <div className="workspace-caption">WORKSPACE</div>
        {nav}
      </aside>
    </div>}
    <main className="main-content workspace-main" inert={mobile && drawer ? "" : undefined}>
      <header className="workspace-topbar">
        {mobile && <>
          <button ref={menuRef} className="workspace-toggle" onClick={() => setDrawer(true)} aria-label="Open navigation" aria-expanded={drawer}><Menu size={22} /></button>
          <Brand />
        </>}
        <div className="workspace-breadcrumb"><span>Workspace / </span>{title}</div>
        <NotificationBell />
        {headerActions && <div className="workspace-actions">{headerActions}</div>}
      </header>
      <div className="page-wrap">{children}</div>
    </main>
  </div>;
}
