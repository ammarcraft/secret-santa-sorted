"use client";

import React from "react";
import { useThemeSettings } from "./ThemeProvider";

export function PixelSnowCap({ className = "" }: { className?: string }) {
  const { snowCapsEnabled } = useThemeSettings();
  if (!snowCapsEnabled) return null;

  return (
    <div
      aria-hidden="true"
      className={`pixel-snow-cap-wrap pointer-events-none absolute -top-[5px] left-3 right-3 h-[8px] overflow-hidden ${className}`}
    >
      <svg
        viewBox="0 0 240 10"
        preserveAspectRatio="none"
        className="h-full w-full"
      >
        <path
          d="M0 4 H16 V1 H42 V4 H64 V2 H98 V5 H122 V1 H154 V4 H182 V2 H214 V5 H240 V8 H222 V10 H202 V7 H170 V10 H148 V7 H112 V9 H82 V6 H54 V9 H26 V6 H8 V8 H0 Z"
          fill="var(--snow-color)"
        />
      </svg>
    </div>
  );
}
