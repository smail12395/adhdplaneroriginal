import { create } from "zustand";
import {
  api,
  setAuthTokens,
  clearAuthTokens,
  getAccessToken
} from "../lib/api.js";
import { isValidTimeZone } from "@adhd-planner/core";
import { applyAppearance } from "../lib/appearance.js";

let initPromise = null;
const SESSION_MARKER_KEY = "adhd-planner-has-session";

function hasSessionMarker() {
  try {
    return localStorage.getItem(SESSION_MARKER_KEY) === "1";
  } catch {
    return false;
  }
}

function setSessionMarker() {
  try {
    localStorage.setItem(SESSION_MARKER_KEY, "1");
  } catch {
    // Local storage can be unavailable in restricted browser contexts.
  }
}

function clearSessionMarker() {
  try {
    localStorage.removeItem(SESSION_MARKER_KEY);
  } catch {
    // Local storage can be unavailable in restricted browser contexts.
  }
}

export const useAuthStore = create((set, get) => ({
  user: null,
  accessToken: getAccessToken(),
  isAuthenticated: false,
  isLoading: true,
  error: null,

  setSession: (user, at) => {
    setAuthTokens(at);
    setSessionMarker();
    set({
      user,
      accessToken: at,
      isAuthenticated: true,
      isLoading: false,
      error: null
    });
    applyAppearance(user.preferences);
  },

  setUser: (user) => {
    set({ user });
    applyAppearance(user.preferences);
  },

  clearSession: () => {
    clearAuthTokens();
    clearSessionMarker();
    set({
      user: null,
      accessToken: null,
      isAuthenticated: false,
      isLoading: false,
      error: null
    });
    applyAppearance({ theme: "light", accentColor: "#71886d", calmMode: false });
  },

  login: async (email, password) => {
    set({ isLoading: true, error: null });
    try {
      const data = await api.login(email, password);
      get().setSession(data.data.user, data.data.accessToken);
      return { ok: true };
    } catch (err) {
      set({ error: err.message, isLoading: false });
      return { ok: false, error: err.message };
    }
  },

  register: async (name, email, password) => {
    set({ isLoading: true, error: null });
    try {
      const data = await api.register(name, email, password);
      get().setSession(data.data.user, data.data.accessToken);
      return { ok: true };
    } catch (err) {
      set({ error: err.message, isLoading: false });
      return { ok: false, error: err.message };
    }
  },

  loginWithGoogle: async (idToken) => {
    set({ isLoading: true, error: null });
    try {
      const data = await api.googleLogin(idToken);
      get().setSession(data.data.user, data.data.accessToken);
      return { ok: true };
    } catch (err) {
      set({ error: err.message, isLoading: false });
      return { ok: false, error: err.message };
    }
  },

  logout: async () => {
    try {
      await api.logout();
    } catch {
      // Ignore logout errors; always clear local session.
    }
    get().clearSession();
  },

  refresh: async () => {
    try {
      const data = await api.refresh();
      get().setSession(data.data.user, data.data.accessToken);
      return true;
    } catch {
      get().clearSession();
      return false;
    }
  },

  syncTimezone: async () => {
    const user = get().user;
    if (!user || user.timeZoneMode !== "automatic") return false;

    let detected;
    try {
      detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      return false;
    }

    if (!isValidTimeZone(detected)) return false;
    const saved = user.timeZone || user.timezone;
    if (saved === detected) return true;

    try {
      const data = await api.updatePreferences({ detectedTimeZone: detected });
      get().setUser(data.data.user);
      return true;
    } catch (error) {
      set({ error: error.message });
      return false;
    }
  },

  // Attempt to restore a session (e.g. after a page reload or after the
  // browser is closed and reopened) using the HttpOnly refresh cookie. The
  // session marker avoids unnecessary refresh requests for guests who have
  // never signed in or have already signed out.
  init: async () => {
    if (get().accessToken) {
      set({ isLoading: false });
      return true;
    }

    if (
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("google") === "success"
    ) {
      setSessionMarker();
      window.history.replaceState({}, "", window.location.pathname);
    }

    if (!hasSessionMarker()) {
      get().clearSession();
      set({ isLoading: false });
      return false;
    }

    if (initPromise) return initPromise;

    set({ isLoading: true });

    const timeoutPromise = new Promise((resolve) => {
      setTimeout(() => resolve(false), 10_000);
    });

    initPromise = (async () => {
      try {
        return await Promise.race([get().refresh(), timeoutPromise]);
      } finally {
        initPromise = null;
        set({ isLoading: false });
      }
    })();

    return initPromise;
  }
}));
