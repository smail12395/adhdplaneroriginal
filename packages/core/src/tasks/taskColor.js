export const TASK_COLOR_PATTERN = /^#[0-9a-f]{6}$/i;
const legacyPalette = ["#c5d9ed", "#dfcbed", "#f1cfad", "#c6dfc5", "#efd0d7", "#d3d7ef"];

function hexToHsl(hex) {
  const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = rgb, max = Math.max(...rgb), min = Math.min(...rgb);
  const delta = max - min, l = (max + min) / 2;
  if (!delta) return [0, 0, l];
  const h = max === r ? ((g - b) / delta) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  return [(h * 60 + 360) % 360, delta / (1 - Math.abs(2 * l - 1)), l];
}

function hslToHex(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
  const rgb = h < 60 ? [c,x,0] : h < 120 ? [x,c,0] : h < 180 ? [0,c,x] :
    h < 240 ? [0,x,c] : h < 300 ? [x,0,c] : [c,0,x];
  return "#" + rgb.map(v => Math.round((v + m) * 255).toString(16).padStart(2, "0")).join("");
}

export function randomTaskColor(random = Math.random) {
  return hslToHex(random() * 360, 0.45 + random() * 0.15, 0.79 + random() * 0.05);
}

export function taskColor(task = {}) {
  if (typeof task.color === "string" && TASK_COLOR_PATTERN.test(task.color)) return task.color.toLowerCase();
  const id = String(task._id || task.id || task.title || "");
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return legacyPalette[hash % legacyPalette.length];
}

export function taskPaint(task, dark = false) {
  const base = taskColor(task);
  const [h, s, l] = hexToHsl(base);
  // Keep custom picker colors comfortable and leave room for a visible edge.
  const saturation = Math.min(s, dark ? 0.5 : 0.65);
  const lightness = dark ? 0.36 : Math.min(0.88, Math.max(0.30, l));
  const background = !dark && saturation === s && lightness === l
    ? base : hslToHex(h, saturation, lightness);
  const edge = hslToHex(h, saturation, Math.max(0, lightness - (dark ? 0.12 : 0.22)));
  const channels = [1, 3, 5].map(i => parseInt(background.slice(i, i + 2), 16) / 255)
    .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const luminance = channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  return { background, edge, text: luminance > 0.179 ? "#000000" : "#ffffff" };
}
