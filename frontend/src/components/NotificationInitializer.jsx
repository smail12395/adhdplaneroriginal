import { useEffect } from "react";
import { useAuthStore } from "../store/authStore.js";
import { useNotificationStore } from "../store/notificationStore.js";

export function NotificationInitializer() {
  const user = useAuthStore(state => state.user);
  const initialize = useNotificationStore(state => state.initialize);
  const reset = useNotificationStore(state => state.reset);
  const refresh = useNotificationStore(state => state.refresh);
  const userId = user?._id || user?.id;
  const enabled = user?.preferences?.notifications !== false;
  useEffect(() => {
    if (userId) void initialize(userId, enabled);
    else reset();
  }, [userId, enabled, initialize, reset]);
  useEffect(() => {
    window.addEventListener("planner-tasks-changed", refresh);
    return () => window.removeEventListener("planner-tasks-changed", refresh);
  }, [refresh]);
  return null;
}
