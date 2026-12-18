"use client";

import React, { useEffect, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useThemeSettings } from "./ThemeProvider";
import { THEME_PRESETS } from "@/lib/themes";
import {
  CAP_HEIGHT_PX,
  getSnowCaps,
  MAX_CAP_HEIGHT,
  relaxCapBins,
} from "@/lib/snowCaps";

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

interface PowderParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  life: number;
  maxLife: number;
}

interface FrostRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  isBurst?: boolean;
}

const MAX_POWDER_PARTICLES = 180;
const emptySubscribe = () => () => {};

export function triggerSnowburst() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("sss:snowburst"));
  }
}

export function SnowCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { snowEnabled, themeId } = useThemeSettings();
  const themeRef = useRef(themeId);
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  useEffect(() => {
    themeRef.current = themeId;
  }, [themeId]);

  useEffect(() => {
    if (!isClient) return;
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
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resizeCanvas = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      width = rect.width || window.innerWidth;
      height = rect.height || window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resizeCanvas();

    const makeFlake = (
      layer: "far" | "near" | "pixel",
      spawnTop = false
    ): Flake => {
      let x = Math.random() * width;
      if (layer === "pixel") {
        const edgeBand = Math.max(70, width * 0.14);
        x =
          Math.random() < 0.5
            ? Math.random() * edgeBand
            : width - Math.random() * edgeBand;
      }
      const y = spawnTop ? -12 - Math.random() * 45 : Math.random() * height;
      const radius =
        layer === "far"
          ? 1.4 + Math.random() * 2.0
          : layer === "near"
          ? 2.1 + Math.random() * 2.3
          : 3.8 + Math.random() * 2.6;
      const vy =
        layer === "far"
          ? 24 + Math.random() * 26
          : layer === "near"
          ? 54 + Math.random() * 48
          : 28 + Math.random() * 20;
      const alpha =
        layer === "far"
          ? 0.28 + Math.random() * 0.24
          : layer === "near"
          ? 0.58 + Math.random() * 0.36
          : 0.2 + Math.random() * 0.16;

      return {
        x,
        y,
        vx: (Math.random() - 0.5) * 16,
        vy,
        radius,
        alpha,
        layer,
        phase: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 1.1,
        angle: Math.random() * Math.PI * 2,
      };
    };

    const farCount = Math.min(46, Math.max(22, Math.floor(width / 32)));
    const nearCount = Math.min(36, Math.max(18, Math.floor(width / 40)));
    const pixelCount = 8;

    const flakes: Flake[] = [
      ...Array.from({ length: farCount }, () => makeFlake("far", false)),
      ...Array.from({ length: nearCount }, () => makeFlake("near", false)),
      ...Array.from({ length: pixelCount }, () => makeFlake("pixel", false)),
    ];
    const powder: PowderParticle[] = [];
    const rings: FrostRing[] = [];

    const pointer = {
      x: -9999,
      y: -9999,
      vx: 0,
      vy: 0,
      active: false,
      lastMoveAt: 0,
    };

    const updatePointer = (x: number, y: number) => {
      const now = performance.now();
      const dtMove = Math.max(8, now - (pointer.lastMoveAt || now)) / 1000;
      if (pointer.active) {
        const rawVx = (x - pointer.x) / dtMove;
        const rawVy = (y - pointer.y) / dtMove;
        pointer.vx = Math.max(-750, Math.min(750, rawVx));
        pointer.vy = Math.max(-550, Math.min(550, rawVy));
      } else {
        pointer.vx = 0;
        pointer.vy = 0;
      }
      pointer.x = x;
      pointer.y = y;
      pointer.active = true;
      pointer.lastMoveAt = now;
    };

    const clearPointer = () => {
      pointer.active = false;
      pointer.x = -9999;
      pointer.y = -9999;
      pointer.vx = 0;
      pointer.vy = 0;
    };

    const onPointerMove = (e: PointerEvent) => updatePointer(e.clientX, e.clientY);
    const onPointerDown = (e: PointerEvent) => updatePointer(e.clientX, e.clientY);
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches[0]) {
        updatePointer(e.touches[0].clientX, e.touches[0].clientY);
      }
    };

    const onSnowburst = () => {
      const cx = width * 0.5;
      const cy = height * 0.42;
      for (let i = 0; i < 24; i++) {
        const angle = (Math.PI * 2 * i) / 24;
        const speed = 130 + Math.random() * 220;
        if (powder.length < MAX_POWDER_PARTICLES) {
          powder.push({
            x: cx + (Math.random() - 0.5) * 40,
            y: cy + (Math.random() - 0.5) * 28,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 60,
            radius: 2.5 + Math.random() * 2.5,
            alpha: 0.95,
            life: 0,
            maxLife: 1.1 + Math.random() * 0.5,
          });
        }
      }
      rings.push({
        x: cx,
        y: cy,
        radius: 10,
        maxRadius: 155,
        alpha: 0.85,
        isBurst: true,
      });
    };

    window.addEventListener("resize", resizeCanvas, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerleave", clearPointer);
    window.addEventListener("blur", clearPointer);
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", clearPointer);
    window.addEventListener("sss:snowburst", onSnowburst);

    const drawPixelSnowflake = (
      x: number,
      y: number,
      size: number,
      angle: number,
      alpha: number
    ) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "rgba(255, 255, 255, 0.86)";
      const s = Math.max(1.5, Math.round(size * 0.35));
      ctx.fillRect(-s * 2.5, -s * 0.5, s * 5, s);
      ctx.fillRect(-s * 0.5, -s * 2.5, s, s * 5);
      ctx.fillRect(-s * 1.5, -s * 1.5, s, s);
      ctx.fillRect(s * 0.5, -s * 1.5, s, s);
      ctx.fillRect(-s * 1.5, s * 0.5, s, s);
      ctx.fillRect(s * 0.5, s * 0.5, s, s);
      ctx.restore();
    };

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let paused = document.hidden;

    const frame = (now: number) => {
      if (paused) return;

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      ctx.clearRect(0, 0, width, height);
      const accentColor = THEME_PRESETS[themeRef.current].accentHex;

      // Measure only visible registered caps for particle collisions & brushing
      const visibleCaps: {
        cap: ReturnType<typeof getSnowCaps> extends Set<infer T> ? T : never;
        left: number;
        right: number;
        top: number;
        bottom: number;
      }[] = [];

      for (const cap of getSnowCaps()) {
        const r = cap.el.getBoundingClientRect();
        if (r.width > 20 && r.bottom >= -20 && r.top <= height + 20) {
          visibleCaps.push({
            cap,
            left: r.left,
            right: r.right,
            top: r.top,
            bottom: r.bottom,
          });
        }
      }

      // 1. Cursor / passive touch brush interaction against snow caps
      const pointerSpeed = Math.hypot(pointer.vx, pointer.vy);
      if (
        pointer.active &&
        (pointerSpeed > 18 || performance.now() - pointer.lastMoveAt < 80)
      ) {
        for (const vc of visibleCaps) {
          const { cap, left, right, top } = vc;
          const capBaseY = top + CAP_HEIGHT_PX;
          if (
            pointer.y >= top - 14 &&
            pointer.y <= capBaseY + 10 &&
            pointer.x >= left &&
            pointer.x <= right
          ) {
            const brushRadius = 26;
            const startX = left + cap.inset;
            const n = cap.bins.length;
            let brushedAmount = 0;

            for (let i = 1; i < n - 1; i++) {
              const bx = startX + i * cap.binWidth;
              const dx = bx - pointer.x;
              const dist = Math.abs(dx);
              if (dist < brushRadius && cap.bins[i] > 0.15) {
                const factor = 1 - dist / brushRadius;
                const removed = Math.min(
                  cap.bins[i],
                  cap.bins[i] * (0.45 + 0.45 * factor)
                );
                cap.bins[i] -= removed;
                brushedAmount += removed;

                const pushDir =
                  pointer.vx !== 0 ? Math.sign(pointer.vx) : dx >= 0 ? 1 : -1;
                const sideIdx = Math.min(n - 2, Math.max(1, i + pushDir * 3));
                cap.bins[sideIdx] = Math.min(
                  MAX_CAP_HEIGHT,
                  cap.bins[sideIdx] + removed * 0.28
                );
              }
            }

            if (brushedAmount > 0.4) {
              relaxCapBins(cap.bins);
              cap.dirtyDraw = true;
              const spawnCount = Math.min(8, Math.ceil(brushedAmount * 0.9));
              for (let s = 0; s < spawnCount; s++) {
                if (powder.length >= MAX_POWDER_PARTICLES) break;
                powder.push({
                  x: pointer.x + (Math.random() - 0.5) * 20,
                  y: capBaseY - 4 - Math.random() * 6,
                  vx: pointer.vx * 0.25 + (Math.random() - 0.5) * 140,
                  vy: -30 - Math.random() * 75,
                  radius: 1.4 + Math.random() * 2.1,
                  alpha: 0.85 + Math.random() * 0.15,
                  life: 0,
                  maxLife: 0.75 + Math.random() * 0.55,
                });
              }
            }
          }
        }
      }

      pointer.vx *= 0.82;
      pointer.vy *= 0.82;

      // 2. Update & render falling flakes + cap collision accumulation
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        const prevY = f.y;
        const sway =
          Math.sin(elapsed * 1.4 + f.phase) * (f.layer === "far" ? 10 : 22);

        if (pointer.active) {
          const dx = f.x - pointer.x;
          const dy = f.y - pointer.y;
          const dist = Math.hypot(dx, dy);

          if (dist < 34) {
            rings.push({
              x: f.x,
              y: f.y,
              radius: 3,
              maxRadius: 22,
              alpha: 0.7,
            });
            flakes[i] = makeFlake(f.layer, true);
            continue;
          } else if (dist < 90 && dist > 0.001) {
            const force = ((90 - dist) / 90) * 190;
            f.vx += (dx / dist) * force * dt * 2.4;
            f.vy += (dy / dist) * force * dt * 0.4;
          }
        }

        const baseVy = f.layer === "far" ? 32 : f.layer === "near" ? 72 : 34;
        f.vx *= Math.pow(0.25, dt);
        f.vy = f.vy * 0.94 + baseVy * 0.06;

        f.x += (f.vx + sway) * dt;
        f.y += f.vy * dt;
        f.angle += f.spin * dt;

        // Check collision with registered card snow caps
        if (f.layer !== "pixel" && f.vy > 0) {
          let landed = false;
          for (const vc of visibleCaps) {
            const { cap, left, right, top } = vc;
            const startX = left + cap.inset;
            const endX = right - cap.inset;
            if (f.x >= startX && f.x <= endX) {
              const binIdx = Math.round((f.x - startX) / cap.binWidth);
              if (binIdx > 0 && binIdx < cap.bins.length - 1) {
                const surfaceY = top + CAP_HEIGHT_PX - cap.bins[binIdx];
                if (prevY <= surfaceY + 4 && f.y >= surfaceY) {
                  const mass = f.layer === "near" ? 0.9 : 0.5;
                  cap.bins[binIdx] = Math.min(
                    MAX_CAP_HEIGHT,
                    cap.bins[binIdx] + mass
                  );
                  if (binIdx > 1) {
                    cap.bins[binIdx - 1] = Math.min(
                      MAX_CAP_HEIGHT,
                      cap.bins[binIdx - 1] + mass * 0.5
                    );
                  }
                  if (binIdx < cap.bins.length - 2) {
                    cap.bins[binIdx + 1] = Math.min(
                      MAX_CAP_HEIGHT,
                      cap.bins[binIdx + 1] + mass * 0.5
                    );
                  }
                  relaxCapBins(cap.bins);
                  cap.dirtyDraw = true;
                  flakes[i] = makeFlake(f.layer, true);
                  landed = true;
                  break;
                }
              }
            }
          }
          if (landed) continue;
        }

        if (f.y > height + 16) {
          flakes[i] = makeFlake(f.layer, true);
          continue;
        }
        if (f.x < -20) f.x = width + 14;
        if (f.x > width + 20) f.x = -14;

        if (f.layer === "pixel") {
          drawPixelSnowflake(f.x, f.y, f.radius, f.angle, f.alpha);
        } else {
          ctx.save();
          ctx.globalAlpha = f.alpha;
          ctx.fillStyle = "#FFFFFF";
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // Redraw only caps that changed this frame
      for (const vc of visibleCaps) {
        if (vc.cap.dirtyDraw) {
          vc.cap.draw();
        }
      }

      // 3. Update & render brushed powder + burst snow particles
      for (let i = powder.length - 1; i >= 0; i--) {
        const p = powder[i];
        p.life += dt;
        if (p.life >= p.maxLife || p.y > height + 20) {
          powder.splice(i, 1);
          continue;
        }
        p.vy += 420 * dt;
        p.vx *= Math.pow(0.4, dt);
        p.x += p.vx * dt;
        p.y += p.vy * dt;

        const fade = 1 - p.life / p.maxLife;
        ctx.save();
        ctx.globalAlpha = p.alpha * fade;
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 4. Render melt & celebratory frost rings
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        r.radius += (r.isBurst ? 190 : 68) * dt;
        r.alpha *= Math.pow(r.isBurst ? 0.08 : 0.03, dt);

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

        const sparkR = r.radius + 3;
        ctx.fillStyle = r.isBurst ? accentColor : "#FFE4E6";
        ctx.fillRect(r.x + sparkR - 1, r.y - 1, 2, 2);
        ctx.fillRect(r.x - sparkR - 1, r.y - 1, 2, 2);
        ctx.restore();
      }

      rafId = requestAnimationFrame(frame);
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        paused = true;
        cancelAnimationFrame(rafId);
      } else {
        paused = false;
        lastTime = performance.now();
        rafId = requestAnimationFrame(frame);
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    if (!paused) {
      rafId = requestAnimationFrame(frame);
    }

    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("resize", resizeCanvas);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerleave", clearPointer);
      window.removeEventListener("blur", clearPointer);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", clearPointer);
      window.removeEventListener("sss:snowburst", onSnowburst);
    };
  }, [snowEnabled, isClient]);

  if (!isClient) return null;

  return createPortal(
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        width: "100vw",
        height: "100dvh",
        zIndex: 40,
        pointerEvents: "none",
      }}
    />,
    document.body
  );
}
