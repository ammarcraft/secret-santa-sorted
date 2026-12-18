"use client";

import React, { useMemo, useState } from "react";
import { GitCommitHorizontal, ShieldCheck, Sparkles } from "lucide-react";
import type { BlindRoomView } from "@/lib/types";
import { PixelSnowCap } from "@/components/PixelSnowCap";

export function MaskedCycleGraph({ room }: { room: BlindRoomView }) {
  const [selectedMaskedId, setSelectedMaskedId] = useState<string | null>(null);

  const { nodes, edges } = useMemo(() => {
    const rawNodes = room.drawMeta.maskedNodes;
    const n = rawNodes.length;
    const cx = 240;
    const cy = 200;
    const radius = n <= 4 ? 120 : 142;

    const positioned = rawNodes.map((node, idx) => {
      const angle = -Math.PI / 2 + (idx / Math.max(1, n)) * Math.PI * 2;
      return {
        ...node,
        x: cx + Math.cos(angle) * radius,
        y: cy + Math.sin(angle) * radius,
      };
    });

    const byMasked = new Map(positioned.map((p) => [p.maskedId, p]));

    const computedEdges = room.drawMeta.maskedEdges
      .map((e) => {
        const from = byMasked.get(e.fromMasked);
        const to = byMasked.get(e.toMasked);
        if (!from || !to) return null;

        // Smooth curved cubic/quadratic control point bent slightly inward/outward
        const mx = (from.x + to.x) / 2;
        const my = (from.y + to.y) / 2;
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const curveOffset = Math.min(42, len * 0.22);
        const ctrlX = mx + nx * curveOffset;
        const ctrlY = my + ny * curveOffset;

        // Trim endpoint slightly before node radius (24px) for clean arrowhead
        const endDx = to.x - ctrlX;
        const endDy = to.y - ctrlY;
        const endLen = Math.hypot(endDx, endDy) || 1;
        const targetX = to.x - (endDx / endLen) * 26;
        const targetY = to.y - (endDy / endLen) * 26;

        const startDx = ctrlX - from.x;
        const startDy = ctrlY - from.y;
        const startLen = Math.hypot(startDx, startDy) || 1;
        const startX = from.x + (startDx / startLen) * 24;
        const startY = from.y + (startDy / startLen) * 24;

        return {
          ...e,
          pathD: `M ${startX.toFixed(1)} ${startY.toFixed(1)} Q ${ctrlX.toFixed(
            1
          )} ${ctrlY.toFixed(1)} ${targetX.toFixed(1)} ${targetY.toFixed(1)}`,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    return { nodes: positioned, edges: computedEdges };
  }, [room.drawMeta.maskedNodes, room.drawMeta.maskedEdges]);

  const repairStats = room.drawMeta.lastRepairStats;

  return (
    <div className="frost-card relative rounded-3xl p-5 sm:p-6">
      <PixelSnowCap />

      <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
        <div>
          <div className="font-mono-code inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-[var(--accent-hex)]">
            <ShieldCheck className="h-3.5 w-3.5" />
            ANONYMIZED MASKED TOPOLOGY (P1..P{nodes.length})
          </div>
          <h3 className="mt-0.5 text-lg font-bold text-white">
            Masked Cycle Graph
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {repairStats ? (
            <span className="font-mono-code inline-flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-amber-500/20 px-3.5 py-1 text-xs font-bold text-amber-200">
              <Sparkles className="h-3.5 w-3.5" />
              {repairStats.changedCount} changed · {repairStats.unaffectedCount} unaffected
            </span>
          ) : (
            <span className="font-mono-code inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/25 px-3 py-1 text-xs text-[var(--text-secondary)]">
              <GitCommitHorizontal className="h-3.5 w-3.5 text-[var(--accent-hex)]" />
              {room.drawMeta.isHamiltonianCycle
                ? "Single Hamiltonian Cycle"
                : "Valid Derangement Cover"}
            </span>
          )}
        </div>
      </div>

      {!room.drawMeta.hasDraw ? (
        <div className="flex h-72 items-center justify-center rounded-2xl border border-dashed border-white/15 bg-black/20 text-sm text-[var(--text-secondary)]">
          Run Smart Draw in the Blind Organizer tab to render the masked cycle.
        </div>
      ) : (
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8 flex items-center justify-center rounded-2xl border border-white/10 bg-black/25 p-3">
            <svg
              viewBox="0 0 480 400"
              className="h-auto w-full max-w-[500px]"
              role="img"
              aria-label="Masked Secret Santa cycle graph using anonymized P-IDs"
            >
              <defs>
                <marker
                  id="arrow-amber"
                  viewBox="0 0 10 10"
                  refX="7"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--accent-hex)" />
                </marker>
                <marker
                  id="arrow-repaired"
                  viewBox="0 0 10 10"
                  refX="7"
                  refY="5"
                  markerWidth="7"
                  markerHeight="7"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#34D399" />
                </marker>
                <filter id="glow-amber" x="-30%" y="-30%" width="160%" height="160%">
                  <feGaussianBlur stdDeviation="3.5" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* Edges */}
              {edges.map((edge) => {
                const isSelected =
                  selectedMaskedId === edge.fromMasked ||
                  selectedMaskedId === edge.toMasked;
                const dim = selectedMaskedId && !isSelected;

                return (
                  <path
                    key={`${edge.fromMasked}->${edge.toMasked}`}
                    d={edge.pathD}
                    fill="none"
                    stroke={edge.repaired ? "#34D399" : "var(--accent-hex)"}
                    strokeWidth={edge.repaired ? 3.2 : isSelected ? 2.8 : 2}
                    strokeOpacity={dim ? 0.2 : edge.repaired ? 1 : 0.82}
                    filter="url(#glow-amber)"
                    markerEnd={
                      edge.repaired ? "url(#arrow-repaired)" : "url(#arrow-amber)"
                    }
                    className={edge.repaired ? "animate-repaired-edge" : ""}
                  />
                );
              })}

              {/* Masked Nodes */}
              {nodes.map((node) => {
                const active = selectedMaskedId === node.maskedId;
                return (
                  <g
                    key={node.maskedId}
                    transform={`translate(${node.x}, ${node.y})`}
                    onClick={() =>
                      setSelectedMaskedId((prev) =>
                        prev === node.maskedId ? null : node.maskedId
                      )
                    }
                    className="cursor-pointer"
                  >
                    <circle
                      r={24}
                      fill={active ? "rgba(245, 158, 11, 0.28)" : "rgba(18, 6, 10, 0.85)"}
                      stroke={active ? "#FFFFFF" : "var(--accent-hex)"}
                      strokeWidth={active ? 2.5 : 1.75}
                    />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="#FFFFFF"
                      className="font-mono-code text-xs font-bold select-none"
                    >
                      {node.maskedId}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="space-y-3 lg:col-span-4">
            <div className="rounded-2xl border border-white/10 bg-black/25 p-4 text-xs space-y-2">
              <div className="font-mono-code font-bold text-white">
                ZERO-LEAK GUARANTEE
              </div>
              <p className="text-[var(--text-secondary)] leading-relaxed opacity-85">
                Node labels (`P1`–`P{nodes.length}`) are shuffled per draw and never
                mapped to real names in organizer responses.
              </p>
            </div>

            {selectedMaskedId && (
              <div className="rounded-2xl border border-amber-400/35 bg-amber-500/10 p-4 text-xs">
                <div className="font-mono-code font-bold text-amber-200">
                  MASKED NODE {selectedMaskedId}
                </div>
                <div className="font-mono-code mt-1.5 text-white">
                  {edges
                    .filter(
                      (e) =>
                        e.fromMasked === selectedMaskedId ||
                        e.toMasked === selectedMaskedId
                    )
                    .map((e) => `${e.fromMasked} → ${e.toMasked}`)
                    .join("  ·  ")}
                </div>
              </div>
            )}

            <div className="rounded-2xl border border-white/10 bg-black/25 p-4 text-xs space-y-2">
              <div className="font-mono-code font-bold text-white">LEGEND</div>
              <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                <span
                  className="h-2.5 w-6 rounded-full"
                  style={{ backgroundColor: "var(--accent-hex)" }}
                />
                <span>Active Secret Santa arc</span>
              </div>
              <div className="flex items-center gap-2 text-emerald-300">
                <span className="h-2.5 w-6 rounded-full bg-emerald-400" />
                <span>Newly spliced / repaired edge</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
