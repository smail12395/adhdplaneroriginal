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
const SESSION_HINT_KEY = "adhd-planner-session";

function hasSessionHint() {
  try {
    return sessionStorage.getItem(SESSION_HINT_KEY) === "1";
  } catch {
    return false;
  }
}

function setSessionHint() {
  try {
    sessionStorage.setItem(SESSION_HINT_KEY, "1");
  } catch {
    // Session storage can be unavailable in restricted browser contexts.
  }
}

function clearSessionHint() {
  try {
    sessionStorage.removeItem(SESSION_HINT_KEY);
  } catch {
    // Session storage can be unavailable in restricted browser contexts.
  }
}

export const useAuthStore = create((set, get) => ({
  user: null,
  accessToken: getAccessToken(),
  refreshToken: null,
  isAuthenticated: false,
  isLoading: true,
  error: null,

  setSession: (user, at, rt) => {
    setAuthTokens(at, rt);
    setSessionHint();
    set({
      user,
      accessToken: at,
      refreshToken: rt,
      isAuthenticated: true,
      isLoading: false,
      error: null
    });
    applyAppearance(user.preferences);
    void get().syncTimezone();
  },

  setUser: (user) => {
    set({ user });
    applyAppearance(user.preferences);
  },

  clearSession: () => {
    clearAuthTokens();
    clearSessionHint();
    set({
      user: null,
      accessToken: null,
      refreshToken: null,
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
      get().setSession(
        data.data.user,
        data.data.accessToken,
        data.data.refreshToken
      );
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
      get().setSession(
        data.data.user,
        data.data.accessToken,
        data.data.refreshToken
      );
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
      get().setSession(
        data.data.user,
        data.data.accessToken,
        data.data.refreshToken
      );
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
      get().setSession(
        data.data.user,
        data.data.accessToken,
        data.data.refreshToken
      );
      return true;
    } catch {
      get().clearSession();
      return false;
    }
  },

  syncTimezone: async () => {
    const user = get().user;
    if (!user) return false;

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
      const data = await api.updatePreferences({ timeZone: detected });
      get().setUser(data.data.user);
      return true;
    } catch (error) {
      set({ error: error.message });
      return false;
    }
  },

  // Attempt to restore a session (e.g. after a page reload) using the
  // HttpOnly refresh cookie. Falls back to unauthenticated state.
  init: async () => {
    if (get().accessToken) {
      set({ isLoading: false });
      return true;
    }

    if (
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("google") === "success"
    ) {
      setSessionHint();
      window.history.replaceState({}, "", window.location.pathname);
    }

    if (!hasSessionHint()) {
      get().clearSession();
      return false;
    }

    if (initPromise) return initPromise;

    set({ isLoading: true });
    initPromise = (async () => {
      try {
        return await get().refresh();
      } finally {
        initPromise = null;
        set({ isLoading: false });
      }
    })();

    return initPromise;
  }
}));