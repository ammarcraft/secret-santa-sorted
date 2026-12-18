"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";
import {
  applyThemeVariables,
  GLOBAL_THEME_DEFAULTS,
  isThemeId,
  THEME_ORDER,
  THEME_PRESETS,
  type ThemeId,
} from "@/lib/themes";

interface ThemeContextValue {
  themeId: ThemeId;
  setThemeId: (id: ThemeId) => void;
  cycleTheme: () => void;
  snowEnabled: boolean;
  setSnowEnabled: (val: boolean) => void;
  toggleSnow: () => void;
  soundEnabled: boolean;
  setSoundEnabled: (val: boolean) => void;
  toggleSound: () => void;
  snowCapsEnabled: boolean;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const THEME_STORAGE_KEY = "sss_theme_v1";
const SNOW_STORAGE_KEY = "sss_snow_v1";
const SOUND_STORAGE_KEY = "sss_sound_v1";

const listeners = new Set<() => void>();
function emitChange() {
  for (const l of listeners) l();
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (
      e.key === THEME_STORAGE_KEY ||
      e.key === SNOW_STORAGE_KEY ||
      e.key === SOUND_STORAGE_KEY
    ) {
      cb();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

function getThemeSnapshot(): ThemeId {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return isThemeId(saved) ? saved : GLOBAL_THEME_DEFAULTS.defaultTheme;
  } catch {
    return GLOBAL_THEME_DEFAULTS.defaultTheme;
  }
}

function getSnowSnapshot(): boolean {
  try {
    const saved = localStorage.getItem(SNOW_STORAGE_KEY);
    if (saved !== null) return saved === "true";
    return !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return true;
  }
}

function getSoundSnapshot(): boolean {
  try {
    const saved = localStorage.getItem(SOUND_STORAGE_KEY);
    return saved === "true";
  } catch {
    return false;
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const themeId = useSyncExternalStore(
    subscribe,
    getThemeSnapshot,
    () => GLOBAL_THEME_DEFAULTS.defaultTheme
  );
  const snowEnabled = useSyncExternalStore(subscribe, getSnowSnapshot, () => true);
  const soundEnabled = useSyncExternalStore(
    subscribe,
    getSoundSnapshot,
    () => false
  );

  useEffect(() => {
    applyThemeVariables(themeId);
  }, [themeId]);

  const setThemeId = useCallback((id: ThemeId) => {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, id);
    } catch {
      // ignore storage quota errors
    }
    applyThemeVariables(id);
    emitChange();
  }, []);

  const cycleTheme = useCallback(() => {
    const idx = THEME_ORDER.indexOf(themeId);
    const next = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
    setThemeId(next);
  }, [themeId, setThemeId]);

  const setSnowEnabled = useCallback((val: boolean) => {
    try {
      localStorage.setItem(SNOW_STORAGE_KEY, String(val));
    } catch {
      // ignore
    }
    emitChange();
  }, []);

  const toggleSnow = useCallback(() => {
    setSnowEnabled(!snowEnabled);
  }, [snowEnabled, setSnowEnabled]);

  const setSoundEnabled = useCallback((val: boolean) => {
    try {
      localStorage.setItem(SOUND_STORAGE_KEY, String(val));
    } catch {
      // ignore
    }
    emitChange();
  }, []);

  const toggleSound = useCallback(() => {
    setSoundEnabled(!soundEnabled);
  }, [soundEnabled, setSoundEnabled]);

  const snowCapsEnabled = THEME_PRESETS[themeId].snowCapsEnabled;

  const value = useMemo(
    () => ({
      themeId,
      setThemeId,
      cycleTheme,
      snowEnabled,
      setSnowEnabled,
      toggleSnow,
      soundEnabled,
      setSoundEnabled,
      toggleSound,
      snowCapsEnabled,
    }),
    [
      themeId,
      setThemeId,
      cycleTheme,
      snowEnabled,
      setSnowEnabled,
      toggleSnow,
      soundEnabled,
      setSoundEnabled,
      toggleSound,
      snowCapsEnabled,
    ]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useThemeSettings() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useThemeSettings must be used inside ThemeProvider");
  }
  return ctx;
}
