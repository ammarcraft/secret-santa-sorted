export type ThemeId =
  | "crimson-frost"
  | "midnight-chalet"
  | "evergreen-pine"
  | "glacier-frost";

export interface ThemePreset {
  id: ThemeId;
  name: string;
  swatch: string;
  canvasBg: string;
  orb1: string;
  orb2: string;
  orb3: string;
  orb4: string;
  glassRgb: string;
  glassAlpha: number;
  blurPx: number;
  glassBorder: string;
  glassHighlight: string;
  ctaFrom: string;
  ctaTo: string;
  ctaShadow: string;
  accentHex: string;
  secondaryAccentHex: string;
  statusActive: string;
  statusWaiting: string;
  statusConflict: string;
  textPrimary: string;
  textSecondary: string;
  snowCapsEnabled: boolean;
  snowColor: string;
}

/**
 * Central theme configuration overrides.
 * Edit these global defaults (or individual preset tokens below) to adjust
 * blur, glass opacity, snow-caps, or highlight accents across all components.
 */
export const GLOBAL_THEME_DEFAULTS = {
  defaultTheme: "crimson-frost" as ThemeId,
  blurPx: 20,
  glassAlpha: 0.08,
  snowCapsEnabled: true,
  accentHex: "#F59E0B",
};

export const THEME_PRESETS: Record<ThemeId, ThemePreset> = {
  "crimson-frost": {
    id: "crimson-frost",
    name: "Crimson Frost",
    swatch: "#DC2626",
    canvasBg: "#1A0508",
    orb1: "rgba(185, 28, 28, 0.56)",
    orb2: "rgba(225, 29, 72, 0.44)",
    orb3: "rgba(217, 119, 6, 0.34)",
    orb4: "rgba(20, 83, 45, 0.36)",
    glassRgb: "255, 240, 242",
    glassAlpha: GLOBAL_THEME_DEFAULTS.glassAlpha,
    blurPx: GLOBAL_THEME_DEFAULTS.blurPx,
    glassBorder: "rgba(255, 241, 242, 0.22)",
    glassHighlight: "rgba(255, 255, 255, 0.24)",
    ctaFrom: "#DC2626",
    ctaTo: "#991B1B",
    ctaShadow: "rgba(220, 38, 38, 0.42)",
    accentHex: GLOBAL_THEME_DEFAULTS.accentHex,
    secondaryAccentHex: "#FB7185",
    statusActive: "#059669",
    statusWaiting: "#F59E0B",
    statusConflict: "#E11D48",
    textPrimary: "#FFFFFF",
    textSecondary: "#FFE4E6",
    snowCapsEnabled: GLOBAL_THEME_DEFAULTS.snowCapsEnabled,
    snowColor: "rgba(255, 245, 247, 0.92)",
  },
  "midnight-chalet": {
    id: "midnight-chalet",
    name: "Midnight Chalet",
    swatch: "#38BDF8",
    canvasBg: "#080D18",
    orb1: "rgba(3, 105, 161, 0.52)",
    orb2: "rgba(30, 58, 138, 0.52)",
    orb3: "rgba(217, 119, 6, 0.34)",
    orb4: "rgba(56, 189, 248, 0.28)",
    glassRgb: "226, 232, 240",
    glassAlpha: GLOBAL_THEME_DEFAULTS.glassAlpha,
    blurPx: GLOBAL_THEME_DEFAULTS.blurPx,
    glassBorder: "rgba(226, 232, 240, 0.20)",
    glassHighlight: "rgba(255, 255, 255, 0.20)",
    ctaFrom: "#F59E0B",
    ctaTo: "#B45309",
    ctaShadow: "rgba(245, 158, 11, 0.38)",
    accentHex: "#F59E0B",
    secondaryAccentHex: "#38BDF8",
    statusActive: "#059669",
    statusWaiting: "#F59E0B",
    statusConflict: "#E11D48",
    textPrimary: "#FFFFFF",
    textSecondary: "#CBD5E1",
    snowCapsEnabled: GLOBAL_THEME_DEFAULTS.snowCapsEnabled,
    snowColor: "rgba(224, 242, 254, 0.92)",
  },
  "evergreen-pine": {
    id: "evergreen-pine",
    name: "Evergreen Pine",
    swatch: "#10B981",
    canvasBg: "#07140E",
    orb1: "rgba(5, 150, 105, 0.50)",
    orb2: "rgba(13, 148, 136, 0.42)",
    orb3: "rgba(217, 119, 6, 0.34)",
    orb4: "rgba(159, 18, 57, 0.30)",
    glassRgb: "236, 253, 245",
    glassAlpha: GLOBAL_THEME_DEFAULTS.glassAlpha,
    blurPx: GLOBAL_THEME_DEFAULTS.blurPx,
    glassBorder: "rgba(236, 253, 245, 0.20)",
    glassHighlight: "rgba(255, 255, 255, 0.22)",
    ctaFrom: "#FB7185",
    ctaTo: "#BE123C",
    ctaShadow: "rgba(251, 113, 133, 0.38)",
    accentHex: "#FBBF24",
    secondaryAccentHex: "#FB7185",
    statusActive: "#10B981",
    statusWaiting: "#FBBF24",
    statusConflict: "#FB7185",
    textPrimary: "#FFFFFF",
    textSecondary: "#D1FAE5",
    snowCapsEnabled: GLOBAL_THEME_DEFAULTS.snowCapsEnabled,
    snowColor: "rgba(240, 253, 244, 0.92)",
  },
  "glacier-frost": {
    id: "glacier-frost",
    name: "Glacier Frost",
    swatch: "#22D3EE",
    canvasBg: "#0B1026",
    orb1: "rgba(8, 145, 178, 0.48)",
    orb2: "rgba(67, 56, 202, 0.50)",
    orb3: "rgba(34, 211, 238, 0.32)",
    orb4: "rgba(148, 163, 184, 0.24)",
    glassRgb: "226, 232, 240",
    glassAlpha: GLOBAL_THEME_DEFAULTS.glassAlpha,
    blurPx: GLOBAL_THEME_DEFAULTS.blurPx,
    glassBorder: "rgba(226, 232, 240, 0.24)",
    glassHighlight: "rgba(255, 255, 255, 0.26)",
    ctaFrom: "#06B6D4",
    ctaTo: "#1D4ED8",
    ctaShadow: "rgba(34, 211, 238, 0.36)",
    accentHex: "#22D3EE",
    secondaryAccentHex: "#E2E8F0",
    statusActive: "#10B981",
    statusWaiting: "#F59E0B",
    statusConflict: "#F43F5E",
    textPrimary: "#FFFFFF",
    textSecondary: "#E2E8F0",
    snowCapsEnabled: GLOBAL_THEME_DEFAULTS.snowCapsEnabled,
    snowColor: "rgba(236, 254, 255, 0.95)",
  },
};

