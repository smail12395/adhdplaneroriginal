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
  const timeZone = user?.timeZone;
  const syncTimezone = useAuthStore(state => state.syncTimezone);
  useEffect(() => {
    let active = true;
    if (userId) {
      void (async () => {
        await syncTimezone();
        if (active) await initialize(userId, enabled, false, useAuthStore.getState().user?.timeZone);
      })();
    } else reset();
    return () => { active = false; };
  }, [userId, enabled, timeZone, syncTimezone, initialize, reset]);
  useEffect(() => {
    window.addEventListener("planner-tasks-changed", refresh);
    return () => window.removeEventListener("planner-tasks-changed", refresh);
  }, [refresh]);
  return null;
}
