import { useNavigate } from "react-router-dom";
import { useState, useEffect } from "react";
import {
  CalendarDays,
  Inbox,
  LayoutDashboard,
  ListTodo,
  Menu,
  Timer,
  UserRound,
  Wind,
  X
} from "lucide-react";

const navItems = [
  ["Overview", "/", LayoutDashboard],
  ["Brain Dump", "/brain-dump", Inbox],
  ["Focus", "/focus", Timer],
  ["Tasks", "/tasks", ListTodo],
  ["Calendar", "/calendar", CalendarDays],
  ["Daily Planner", "/planner/daily", CalendarDays],
  ["Weekly Planner", "/planner/weekly", CalendarDays],
  ["Profile", "/profile", UserRound]
];

export function PageShell({ active, title, children }) {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth > 650);

  useEffect(() => {
    const onResize = () => {
      const desktop = window.innerWidth > 650;
      if (desktop) document.body.style.overflow = "";
      setSidebarOpen(desktop);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    if (window.innerWidth > 650 || !sidebarOpen) return undefined;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [sidebarOpen]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape") setSidebarOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const toggleSidebar = () => setSidebarOpen((prev) => !prev);

  return (
    <div className={`app-shell ${sidebarOpen ? "sidebar-open" : "sidebar-closed"}`}>
      <aside className={`sidebar ${sidebarOpen ? "open" : "closed"}`}>
        <div className="sidebar-header">
          <div className="brand">
            <div className="brand-mark"><Wind size={19} /></div>
            <div>
              <strong>daylight</strong><span>YOUR GENTLE PLANNER</span>
            </div>
          </div>
          <button
            className="sidebar-close"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
          >
            <X size={20} />
          </button>
        </div>
        <div className="workspace-label">WORKSPACE</div>
        <nav className="nav-list">
          {navItems.map(([label, path, Icon]) => (
            <button
              key={label}
              className={`nav-item ${active === label ? "active" : ""}`}
              onClick={() => {
                navigate(path);
                if (window.innerWidth <= 650) setSidebarOpen(false);
              }}
            >
              <Icon size={17} strokeWidth={1.8} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      </aside>
      {sidebarOpen && window.innerWidth <= 650 && (
        <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} />
      )}
      <main
        className="main-content"
        aria-hidden={window.innerWidth <= 650 && sidebarOpen || undefined}
      >
        <header className="topbar">
          <button
            className="sidebar-toggle"
            onClick={toggleSidebar}
            aria-label={sidebarOpen ? "Collapse navigation" : "Expand navigation"}
          >
            {sidebarOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
          <div className="topbar-center">
            <div className="breadcrumb">Workspace <span>/</span> {title}</div>
          </div>
          <div style={{ width: 40, flexShrink: 0 }} />
        </header>
        <div className="page-wrap">{children}</div>
      </main>
    </div>
  );
}
