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
  scrollTrack: string;
  scrollThumb: string;
  scrollThumbHover: string;
  popoverBg: string;
  popoverBorder: string;
}

/**
 * Central theme configuration overrides.
 * Edit these global defaults (or individual preset tokens below) to adjust
 * blur, glass opacity, snow-caps, or highlight accents across all components.
 */
export const GLOBAL_THEME_DEFAULTS = {
  defaultTheme: "crimson-frost" as ThemeId,
  blurPx: 18,
  glassAlpha: 0.52,
  snowCapsEnabled: true,
  accentHex: "#F59E0B",
};

export const THEME_PRESETS: Record<ThemeId, ThemePreset> = {
  "crimson-frost": {
    id: "crimson-frost",
    name: "Crimson Frost",
    swatch: "#DC2626",
    canvasBg: "#160408",
    orb1: "rgba(225, 29, 72, 0.78)",
    orb2: "rgba(245, 158, 11, 0.54)",
    orb3: "rgba(190, 18, 60, 0.72)",
    orb4: "rgba(20, 184, 166, 0.34)",
    glassRgb: "38, 8, 15",
    glassAlpha: GLOBAL_THEME_DEFAULTS.glassAlpha,
    blurPx: GLOBAL_THEME_DEFAULTS.blurPx,
    glassBorder: "rgba(255, 241, 242, 0.24)",
    glassHighlight: "rgba(255, 255, 255, 0.26)",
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
    scrollTrack: "rgba(255, 255, 255, 0.04)",
    scrollThumb: "rgba(225, 29, 72, 0.44)",
    scrollThumbHover: "rgba(244, 63, 94, 0.74)",
    popoverBg: "rgba(26, 9, 15, 0.96)",
    popoverBorder: "rgba(255, 255, 255, 0.16)",
  },
  "midnight-chalet": {
    id: "midnight-chalet",
    name: "Midnight Chalet",
    swatch: "#38BDF8",
    canvasBg: "#070C18",
    orb1: "rgba(14, 165, 233, 0.68)",
    orb2: "rgba(37, 99, 235, 0.64)",
    orb3: "rgba(245, 158, 11, 0.48)",
    orb4: "rgba(56, 189, 248, 0.42)",
    glassRgb: "12, 20, 38",
    glassAlpha: GLOBAL_THEME_DEFAULTS.glassAlpha,
    blurPx: GLOBAL_THEME_DEFAULTS.blurPx,
    glassBorder: "rgba(226, 232, 240, 0.22)",
    glassHighlight: "rgba(255, 255, 255, 0.22)",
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
    scrollTrack: "rgba(255, 255, 255, 0.04)",
    scrollThumb: "rgba(56, 189, 248, 0.42)",
    scrollThumbHover: "rgba(56, 189, 248, 0.72)",
    popoverBg: "rgba(10, 18, 34, 0.96)",
    popoverBorder: "rgba(226, 232, 240, 0.18)",
  },
  "evergreen-pine": {
    id: "evergreen-pine",
    name: "Evergreen Pine",
    swatch: "#10B981",
    canvasBg: "#06130D",
    orb1: "rgba(16, 185, 129, 0.72)",
    orb2: "rgba(20, 184, 166, 0.58)",
    orb3: "rgba(251, 191, 36, 0.48)",
    orb4: "rgba(5, 150, 105, 0.62)",
    glassRgb: "8, 28, 19",
    glassAlpha: GLOBAL_THEME_DEFAULTS.glassAlpha,
    blurPx: GLOBAL_THEME_DEFAULTS.blurPx,
    glassBorder: "rgba(236, 253, 245, 0.22)",
    glassHighlight: "rgba(255, 255, 255, 0.24)",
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
    scrollTrack: "rgba(255, 255, 255, 0.04)",
    scrollThumb: "rgba(16, 185, 129, 0.44)",
    scrollThumbHover: "rgba(52, 211, 153, 0.72)",
    popoverBg: "rgba(8, 28, 22, 0.96)",
    popoverBorder: "rgba(167, 243, 208, 0.22)",
  },
  "glacier-frost": {
    id: "glacier-frost",
    name: "Glacier Frost",
    swatch: "#22D3EE",
    canvasBg: "#090E22",
    orb1: "rgba(34, 211, 238, 0.66)",
    orb2: "rgba(99, 102, 241, 0.66)",
    orb3: "rgba(14, 165, 233, 0.56)",
    orb4: "rgba(226, 232, 240, 0.34)",
    glassRgb: "15, 23, 48",
    glassAlpha: GLOBAL_THEME_DEFAULTS.glassAlpha,
    blurPx: GLOBAL_THEME_DEFAULTS.blurPx,
    glassBorder: "rgba(226, 232, 240, 0.26)",
    glassHighlight: "rgba(255, 255, 255, 0.28)",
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
    scrollTrack: "rgba(255, 255, 255, 0.04)",
    scrollThumb: "rgba(34, 211, 238, 0.42)",
    scrollThumbHover: "rgba(34, 211, 238, 0.72)",
    popoverBg: "rgba(12, 20, 42, 0.96)",
    popoverBorder: "rgba(226, 232, 240, 0.20)",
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
  root.style.setProperty("--glass-bg-strong", `rgba(${preset.glassRgb}, ${Math.min(0.68, preset.glassAlpha + 0.1)})`);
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
  root.style.setProperty("--scroll-track", preset.scrollTrack);
  root.style.setProperty("--scroll-thumb", preset.scrollThumb);
  root.style.setProperty("--scroll-thumb-hover", preset.scrollThumbHover);
  root.style.setProperty("--popover-bg", preset.popoverBg);
  root.style.setProperty("--popover-border", preset.popoverBorder);
}
