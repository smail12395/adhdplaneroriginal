import { useEffect } from "react";
import { useAuthStore } from "../store/authStore.js";
import { api } from "../lib/api.js";
import { serverClock } from "../lib/serverClock.js";

export function ClockInitializer() {
  const userId = useAuthStore(state => state.user?._id);
  useEffect(() => {
    if (!userId) return;
    let lastAttempt = -Infinity;
    let active = true;
    async function sync() {
      if (document.visibilityState === "hidden" || performance.now() - lastAttempt < 300000) return;
      const sent = performance.now();
      lastAttempt = sent;
      try {
        const result = await api.getServerTime();
        if (active) serverClock.sample(result.timestamp, sent, performance.now());
      } catch {
        // The device clock remains available until a server sample succeeds.
      }
    }
    void sync();
    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      active = false;
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [userId]);
  return null;
}
