"use client";

import React, { useEffect, useRef } from "react";
import { useThemeSettings } from "./ThemeProvider";
import {
  CAP_BIN_PX,
  CAP_HEIGHT_PX,
  createInitialCapBins,
  registerSnowCap,
  resampleCapBins,
  type SnowCapEntry,
} from "@/lib/snowCaps";

export function SnowLedgeCap({ inset = 14 }: { inset?: number }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { snowEnabled } = useThemeSettings();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (!snowEnabled) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    let cssWidth = canvas.clientWidth || 200;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const usableInit = Math.max(30, cssWidth - inset * 2);
    const initialBins = createInitialCapBins(usableInit);

    const entry: SnowCapEntry = {
      el: canvas,
      bins: initialBins,
      inset,
      binWidth: usableInit / (initialBins.length - 1),
      dirtyDraw: true,
      draw: () => {},
    };

    const drawCap = () => {
      entry.dirtyDraw = false;
      ctx.clearRect(0, 0, cssWidth, CAP_HEIGHT_PX);

      const { bins, binWidth } = entry;
      const n = bins.length;
      if (n < 3) return;

      let maxH = 0;
      for (let i = 0; i < n; i++) {
        if (bins[i] > maxH) maxH = bins[i];
      }
      if (maxH < 0.25) return;

      const startX = entry.inset;
      const baseY = CAP_HEIGHT_PX;
      const getX = (i: number) => startX + i * binWidth;
      const getY = (i: number) => CAP_HEIGHT_PX - bins[i];

      const traceRidge = () => {
        ctx.moveTo(getX(0), baseY);
        ctx.lineTo(getX(0), getY(0));
        for (let i = 1; i < n - 1; i++) {
          const xc = (getX(i) + getX(i + 1)) * 0.5;
          const yc = (getY(i) + getY(i + 1)) * 0.5;
          ctx.quadraticCurveTo(getX(i), getY(i), xc, yc);
        }
        ctx.lineTo(getX(n - 1), getY(n - 1));
        ctx.lineTo(getX(n - 1), baseY);
        ctx.closePath();
      };

      // Soft frost shadow sitting cleanly along the top 1px border
      ctx.save();
      ctx.beginPath();
      traceRidge();
      ctx.shadowColor = "rgba(15, 23, 42, 0.28)";
      ctx.shadowBlur = 3;
      ctx.shadowOffsetY = 1;

      const grad = ctx.createLinearGradient(0, 2, 0, baseY);
      grad.addColorStop(0, "#ffffff");
      grad.addColorStop(0.65, "#f8fafc");
      grad.addColorStop(1, "#f1f5f9");
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();

      // Crisp frost highlight along top contour
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(getX(0), getY(0));
      for (let i = 1; i < n - 1; i++) {
        const xc = (getX(i) + getX(i + 1)) * 0.5;
        const yc = (getY(i) + getY(i + 1)) * 0.5;
        ctx.quadraticCurveTo(getX(i), getY(i), xc, yc);
      }
      ctx.lineTo(getX(n - 1), getY(n - 1));
      ctx.strokeStyle = "rgba(255, 255, 255, 0.94)";
      ctx.lineWidth = 1.15;
      ctx.stroke();
      ctx.restore();
    };

    entry.draw = drawCap;

    const syncSize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const nextWidth = Math.round(
        canvas.getBoundingClientRect().width || canvas.clientWidth
      );
      if (nextWidth < 20) return;
      const prevWasTiny = cssWidth < 20;
      cssWidth = nextWidth;
      canvas.width = Math.round(cssWidth * dpr);
      canvas.height = Math.round(CAP_HEIGHT_PX * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const usable = Math.max(30, cssWidth - entry.inset * 2);
      const nextCount = Math.max(12, Math.floor(usable / CAP_BIN_PX));
      if (prevWasTiny) {
        entry.bins = createInitialCapBins(usable);
      } else if (nextCount !== entry.bins.length) {
        entry.bins = resampleCapBins(entry.bins, nextCount);
      }
      entry.binWidth = usable / (entry.bins.length - 1);
      drawCap();
    };

    syncSize();
    const rafSync = requestAnimationFrame(() => syncSize());
    const unregister = registerSnowCap(entry);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => {
        syncSize();
      });
      ro.observe(canvas);
      if (canvas.parentElement) {
        ro.observe(canvas.parentElement);
      }
    }

    return () => {
      cancelAnimationFrame(rafSync);
      unregister();
      ro?.disconnect();
    };
  }, [snowEnabled, inset]);

  if (!snowEnabled) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        display: "block",
        position: "absolute",
        left: 0,
        right: 0,
        bottom: "calc(100% - 2px)",
        width: "100%",
        height: CAP_HEIGHT_PX,
        margin: 0,
        padding: 0,
        pointerEvents: "none",
        zIndex: 20,
      }}
    />
  );
}
