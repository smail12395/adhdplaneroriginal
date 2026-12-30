import { useNavigate } from "react-router-dom";
import {
  CalendarDays,
  Inbox,
  LayoutDashboard,
  ListTodo,
  Timer,
  UserRound,
  Wind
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

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><Wind size={19} /></div>
          <div><strong>daylight</strong><span>YOUR GENTLE PLANNER</span></div>
        </div>
        <div className="workspace-label">WORKSPACE</div>
        <nav className="nav-list">
          {navItems.map(([label, path, Icon]) => (
            <button
              key={label}
              className={`nav-item ${active === label ? "active" : ""}`}
              onClick={() => navigate(path)}
            >
              <Icon size={17} strokeWidth={1.8} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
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
