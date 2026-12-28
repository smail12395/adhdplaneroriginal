import { useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useAuthStore } from "./store/authStore.js";
import Dashboard from "./pages/Dashboard.jsx";
import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";
import Profile from "./pages/Profile.jsx";
import BrainDump from "./pages/BrainDump.jsx";
import Focus from "./pages/Focus.jsx";
import Tasks from "./pages/Tasks.jsx";
import DailyPlanner from "./pages/DailyPlanner.jsx";
import WeeklyPlanner from "./pages/WeeklyPlanner.jsx";
import { ToastHost } from "./components/ToastHost.jsx";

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

  // Restore any existing session (e.g. HttpOnly refresh cookie) on load.
  useEffect(() => {
    init();
  }, [init]);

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
      <ToastHost />
      <Routes>
        <Route path="/login" element={<GuestRoute><Login /></GuestRoute>} />
        <Route path="/register" element={<GuestRoute><Register /></GuestRoute>} />
        <Route path="/profile" element={<PrivateRoute><Profile /></PrivateRoute>} />
        <Route path="/brain-dump" element={<PrivateRoute><BrainDump /></PrivateRoute>} />
        <Route path="/focus" element={<PrivateRoute><Focus /></PrivateRoute>} />
        <Route path="/tasks" element={<PrivateRoute><Tasks /></PrivateRoute>} />
        <Route path="/planner/daily" element={<PrivateRoute><DailyPlanner /></PrivateRoute>} />
        <Route path="/planner/weekly" element={<PrivateRoute><WeeklyPlanner /></PrivateRoute>} />
        <Route path="/" element={<PrivateRoute><Dashboard /></PrivateRoute>} />
      </Routes>
    </BrowserRouter>
  );
}
