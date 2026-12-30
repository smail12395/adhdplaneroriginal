import { create } from "zustand";
import { api } from "../lib/api.js";

let activeKey = null;
let initialization = null;

export const useNotificationStore = create((set, get) => ({
  count: 0,
  error: null,
  reset: () => {
    activeKey = null;
    initialization = null;
    set({ count: 0, error: null });
  },
  refresh: async () => {
    const key = activeKey;
    if (!key) return;
    try {
      const result = await api.getUnreadCount();
      if (activeKey === key) set({ count: result.data.count, error: null });
    } catch (error) {
      if (activeKey === key) set({ error: error.message });
    }
  },
  initialize: (userId, enabled, force = false, timeZone = "") => {
    const key = `${userId}:${enabled}:${timeZone}`;
    if (!force && activeKey === key && initialization) return initialization;
    activeKey = key;
    set({ count: 0, error: null });
    initialization = (async () => {
      try {
        if (enabled) await api.syncNotifications();
        if (activeKey === key) await get().refresh();
      } catch (error) {
        if (activeKey === key) set({ error: error.message });
      }
    })();
    return initialization;
  }
}));
