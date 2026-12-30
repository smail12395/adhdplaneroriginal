import { useNavigate } from "react-router-dom";
import { useState } from "react";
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
  const [sidebarOpen, setSidebarOpen] = useState(window.innerWidth > 650);

  const toggleSidebar = () => setSidebarOpen((prev) => !prev);

  return (
    <div className={`app-shell ${sidebarOpen ? "sidebar-open" : "sidebar-closed"}`}>
      <button
        className="sidebar-toggle"
        onClick={toggleSidebar}
        aria-label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
      >
        {sidebarOpen ? <X size={16} /> : <Menu size={16} />}
      </button>
      <aside className={`sidebar ${sidebarOpen ? "" : "collapsed"}`}>
        <div className="brand">
          <div className="brand-mark"><Wind size={19} /></div>
          {sidebarOpen && (
            <div>
              <strong>daylight</strong><span>YOUR GENTLE PLANNER</span>
            </div>
          )}
        </div>
        {sidebarOpen && (
          <>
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
          </>
        )}
      </aside>
      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb">Workspace <span>/</span> {title}</div>
        </header>
        <div className="page-wrap">{children}</div>
      </main>
    </div>
  );
}
