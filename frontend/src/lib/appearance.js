const FALLBACK_ACCENT = "#71886d";
let systemThemeListener = null;

function hexToRgb(hex) {
  const normalized = hex.replace("#", "");
  const value = Number.parseInt(normalized, 16);
  return {
    r: (value >> 16) & 255,
    g: (value >> 8) & 255,
    b: value & 255
  };
}

function contrastColor(hex) {
  const { r, g, b } = hexToRgb(hex);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? "#1f241f" : "#ffffff";
}

function applyTheme(theme) {
  const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.dataset.theme =
    theme === "system" ? (systemDark ? "dark" : "light") : theme;
}

export function applyAppearance(preferences = {}) {
  const accent = preferences.accentColor || FALLBACK_ACCENT;
  const { r, g, b } = hexToRgb(accent);
  const root = document.documentElement;
  root.style.setProperty("--accent", accent);
  root.style.setProperty("--accent-rgb", `${r}, ${g}, ${b}`);
  root.style.setProperty("--accent-soft", `rgba(${r}, ${g}, ${b}, 0.13)`);
  root.style.setProperty("--accent-contrast", contrastColor(accent));
  root.dataset.calm = preferences.calmMode ? "true" : "false";

  const theme = preferences.theme || "system";
  applyTheme(theme);
  if (systemThemeListener) {
    window.matchMedia("(prefers-color-scheme: dark)").removeEventListener(
      "change",
      systemThemeListener
    );
    systemThemeListener = null;
  }
  if (theme === "system") {
    systemThemeListener = () => applyTheme("system");
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener(
      "change",
      systemThemeListener
    );
  }
}
