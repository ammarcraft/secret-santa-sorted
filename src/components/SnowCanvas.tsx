"use client";

import React, { useEffect, useRef } from "react";
import { useThemeSettings } from "./ThemeProvider";
import { THEME_PRESETS } from "@/lib/themes";

interface Flake {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  layer: "far" | "near" | "pixel";
  phase: number;
  spin: number;
  angle: number;
}

interface FrostRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  isBurst?: boolean;
}

export function triggerSnowburst() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("sss:snowburst"));
  }
}

export function SnowCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { snowEnabled, themeId } = useThemeSettings();
  const themeRef = useRef(themeId);

  useEffect(() => {
    themeRef.current = themeId;
  }, [themeId]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (!snowEnabled) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const makeFlake = (
      layer: "far" | "near" | "pixel",
      spawnTop = false
    ): Flake => {
      let x = Math.random() * width;
      if (layer === "pixel") {
        // Keep geometric pixel flakes mostly near left/right viewport edges
        const edgeBand = Math.max(80, width * 0.16);
        x =
          Math.random() < 0.5
            ? Math.random() * edgeBand
            : width - Math.random() * edgeBand;
      }
      const y = spawnTop ? -12 - Math.random() * 40 : Math.random() * height;
      const radius =
        layer === "far"
          ? 1.5 + Math.random() * 2.2
          : layer === "near"
          ? 2.2 + Math.random() * 2.4
          : 4 + Math.random() * 3;
      const vy =
        layer === "far"
          ? 0.35 + Math.random() * 0.45
          : layer === "near"
          ? 0.9 + Math.random() * 0.85
          : 0.45 + Math.random() * 0.35;
      const alpha =
        layer === "far"
          ? 0.28 + Math.random() * 0.25
          : layer === "near"
          ? 0.55 + Math.random() * 0.38
          : 0.22 + Math.random() * 0.18;
      return {
        x,
        y,
        vx: (Math.random() - 0.5) * 0.3,
        vy,
        radius,
        alpha,
        layer,
        phase: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.02,
        angle: Math.random() * Math.PI * 2,
      };
    };

    const farCount = Math.min(48, Math.max(24, Math.floor(width / 30)));
    const nearCount = Math.min(34, Math.max(18, Math.floor(width / 42)));
    const pixelCount = 10;

    const flakes: Flake[] = [
      ...Array.from({ length: farCount }, () => makeFlake("far", false)),
      ...Array.from({ length: nearCount }, () => makeFlake("near", false)),
      ...Array.from({ length: pixelCount }, () => makeFlake("pixel", false)),
    ];
    const rings: FrostRing[] = [];

    const pointer = { x: -9999, y: -9999, active: false };
    const setPointer = (x: number, y: number) => {
      pointer.x = x;
      pointer.y = y;
      pointer.active = true;
    };
    const clearPointer = () => {
      pointer.active = false;
      pointer.x = -9999;
      pointer.y = -9999;
    };

    const onMouseMove = (e: MouseEvent) => setPointer(e.clientX, e.clientY);
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches[0]) {
        setPointer(e.touches[0].clientX, e.touches[0].clientY);
      }
    };
    const onSnowburst = () => {
      const cx = width * 0.5;
      const cy = height * 0.42;
      for (let i = 0; i < 24; i++) {
        const angle = (Math.PI * 2 * i) / 24;
        const speed = 2.5 + Math.random() * 4.5;
        flakes.push({
          x: cx + (Math.random() - 0.5) * 60,
          y: cy + (Math.random() - 0.5) * 40,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.2,
          radius: 3 + Math.random() * 3,
          alpha: 0.95,
          layer: "near",
          phase: Math.random() * Math.PI * 2,
          spin: 0.04,
          angle: 0,
        });
      }
      rings.push({
        x: cx,
        y: cy,
        radius: 10,
        maxRadius: 150,
        alpha: 0.85,
        isBurst: true,
      });
      // Trim excess burst flakes softly
      if (flakes.length > farCount + nearCount + pixelCount + 40) {
        flakes.splice(farCount + nearCount + pixelCount, 24);
      }
    };

    window.addEventListener("resize", resize);
    window.addEventListener("mousemove", onMouseMove, { passive: true });
    window.addEventListener("mouseleave", clearPointer);
    window.addEventListener("touchstart", onTouchMove, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", clearPointer);
    window.addEventListener("sss:snowburst", onSnowburst);

    let rafId = 0;
    let tick = 0;

    const drawPixelSnowflake = (
      x: number,
      y: number,
      size: number,
      angle: number,
      alpha: number,
      color: string
    ) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      const s = Math.max(1.5, Math.round(size * 0.35));
      // 3-axis stepped pixel cross
      ctx.fillRect(-s * 2.5, -s * 0.5, s * 5, s);
      ctx.fillRect(-s * 0.5, -s * 2.5, s, s * 5);
      ctx.fillRect(-s * 1.5, -s * 1.5, s, s);
      ctx.fillRect(s * 0.5, -s * 1.5, s, s);
      ctx.fillRect(-s * 1.5, s * 0.5, s, s);
      ctx.fillRect(s * 0.5, s * 0.5, s, s);
      ctx.restore();
    };

    const frame = () => {
      tick += 0.018;
      ctx.clearRect(0, 0, width, height);

      const preset = THEME_PRESETS[themeRef.current];
      const accentColor = preset.accentHex;

      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        const sway = Math.sin(tick + f.phase) * (f.layer === "far" ? 0.16 : 0.35);

        if (pointer.active) {
          const dx = f.x - pointer.x;
          const dy = f.y - pointer.y;
          const dist = Math.hypot(dx, dy);

          if (dist < 35) {
            // Melt & vanish with expanding frost ring/sparkle, respawn from top
            rings.push({
              x: f.x,
              y: f.y,
              radius: 3,
              maxRadius: 22,
              alpha: 0.72,
            });
            const respawned = makeFlake(f.layer, true);
            flakes[i] = respawned;
            continue;
          } else if (dist < 90 && dist > 0.001) {
            // Gentle breeze push sideways & away
            const force = ((90 - dist) / 90) * 1.45;
            f.vx += (dx / dist) * force * 0.55;
            f.vy += (dy / dist) * force * 0.15;
          }
        }

        f.vx *= 0.94;
        const baseVy =
          f.layer === "far" ? 0.55 : f.layer === "near" ? 1.25 : 0.6;
        f.vy = f.vy * 0.94 + baseVy * 0.06;

        f.x += f.vx + sway;
        f.y += f.vy;
        f.angle += f.spin;

        if (f.y > height + 16) {
          flakes[i] = makeFlake(f.layer, true);
          continue;
        }
        if (f.x < -20) f.x = width + 14;
        if (f.x > width + 20) f.x = -14;

        if (f.layer === "pixel") {
          drawPixelSnowflake(
            f.x,
            f.y,
            f.radius,
            f.angle,
            f.alpha,
            "rgba(255,255,255,0.85)"
          );
        } else {
          ctx.save();
          ctx.globalAlpha = f.alpha;
          ctx.fillStyle = "#FFFFFF";
          if (f.layer === "far") {
            ctx.shadowBlur = 6;
            ctx.shadowColor = "rgba(255, 255, 255, 0.55)";
          }
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // Draw expanding melt/sparkle rings
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        r.radius += r.isBurst ? 3.2 : 1.15;
        r.alpha *= r.isBurst ? 0.93 : 0.89;

        if (r.radius >= r.maxRadius || r.alpha < 0.03) {
          rings.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = r.alpha;
        ctx.strokeStyle = r.isBurst ? accentColor : "#FFFFFF";
        ctx.lineWidth = r.isBurst ? 2 : 1.25;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
        ctx.stroke();

        // Tiny sparkle ticks
        const sparkR = r.radius + 3;
        ctx.fillStyle = r.isBurst ? accentColor : "#FFE4E6";
        ctx.fillRect(r.x + sparkR - 1, r.y - 1, 2, 2);
        ctx.fillRect(r.x - sparkR - 1, r.y - 1, 2, 2);
        ctx.restore();
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseleave", clearPointer);
      window.removeEventListener("touchstart", onTouchMove);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", clearPointer);
      window.removeEventListener("sss:snowburst", onSnowburst);
    };
  }, [snowEnabled]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-30"
    />
  );
}
