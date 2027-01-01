import { PageShell } from "../components/PageShell.jsx";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Bell,
  CalendarDays,
  Inbox,
  ListTodo,
  LogOut,
  Palette,
  Settings,
  Trash2,
  UserRound,
  Wind
} from "lucide-react";
import { api } from "../lib/api.js";
import { useAuthStore } from "../store/authStore.js";
import { applyAppearance } from "../lib/appearance.js";
import { ProfileAvatar } from "../components/ProfileAvatar.jsx";
import { isValidTimeZone } from "@adhd-planner/core";

const FALLBACK_TIMEZONES = [
  "Africa/Casablanca",
  "America/New_York",
  "Europe/London",
  "UTC"
];

function getTimeZones() {
  try {
    return Intl.supportedValuesOf("timeZone");
  } catch {
    return FALLBACK_TIMEZONES;
  }
}

const ACCENT_OPTIONS = [
  "#71886d",
  "#6d7f9c",
  "#8c6d9c",
  "#b06f64",
  "#9b7a48"
];

export default function Profile() {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const setUser = useAuthStore((state) => state.setUser);
  const clearSession = useAuthStore((state) => state.clearSession);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [passwords, setPasswords] = useState({
    currentPassword: "",
    newPassword: ""
  });
  const [form, setForm] = useState({
    name: "",
    avatar: "",
    timeZone: "UTC",
    timeZoneMode: "manual",
    locale: "en-US",
    timeFormat: "24h",
    preferences: {
      theme: "light",
      accentColor: "#71886d",
      calmMode: false,
      notifications: true,
      preferredEnergy: "medium",
      firstDayOfWeek: 1,
      defaultPlanningPreferences: {
        defaultMinutes: 25,
        defaultEnergy: "medium"
      },
      suggestionPreferences: {
        energyLevel: "medium",
        availableTime: 30
      }
    }
  });

  const timeZones = useMemo(() => {
    const values = getTimeZones();
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return [...new Set([detected, ...values])].filter(Boolean);
  }, []);

  useEffect(() => {
    let active = true;
    api.getProfile()
      .then((result) => {
        if (!active) return;
        const profile = result.data.user;
        setUser(profile);
        setForm({
          name: profile.name || "",
          avatar: profile.avatar || "",
          timeZone: profile.timeZone || profile.timezone || "UTC",
          timeZoneMode: profile.timeZoneMode || "manual",
          locale: profile.locale || "en-US",
          timeFormat: profile.timeFormat || "24h",
          preferences: {
            theme: profile.preferences?.theme || "light",
            accentColor: profile.preferences?.accentColor || "#71886d",
            calmMode: profile.preferences?.calmMode ?? false,
            notifications: profile.preferences?.notifications ?? true,
            preferredEnergy: profile.preferences?.preferredEnergy || "medium",
            firstDayOfWeek: profile.preferences?.firstDayOfWeek ?? 1,
            defaultPlanningPreferences: {
              defaultMinutes:
                profile.preferences?.defaultPlanningPreferences?.defaultMinutes ?? 25,
              defaultEnergy:
                profile.preferences?.defaultPlanningPreferences?.defaultEnergy || "medium"
            },
            suggestionPreferences: {
              energyLevel:
                profile.preferences?.suggestionPreferences?.energyLevel
                || profile.preferences?.preferredEnergy
                || "medium",
              availableTime:
                profile.preferences?.suggestionPreferences?.availableTime
                || profile.preferences?.defaultPlanningPreferences?.defaultMinutes
                || 30
            }
          }
        });
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [setUser]);

  useEffect(() => {
    applyAppearance(form.preferences);
  }, [form.preferences.theme, form.preferences.accentColor, form.preferences.calmMode]);

  function updatePreference(key, value) {
    setForm((current) => ({
      ...current,
      preferences: { ...current.preferences, [key]: value }
    }));
  }

  async function saveProfile(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const result = await api.updateProfile({
        name: form.name,
        avatar: form.avatar || null,
        timeZone: form.timeZone,
        timeZoneMode: form.timeZoneMode,
        locale: form.locale,
        timeFormat: form.timeFormat,
        preferences: form.preferences
      });
      setUser(result.data.user);
      setNotice("Profile updated.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function changePassword(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api.changePassword(
        passwords.currentPassword,
        passwords.newPassword
      );
      setPasswords({ currentPassword: "", newPassword: "" });
      setNotice("Password updated.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function logout() {
    try {
      await api.logout();
    } catch (err) {
      setError(err.message);
      return;
    }
    clearSession();
    navigate("/login", { replace: true });
  }

  async function logoutAll() {
    try {
      await api.logoutAll();
    } catch (err) {
      setError(err.message);
      return;
    }
    clearSession();
    navigate("/login", { replace: true });
  }

  async function deleteAccount() {
    setSaving(true);
    setError("");
    try {
      await api.deleteAccount();
      clearSession();
      navigate("/login", { replace: true });
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="profile-loading">Loading profileâ€¦</div>;
  }

  return (
    <PageShell title="Profile" headerActions={<button className="text-button" onClick={logout}><LogOut size={16} /> Logout</button>}>
          <section className="profile-heading">
            <div>
              <div className="eyebrow">YOUR ACCOUNT & PREFERENCES</div>
              <h1>Profile & settings</h1>
              <p>Keep your planner comfortable and aligned with your routine.</p>
            </div>
          </section>

          {error && <div className="notice error">{error}</div>}
          {notice && <div className="notice">{notice}</div>}

          <form className="profile-grid" onSubmit={saveProfile}>
            <section className="panel profile-card">
              <div className="panel-heading">
                <div><div className="eyebrow">PERSONAL INFORMATION</div><h2>Your details</h2></div>
              </div>
              <div className="profile-avatar-row">
                <ProfileAvatar key={form.avatar} name={form.name} src={form.avatar} />
                <div>
                  <label className="field-label">PROFILE IMAGE URL</label>
                  <input className="input" value={form.avatar} onChange={(e) => setForm({ ...form, avatar: e.target.value })} />
                </div>
              </div>
              <label className="field-label">FULL NAME</label>
              <input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <label className="field-label">EMAIL</label>
              <input className="input" value={user?.email || ""} disabled />
              <small>Created {user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : "â€”"}</small>
              <div className="provider-status">
                <span>Google account</span>
                <strong>{user?.authProviders?.includes("google") ? "Connected" : "Not connected"}</strong>
              </div>
            </section>

            <section className="panel profile-card">
              <div className="panel-heading">
                <div><div className="eyebrow">TIME & LANGUAGE</div><h2>Local preferences</h2></div>
              </div>
              <label className="field-label">TIMEZONE</label>
              <select className="input" aria-label="Timezone mode" value={form.timeZoneMode} onChange={(e) => {
                const mode = e.target.value;
                const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
                setForm({ ...form, timeZoneMode: mode, timeZone: mode === "automatic" && isValidTimeZone(detected) ? detected : form.timeZone });
              }}>
                <option value="automatic">Automatic · follow this device</option>
                <option value="manual">Manual · keep selected timezone</option>
              </select>
              <select className="input" aria-label="Timezone" value={form.timeZone} disabled={form.timeZoneMode === "automatic"}
                onChange={(e) => setForm({ ...form, timeZone: e.target.value })}>
                {[...new Set([form.timeZone, ...timeZones, "UTC"])].map((zone) => <option key={zone} value={zone}>{zone}</option>)}
              </select>
              <small>Automatic mode follows the device timezone. Manual mode stays fixed while traveling.</small>
              <label className="field-label">LANGUAGE / LOCALE</label>
              <input className="input" value={form.locale} onChange={(e) => setForm({ ...form, locale: e.target.value })} />
              <label className="field-label">TIME FORMAT</label>
              <select className="input" value={form.timeFormat} onChange={(e) => setForm({ ...form, timeFormat: e.target.value })}>
                <option value="12h">12-hour</option>
                <option value="24h">24-hour</option>
              </select>
              <label className="field-label">FIRST DAY OF WEEK</label>
              <select className="input" value={form.preferences.firstDayOfWeek} onChange={(e) => updatePreference("firstDayOfWeek", Number(e.target.value))}>
                <option value={1}>Monday</option>
                <option value={0}>Sunday</option>
                <option value={6}>Saturday</option>
              </select>
            </section>

            <section className="panel profile-card">
              <div className="panel-heading">
                <div><div className="eyebrow">APPEARANCE</div><h2>Make it comfortable</h2></div>
                <Palette size={18} />
              </div>
              <label className="field-label">THEME</label>
              <select className="input" value={form.preferences.theme} onChange={(e) => updatePreference("theme", e.target.value)}>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
                <option value="system">System</option>
              </select>
              <label className="field-label">ACCENT COLOR</label>
              <div className="accent-options">
                {ACCENT_OPTIONS.map((color) => (
                  <button
                    type="button"
                    key={color}
                    className={`accent-swatch ${form.preferences.accentColor === color ? "selected" : ""}`}
                    style={{ background: color }}
                    aria-label={`Use accent ${color}`}
                    onClick={() => updatePreference("accentColor", color)}
                  />
                ))}
              </div>
              <input className="input color-input" type="color" value={form.preferences.accentColor} onChange={(e) => updatePreference("accentColor", e.target.value)} />
              <small>Choose the color used for buttons, selections, and highlights.</small>
              <label className="field-label">PREFERRED ENERGY</label>
              <select className="input" value={form.preferences.suggestionPreferences.energyLevel} onChange={(e) => updatePreference("suggestionPreferences", { ...form.preferences.suggestionPreferences, energyLevel: e.target.value })}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
              <small>Used by your Overview suggestions when you open it.</small>
              <label className="toggle-row">
                <span>Notifications</span>
                <input
                  type="checkbox"
                  checked={form.preferences.notifications}
                  onChange={(e) => updatePreference("notifications", e.target.checked)}
                />
              </label>
              <label className="toggle-row">
                <span>Calm Mode</span>
                <input
                  type="checkbox"
                  checked={form.preferences.calmMode}
                  onChange={(e) => updatePreference("calmMode", e.target.checked)}
                />
              </label>
              <label className="field-label">DEFAULT AVAILABLE TIME (MINUTES)</label>
              <input className="input" type="number" min="5" max="1440" value={form.preferences.suggestionPreferences.availableTime} onChange={(e) => updatePreference("suggestionPreferences", { ...form.preferences.suggestionPreferences, availableTime: Number(e.target.value) })} />
              <small>The time your Overview suggestions should fit.</small>
              <label className="field-label">DEFAULT DAILY ENERGY</label>
              <select className="input" value={form.preferences.defaultPlanningPreferences.defaultEnergy} onChange={(e) => updatePreference("defaultPlanningPreferences", { ...form.preferences.defaultPlanningPreferences, defaultEnergy: e.target.value })}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </section>

            <div className="profile-save-row">
              <button className="primary-button" type="submit" disabled={saving}>
                {saving ? "Savingâ€¦" : "Save profile"}
              </button>
            </div>
          </form>

          {user?.hasPassword && (
            <form className="panel profile-card password-card" onSubmit={changePassword}>
              <div className="panel-heading"><div><div className="eyebrow">SECURITY</div><h2>Change password</h2></div></div>
              <label className="field-label">CURRENT PASSWORD</label>
              <input className="input" type="password" value={passwords.currentPassword} onChange={(e) => setPasswords({ ...passwords, currentPassword: e.target.value })} />
              <label className="field-label">NEW PASSWORD</label>
              <input className="input" type="password" value={passwords.newPassword} onChange={(e) => setPasswords({ ...passwords, newPassword: e.target.value })} />
              <button className="primary-button" type="submit" disabled={saving}>Update password</button>
            </form>
          )}

          <section className="panel profile-card account-card">
            <div className="panel-heading"><div><div className="eyebrow">ACCOUNT</div><h2>Session & account management</h2></div></div>
            <button className="secondary-button" onClick={logoutAll}><Bell size={16} /> Logout from all sessions</button>
            <button className="danger-button" onClick={() => setConfirmDelete(true)}><Trash2 size={16} /> Delete account</button>
          </section>

          {confirmDelete && (
            <div className="confirm-backdrop" role="presentation">
              <div className="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="delete-title">
                <h2 id="delete-title">Delete your account?</h2>
                <p>This permanently removes your profile and tasks. This cannot be undone.</p>
                <div>
                  <button className="secondary-button" onClick={() => setConfirmDelete(false)}>Cancel</button>
                  <button className="danger-button" onClick={deleteAccount}>Delete account</button>
                </div>
              </div>
            </div>
          )}
    </PageShell>
  );
}
