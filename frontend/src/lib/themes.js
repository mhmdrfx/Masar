// Swatches for the theme picker and the native window. The colours themselves
// live in style.css; keep the two in step.
export const THEMES = {
  charcoal: { scheme: "dark", bg: "#171716", panel: "#1f1f1d", accent: "#dc8f5c" },
  paper: { scheme: "light", bg: "#f7f5f0", panel: "#fdfcf9", accent: "#0f5f6b" },
  contrast: { scheme: "dark", bg: "#000000", panel: "#000000", accent: "#7fdcff" },
};

export const THEME_CHOICES = ["charcoal", "paper", "contrast", "system"];

// Values saved by version 1.0 and the URL parameters used by scripts/capture.cjs.
const OLD_NAMES = { dark: "charcoal", light: "paper" };

export const normalizeTheme = (value) => {
  const v = OLD_NAMES[value] || value;
  return THEME_CHOICES.includes(v) ? v : "charcoal";
};

// The report theme: a fixed one, or "app" to follow the app.
export const REPORT_THEME_CHOICES = ["app", ...Object.keys(THEMES)];

export const normalizeReportTheme = (value) => (REPORT_THEME_CHOICES.includes(value) ? value : "app");

export const hexToRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