export const THEME_ORDER: ThemeId[] = [
  "crimson-frost",
  "midnight-chalet",
  "evergreen-pine",
  "glacier-frost",
];

export function isThemeId(value: string | null | undefined): value is ThemeId {
  return Boolean(value && value in THEME_PRESETS);
}

export function applyThemeVariables(themeId: ThemeId) {
  if (typeof document === "undefined") return;
  const preset = THEME_PRESETS[themeId] ?? THEME_PRESETS[GLOBAL_THEME_DEFAULTS.defaultTheme];
  const root = document.documentElement;
  root.setAttribute("data-theme", preset.id);
  root.style.setProperty("--canvas-bg", preset.canvasBg);
  root.style.setProperty("--orb-1", preset.orb1);
  root.style.setProperty("--orb-2", preset.orb2);
  root.style.setProperty("--orb-3", preset.orb3);
  root.style.setProperty("--orb-4", preset.orb4);
  root.style.setProperty("--glass-bg", `rgba(${preset.glassRgb}, ${preset.glassAlpha})`);
  root.style.setProperty("--glass-bg-strong", `rgba(${preset.glassRgb}, ${Math.min(0.16, preset.glassAlpha + 0.05)})`);
  root.style.setProperty("--glass-blur", `${preset.blurPx}px`);
  root.style.setProperty("--glass-border", preset.glassBorder);
  root.style.setProperty("--glass-highlight", preset.glassHighlight);
  root.style.setProperty("--cta-from", preset.ctaFrom);
  root.style.setProperty("--cta-to", preset.ctaTo);
  root.style.setProperty("--cta-shadow", preset.ctaShadow);
  root.style.setProperty("--accent-hex", preset.accentHex);
  root.style.setProperty("--secondary-accent-hex", preset.secondaryAccentHex);
  root.style.setProperty("--status-active", preset.statusActive);
  root.style.setProperty("--status-waiting", preset.statusWaiting);
  root.style.setProperty("--status-conflict", preset.statusConflict);
  root.style.setProperty("--text-primary", preset.textPrimary);
  root.style.setProperty("--text-secondary", preset.textSecondary);
  root.style.setProperty("--snow-color", preset.snowColor);
  root.style.setProperty("--snow-caps-display", preset.snowCapsEnabled ? "block" : "none");
}
