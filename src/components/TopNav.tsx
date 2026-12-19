"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Palette, Snowflake, Volume2, VolumeX, ShieldCheck, Clock, UserLock } from "lucide-react";
import { useThemeSettings } from "./ThemeProvider";
import { THEME_ORDER, THEME_PRESETS } from "@/lib/themes";
import { playFrostChime } from "@/lib/sound";
import { getDisplayName, isCognitoConfigured } from "@/lib/cognito";
import { CognitoAuthModal, useCognitoSession } from "./CognitoAuthModal";

function getNextDec25Countdown(): string {
  const now = new Date();
  let target = new Date(now.getFullYear(), 11, 25, 20, 0, 0);
  if (now.getTime() > target.getTime()) {
    target = new Date(now.getFullYear() + 1, 11, 25, 20, 0, 0);
  }
  const diff = Math.max(0, target.getTime() - now.getTime());
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const mins = Math.floor((diff / (1000 * 60)) % 60);
  return `${days}D ${String(hours).padStart(2, "0")}H ${String(mins).padStart(2, "0")}M`;
}

export function TopNav({ roomCode = "SANTA-26" }: { roomCode?: string }) {
  const {
    themeId,
    setThemeId,
    snowEnabled,
    toggleSnow,
    soundEnabled,
    toggleSound,
  } = useThemeSettings();
  const [countdown, setCountdown] = useState(() => getNextDec25Countdown());
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const cognitoConfigured = isCognitoConfigured();
  const cognitoSession = useCognitoSession();

  useEffect(() => {
    const id = setInterval(() => {
      setCountdown(getNextDec25Countdown());
    }, 30000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const onOpenAuth = () => setAuthModalOpen(true);
    window.addEventListener("sss:open-auth", onOpenAuth);
    return () => window.removeEventListener("sss:open-auth", onOpenAuth);
  }, []);

  const currentTheme = THEME_PRESETS[themeId];

  return (
    <header className="relative z-50 mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3 px-4 pt-5 sm:px-6 lg:px-8">
      {/* Left: 3 Frosted Status Pills */}
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href="/"
          className="frost-pill font-mono-code inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold tracking-wider text-white transition hover:brightness-110"
        >
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: "var(--status-active)" }}
          />
          ROOM · {roomCode}
        </Link>

        <div className="frost-pill font-mono-code inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium tracking-wider text-[var(--text-secondary)]">
          <Clock className="h-3.5 w-3.5 text-[var(--accent-hex)]" />
          <span suppressHydrationWarning>DRAW · {countdown}</span>
        </div>

        <div className="frost-pill font-mono-code hidden items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium tracking-wider text-[var(--text-secondary)] sm:inline-flex">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
          <span>BLIND MODE</span>
        </div>
      </div>

      {/* Right: Theme Switcher, Snow ON/OFF, Sound OFF/ON */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              playFrostChime("click", soundEnabled);
              setThemeMenuOpen((o) => !o);
            }}
            className="frost-pill font-mono-code inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium text-white transition hover:brightness-110"
          >
            <span
              className="h-2.5 w-2.5 rounded-full ring-1 ring-white/50"
              style={{ backgroundColor: currentTheme.swatch }}
            />
            <Palette className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
            <span className="hidden sm:inline">{currentTheme.name}</span>
          </button>

          {themeMenuOpen && (
            <div className="frost-card animate-modal-enter absolute right-0 mt-2 w-52 rounded-2xl p-1.5 shadow-2xl">
              {THEME_ORDER.map((id) => {
                const preset = THEME_PRESETS[id];
                const active = id === themeId;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setThemeId(id);
                      playFrostChime("click", soundEnabled);
                      setThemeMenuOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-medium transition ${
                      active
                        ? "bg-white/15 text-white"
                        : "text-[var(--text-secondary)] hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <span
                        className="h-3 w-3 rounded-full ring-1 ring-white/40"
                        style={{ backgroundColor: preset.swatch }}
                      />
                      {preset.name}
                    </span>
                    {active && (
                      <span className="font-mono-code text-[10px] text-[var(--accent-hex)]">
                        ACTIVE
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            playFrostChime("click", soundEnabled);
            toggleSnow();
          }}
          aria-pressed={snowEnabled}
          className={`frost-pill font-mono-code inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition hover:brightness-110 ${
            snowEnabled ? "text-white" : "text-white/60"
          }`}
        >
          <Snowflake
            className={`h-3.5 w-3.5 ${
              snowEnabled ? "text-sky-200" : "text-white/40"
            }`}
          />
          <span>Snow: {snowEnabled ? "ON" : "OFF"}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            const next = !soundEnabled;
            toggleSound();
            if (next) playFrostChime("click", true);
          }}
          aria-pressed={soundEnabled}
          className={`frost-pill font-mono-code inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition hover:brightness-110 ${
            soundEnabled ? "text-white" : "text-white/60"
          }`}
        >
          {soundEnabled ? (
            <Volume2 className="h-3.5 w-3.5 text-[var(--accent-hex)]" />
          ) : (
            <VolumeX className="h-3.5 w-3.5 text-white/45" />
          )}
          <span>Sound: {soundEnabled ? "ON" : "OFF"}</span>
        </button>

        {cognitoConfigured && (
          <button
            type="button"
            onClick={() => {
              playFrostChime("click", soundEnabled);
              setAuthModalOpen(true);
            }}
            className={`frost-pill font-mono-code inline-flex max-w-[190px] items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition hover:brightness-110 ${
              cognitoSession
                ? "border-emerald-400/45 bg-emerald-500/15 text-emerald-100"
                : "text-white"
            }`}
          >
            <UserLock
              className={`h-3.5 w-3.5 shrink-0 ${
                cognitoSession ? "text-emerald-300" : "text-[var(--accent-hex)]"
              }`}
            />
            <span className="truncate">
              {cognitoSession ? getDisplayName(cognitoSession) : "Organizer Sign-In"}
            </span>
          </button>
        )}
      </div>

      <CognitoAuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
      />
    </header>
  );
}
