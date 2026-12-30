const API_BASE = (import.meta.env?.VITE_API_BASE_URL ?? "").replace(/\/+$/, "");

// Tokens live in module memory (not localStorage) so they are not trivially
// readable by third-party scripts. The browser also receives an HttpOnly
// refresh cookie; native clients read the refresh token from the response body.
let accessToken = null;
let refreshToken = null;
let refreshPromise = null;
let googleConfigPromise = null;
let requestSequence = 0;
let onUnauthenticated = null;

/**
 * Register a handler (typically in the app root) that runs when an API
 * request cannot be authenticated and the session cannot be restored. The
 * handler should clear frontend auth state and redirect to the login page.
 */
export function setOnUnauthenticated(handler) {
  onUnauthenticated = handler;
}

function signalUnauthenticated() {
  clearAuthTokens();
  if (typeof onUnauthenticated === "function") {
    onUnauthenticated();
  }
}

export class ApiError extends Error {
  constructor(message, { status, details, requestId, code } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details || [];
    this.requestId = requestId;
    this.code = code;
  }
}

export function setAuthTokens(at, rt) {
  accessToken = at;
  refreshToken = rt;
}

export function getAccessToken() {
  return accessToken;
}

export function clearAuthTokens() {
  accessToken = null;
  refreshToken = null;
}

function getCsrfToken() {
  if (typeof document === "undefined") return "";
  const match = document.cookie.match(/(?:^|;\s*)csrfToken=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : "";
}

async function parseResponse(response) {
  if (response.status === 204) return null;
  return response.json();
}

async function fetchWithDiagnostics(url, options, endpoint, requestId) {
  try {
    return await fetch(url, options);
  } catch (error) {
    console.error("[API]", {
      endpoint,
      status: 0,
      requestId,
      message: "Network request failed"
    });
    throw new ApiError("Network request failed", {
      status: 0,
      requestId,
      code: "NETWORK_ERROR"
    });
  }
}

async function request(path, options = {}) {
  requestSequence += 1;
  const csrfToken = getCsrfToken();
  const requestId = `web-${Date.now()}-${requestSequence}`;
  const headers = {
    "Content-Type": "application/json",
    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    ...(csrfToken ? { "X-CSRF-Token": csrfToken } : {}),
    "X-Request-ID": requestId,
    ...options.headers
  };

  let response = await fetchWithDiagnostics(`${API_BASE}/api/v1${path}`, {
    headers,
    credentials: "include",
    ...options
  }, path, requestId);

  // Automatic access-token refresh on 401 (refresh endpoint is exempt).
  if (
    response.status === 401 &&
    accessToken &&
    !path.includes("/auth/refresh")
  ) {
    try {
      const newToken = await refreshAccessToken();
      headers.Authorization = `Bearer ${newToken}`;
      response = await fetchWithDiagnostics(`${API_BASE}/api/v1${path}`, {
        headers,
        credentials: "include",
        ...options
      }, path, requestId);
    } catch (refreshError) {
      signalUnauthenticated();
      throw refreshError;
    }
  }

  if (!response.ok) {
    if (response.status === 401) {
      signalUnauthenticated();
    }
    const body = await response.json().catch(() => ({}));
    const error = new ApiError(
      body.error ?? `Request failed (${response.status})`,
      {
        status: response.status,
        details: body.details,
        requestId: response.headers.get("x-request-id") || requestId,
        code: body.code
      }
    );
    console.error("[API]", {
      endpoint: path,
      status: response.status,
      requestId: error.requestId,
      code: error.code,
      message: error.message,
      details: error.details
    });
    throw error;
  }

  const result = await parseResponse(response);
  if (typeof window !== "undefined" && /^\/tasks(?:\/|$)/.test(path) && options.method && options.method !== "GET") {
    window.dispatchEvent(new Event("planner-tasks-changed"));
  }
  return result;
}

async function refreshAccessToken() {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      const csrfToken = getCsrfToken();
      const refreshRequestId = `web-${Date.now()}-${requestSequence + 1}`;
      const response = await fetchWithDiagnostics(`${API_BASE}/api/v1/auth/refresh`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(csrfToken ? { "X-CSRF-Token": csrfToken } : {}),
          "X-Request-ID": refreshRequestId
        },
        credentials: "include"
      }, "/auth/refresh", refreshRequestId);
      if (!response.ok) throw new Error("Refresh failed");
      const data = await response.json();
      setAuthTokens(data.data.accessToken, data.data.refreshToken);
      return data.data.accessToken;
    } catch {
      clearAuthTokens();
      signalUnauthenticated();
      throw new Error("Refresh failed");
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

function queryString(query = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== "") {
      params.set(key, String(value));
    }
  }
  const result = params.toString();
  return result ? `?${result}` : "";
}

