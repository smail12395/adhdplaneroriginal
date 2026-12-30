import { useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useAuthStore } from "./store/authStore.js";
import { setOnUnauthenticated } from "./lib/api.js";
import { AuthErrorBoundary } from "./components/AuthErrorBoundary.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";
import Profile from "./pages/Profile.jsx";
import BrainDump from "./pages/BrainDump.jsx";
import Focus from "./pages/Focus.jsx";
import Tasks from "./pages/Tasks.jsx";
import Calendar from "./pages/Calendar.jsx";
import DailyPlanner from "./pages/DailyPlanner.jsx";
import WeeklyPlanner from "./pages/WeeklyPlanner.jsx";
import { ToastHost } from "./components/ToastHost.jsx";

function ResponsiveDesign() {
  return (
    <style>{`
      .app-shell, .main-content, .page-wrap, .panel,
      .content-grid > *, .planner-grid > *, .focus-grid > * {
        min-width: 0;
      }
      .page-wrap { width: 100%; box-sizing: border-box; }
      .sidebar { overflow-y: auto; }
      .nav-item { transition: background .18s ease, color .18s ease; }
      .panel, .stat-card { overflow-wrap: anywhere; }
      .panel-heading, .planning-toolbar, .minutes-heading {
        gap: 12px;
      }
      .task-copy, .suggestion > div { min-width: 0; }
      .auth-page {
        box-sizing: border-box;
        padding: 24px 16px;
        background: radial-gradient(ellipse at 15% 10%, #dce9d9, transparent 45%),
          radial-gradient(ellipse at 90% 90%, #f3e5d4, transparent 42%), #f7f7f4;
      }
      .auth-card {
        max-width: 440px;
        border-radius: 24px;
        padding: clamp(22px, 5vw, 38px);
        box-shadow: 0 18px 60px rgba(65, 76, 54, .10);
      }
      .auth-header h1 { letter-spacing: -.04em; }
      :root[data-theme="dark"] .auth-page { background: #222620; }
      .primary-button, .secondary-button, .choice, .nav-item {
        touch-action: manipulation;
      }
      @media (min-width: 1600px) {
        .page-wrap { max-width: 1500px; }
      }
      @media (min-width: 651px) and (max-width: 1100px) {
        .app-shell { grid-template-columns: 190px minmax(0, 1fr); }
        .sidebar { padding-left: 12px; padding-right: 12px; }
        .page-wrap { padding-left: 24px; padding-right: 24px; }
        .panel { padding: 18px; }
        .stat-card { padding: 15px; }
      }
      @media (max-width: 650px) {
        .app-shell { display: block; }
        .sidebar {
          position: relative;
          height: auto;
          padding: 14px 0 0;
          border-right: 0;
          border-bottom: 1px solid rgba(110, 120, 100, .18);
        }
        .sidebar .brand { padding: 0 16px 12px; }
        .sidebar .nav-list {
          display: flex;
          flex-wrap: nowrap;
          gap: 6px;
          overflow-x: auto;
          padding: 0 16px 10px;
          scrollbar-width: thin;
        }
        .sidebar .nav-item { flex: 0 0 auto; min-height: 40px; }
        .topbar { height: auto; min-height: 48px; gap: 8px; }
        .top-actions { gap: 8px; }
        .page-wrap { padding: 20px 14px 36px; }
        .welcome-row h1 { font-size: clamp(30px, 8vw, 42px); }
        .stat-grid, .content-grid, .focus-grid, .planner-grid,
        .profile-grid, .top-three { grid-template-columns: minmax(0, 1fr); }
        .stat-card:first-child { grid-column: auto; }
        .stat-card { min-height: auto; }
        .panel-heading, .planning-toolbar, .planning-card,
        .success-action, .task-composer { flex-wrap: wrap; }
        .task-composer .input, .task-composer input { min-width: 0; flex: 1 1 160px; }
        .week-grid { grid-template-columns: minmax(0, 1fr); overflow: visible; }
        .week-day { min-width: 0; }
        .week-task strong, .week-day-heading strong { font-size: 14px; }
        .week-task small, .week-day-heading span { font-size: 12px; }
        .dialog, .task-dialog, .confirm-dialog {
          max-width: calc(100vw - 28px);
          max-height: 85vh;
          overflow-y: auto;
        }
        .bottom-note { align-items: flex-start; }
      }
      @media (prefers-reduced-motion: reduce) {
        .nav-item { transition: none; }
      }
    `}</style>
  );
}

function GuestRoute({ children }) {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const isLoading = useAuthStore((state) => state.isLoading);
  // While the session is being restored (e.g. silent refresh after reload),
  // render nothing to avoid flashing the wrong page.
  if (isLoading) return null;
  return isAuthenticated ? <Navigate to="/" replace /> : children;
}

function PrivateRoute({ children }) {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const isLoading = useAuthStore((state) => state.isLoading);
  if (isLoading) return null;
  return !isAuthenticated ? <Navigate to="/login" replace /> : children;
}

export default function App() {
  const init = useAuthStore((state) => state.init);
  const syncTimezone = useAuthStore((state) => state.syncTimezone);
  const clearSession = useAuthStore((state) => state.clearSession);

  // Restore any existing session (e.g. HttpOnly refresh cookie) on load.
  useEffect(() => {
    void init().catch(() => {
      // init() always resolves internally, but guard against any unexpected
      // rejection so it never becomes an unhandled promise rejection.
      clearSession();
    });
  }, [init, clearSession]);

  // A protected request that cannot be authenticated (expired/revoked refresh
  // cookie, or refresh endpoint itself failing) clears the local session and
  // sends the user back to login.
  useEffect(() => {
    setOnUnauthenticated(() => {
      clearSession();
      window.location.href = "/login";
    });
  }, [clearSession]);

  useEffect(() => {
    const sync = () => {
      void syncTimezone();
    };
    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [syncTimezone]);

  return (
    <BrowserRouter>
      <ResponsiveDesign />
      <ToastHost />
      <AuthErrorBoundary>
        <Routes>
          <Route path="/login" element={<GuestRoute><Login /></GuestRoute>} />
          <Route path="/register" element={<GuestRoute><Register /></GuestRoute>} />
          <Route path="/profile" element={<PrivateRoute><Profile /></PrivateRoute>} />
          <Route path="/brain-dump" element={<PrivateRoute><BrainDump /></PrivateRoute>} />
          <Route path="/focus" element={<PrivateRoute><Focus /></PrivateRoute>} />
          <Route path="/tasks" element={<PrivateRoute><Tasks /></PrivateRoute>} />
          <Route path="/calendar" element={<PrivateRoute><Calendar /></PrivateRoute>} />
          <Route path="/planner/daily" element={<PrivateRoute><DailyPlanner /></PrivateRoute>} />
          <Route path="/planner/weekly" element={<PrivateRoute><WeeklyPlanner /></PrivateRoute>} />
          <Route path="/" element={<PrivateRoute><Dashboard /></PrivateRoute>} />
        </Routes>
      </AuthErrorBoundary>
    </BrowserRouter>
  );
}