export const api = {
  getServerTime: () => request("/health"),
  syncNotifications: () => request("/notifications/sync-daily", { method: "POST" }),
  getNotifications: (limit = 30) => request(`/notifications${queryString({ limit })}`),
  getUnreadCount: () => request("/notifications/unread-count"),
  readNotifications: ids => request("/notifications/read", {
    method: "PATCH", body: JSON.stringify({ ids })
  }),
  setNotificationPreference: notifications => request("/notifications/preferences", {
    method: "PATCH", body: JSON.stringify({ notifications })
  }),
  getFocusSessions: (limit = 20) => request(`/focus-sessions${queryString({ limit })}`),
  createFocusSession: (session) => request("/focus-sessions", {
    method: "POST",
    body: JSON.stringify(session)
  }),
  getTaskSuggestions: (context = {}) => request(`/tasks/suggestions${queryString(context)}`),
  getDashboard: () => request("/dashboard"),
  getTasks: (query = {}) => request(`/tasks${queryString(query)}`),
  getTask: (id) => request(`/tasks/${id}`),
  createTask: (task) =>
    request("/tasks", {
      method: "POST",
      body: JSON.stringify(task)
    }),
  updateTask: (id, patch) =>
    request(`/tasks/${id}`, {
      method: "PATCH",
      body: JSON.stringify(patch)
    }),
  deleteTask: (id) => request(`/tasks/${id}`, { method: "DELETE" }),
  deleteAllTasks: () => request("/tasks", { method: "DELETE" }),
  skipTask: (id) =>
    request(`/tasks/${id}/skip`, {
      method: "POST"
    }),
  rescheduleTask: (id, patch) =>
    request(`/tasks/${id}/reschedule`, {
      method: "POST",
      body: JSON.stringify(patch)
    }),
  generateRecurring: (range) =>
    request("/tasks/recurring/generate", {
      method: "POST",
      body: JSON.stringify(range)
    }),
  getTaskCategories: () => request("/tasks/categories"),
  getInbox: (query = {}) => request(`/inbox${queryString(query)}`),
  createInbox: (item) =>
    request("/inbox", {
      method: "POST",
      body: JSON.stringify(item)
    }),
  updateInbox: (id, patch) =>
    request(`/inbox/${id}`, {
      method: "PATCH",
      body: JSON.stringify(patch)
    }),
  deleteInbox: (id) => request(`/inbox/${id}`, { method: "DELETE" }),
  convertInbox: (id, patch = {}) =>
    request(`/inbox/${id}/convert`, {
      method: "POST",
      body: JSON.stringify(patch)
    }),
  getTimeBlocks: (from, to) =>
    request(`/time-blocks${queryString({ from, to })}`),
  createTimeBlock: (block) =>
    request("/time-blocks", {
      method: "POST",
      body: JSON.stringify(block)
    }),
  updateTimeBlock: (id, patch) =>
    request(`/time-blocks/${id}`, {
      method: "PATCH",
      body: JSON.stringify(patch)
    }),
  deleteTimeBlock: (id) =>
    request(`/time-blocks/${id}`, { method: "DELETE" }),
  login: (email, password) =>
    request("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password })
    }),
  register: (name, email, password) =>
    request("/auth/register", {
      method: "POST",
      body: JSON.stringify({ name, email, password })
    }),
  googleLogin: (idToken) =>
    request("/auth/google", {
      method: "POST",
      body: JSON.stringify({ idToken })
    }),
  getGoogleConfig: () => {
    if (!googleConfigPromise) {
      googleConfigPromise = request("/auth/google/config").catch((error) => {
        googleConfigPromise = null;
        throw error;
      });
    }
    return googleConfigPromise;
  },
  googleStartUrl: () => `${API_BASE}/api/v1/auth/google/start`,
  getProfile: () => request("/users/me"),
  updateProfile: (patch) =>
    request("/users/me", {
      method: "PATCH",
      body: JSON.stringify(patch)
    }),
  updatePreferences: (patch) =>
    request("/users/me/preferences", {
      method: "PATCH",
      body: JSON.stringify(patch)
    }),
  changePassword: (currentPassword, newPassword) =>
    request("/users/me/password", {
      method: "PATCH",
      body: JSON.stringify({ currentPassword, newPassword })
    }),
  deleteAccount: () =>
    request("/users/me", {
      method: "DELETE"
    }),
  logoutAll: () =>
    request("/auth/logout-all", {
      method: "POST"
    }),
  getPlannerToday: (date) =>
    request(`/planner/today${queryString(date ? { date } : {})}`),
  getPlannerWeek: (date) =>
    request(`/planner/week${queryString(date ? { date } : {})}`),
  getPlannerRecovery: (date) =>
    request(`/planner/recovery${queryString(date ? { date } : {})}`),
  me: () => request("/auth/me"),
  logout: () => request("/auth/logout", { method: "POST" }),
  refresh: () => request("/auth/refresh", { method: "POST" })
};
