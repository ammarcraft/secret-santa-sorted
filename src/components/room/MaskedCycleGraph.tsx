"use client";

import React, { useMemo, useState } from "react";
import { GitCommitHorizontal, ShieldCheck, Sparkles } from "lucide-react";
import type { BlindRoomView, MaskedEdge } from "@/lib/types";
import { SnowLedgeCap } from "@/components/SnowLedgeCap";

interface PositionedNode {
  maskedId: string;
  active: boolean;
  x: number;
  y: number;
  cycleIdx: number;
}

interface ComputedEdge extends MaskedEdge {
  pathD: string;
}

const NODE_RADIUS = 22;

function decomposeDisjointCycles(
  rawNodes: { maskedId: string; active: boolean }[],
  rawEdges: MaskedEdge[]
): string[][] {
  const nextMap = new Map<string, string>();
  for (const e of rawEdges) {
    nextMap.set(e.fromMasked, e.toMasked);
  }

  const visited = new Set<string>();
  const cycles: string[][] = [];

  for (const node of rawNodes) {
    if (visited.has(node.maskedId)) continue;
    const cycle: string[] = [];
    let curr: string | undefined = node.maskedId;
    while (curr && !visited.has(curr)) {
      visited.add(curr);
      cycle.push(curr);
      curr = nextMap.get(curr);
    }
    if (cycle.length > 0) {
      cycles.push(cycle);
    }
  }

  cycles.sort((a, b) => b.length - a.length);
  return cycles;
}

export function MaskedCycleGraph({ room }: { room: BlindRoomView }) {
  const [selectedMaskedId, setSelectedMaskedId] = useState<string | null>(null);

  const { nodes, edges, cycles, svgWidth, svgHeight } = useMemo(() => {
    const rawNodes = room.drawMeta.maskedNodes;
    const rawEdges = room.drawMeta.maskedEdges;
    const foundCycles = decomposeDisjointCycles(rawNodes, rawEdges);

    const activeByMasked = new Map(rawNodes.map((n) => [n.maskedId, n.active]));
    const positioned: PositionedNode[] = [];
    const cycleCenters = new Map<number, { cx: number; cy: number; count: number }>();

    const width = 540;
    let height = 380;

    if (foundCycles.length <= 1) {
      const cycle = foundCycles[0] ?? rawNodes.map((r) => r.maskedId);
      const count = cycle.length;
      const cx = width / 2;
      const cy = height / 2;
      const radius =
        count <= 4 ? 114 : count <= 8 ? 136 : count <= 14 ? 148 : 156;
      cycleCenters.set(0, { cx, cy, count });

      cycle.forEach((maskedId, idx) => {
        const angle = -Math.PI / 2 + (idx / Math.max(1, count)) * Math.PI * 2;
        positioned.push({
          maskedId,
          active: activeByMasked.get(maskedId) ?? true,
          x: cx + Math.cos(angle) * radius,
          y: cy + Math.sin(angle) * radius,
          cycleIdx: 0,
        });
      });
    } else {
      const cols = 2;
      const rows = Math.ceil(foundCycles.length / cols);
      height = rows === 1 ? 360 : rows * 230;
      const cellW = width / cols;
      const cellH = height / rows;

      foundCycles.forEach((cycle, cIdx) => {
        const col = cIdx % cols;
        const row = Math.floor(cIdx / cols);
        const cx = col * cellW + cellW / 2;
        const cy = row * cellH + cellH / 2;
        const count = cycle.length;
        cycleCenters.set(cIdx, { cx, cy, count });

        if (count === 2) {
          // Wide vertical pair so opposing arcs bow cleanly left & right
          const gap = 58;
          positioned.push(
            {
              maskedId: cycle[0],
              active: activeByMasked.get(cycle[0]) ?? true,
              x: cx,
              y: cy - gap,
              cycleIdx: cIdx,
            },
            {
              maskedId: cycle[1],
              active: activeByMasked.get(cycle[1]) ?? true,
              x: cx,
              y: cy + gap,
              cycleIdx: cIdx,
            }
          );
        } else {
          const maxR = Math.min(cellW, cellH) * 0.36;
          const subR = Math.min(maxR, Math.max(58, count * 16));
          cycle.forEach((maskedId, idx) => {
            const angle = -Math.PI / 2 + (idx / count) * Math.PI * 2;
            positioned.push({
              maskedId,
              active: activeByMasked.get(maskedId) ?? true,
              x: cx + Math.cos(angle) * subR,
              y: cy + Math.sin(angle) * subR,
              cycleIdx: cIdx,
            });
          });
        }
      });
    }

    const byMasked = new Map(positioned.map((p) => [p.maskedId, p]));

    const computedEdges: ComputedEdge[] = rawEdges
      .map((e) => {
        const from = byMasked.get(e.fromMasked);
        const to = byMasked.get(e.toMasked);
        if (!from || !to) return null;

        const mx = (from.x + to.x) / 2;
        const my = (from.y + to.y) / 2;
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const len = Math.hypot(dx, dy) || 1;

        let ctrlX = mx;
        let ctrlY = my;

        const meta = cycleCenters.get(from.cycleIdx);
        if (meta && meta.count === 2) {
          // Symmetric opposing bow for 2-node loop (A->B bows one side, B->A bows opposite)
          const nx = -dy / len;
          const ny = dx / len;
          ctrlX = mx + nx * 42;
          ctrlY = my + ny * 42;
        } else if (meta) {
          // Bow gently outward away from the cycle center so arcs hug the perimeter cleanly
          const outDx = mx - meta.cx;
          const outDy = my - meta.cy;
          const outLen = Math.hypot(outDx, outDy) || 1;
          const bulge = meta.count <= 4 ? 22 : meta.count <= 8 ? 16 : 10;
          ctrlX = mx + (outDx / outLen) * bulge;
          ctrlY = my + (outDy / outLen) * bulge;
        }

        // Trim start & end accurately outside node circle radius so arrowheads never tuck under nodes
        const startDx = ctrlX - from.x;
        const startDy = ctrlY - from.y;
        const startLen = Math.hypot(startDx, startDy) || 1;
        const startX = from.x + (startDx / startLen) * (NODE_RADIUS + 1);
        const startY = from.y + (startDy / startLen) * (NODE_RADIUS + 1);

        const endDx = to.x - ctrlX;
        const endDy = to.y - ctrlY;
        const endLen = Math.hypot(endDx, endDy) || 1;
        const targetX = to.x - (endDx / endLen) * (NODE_RADIUS + 7);
        const targetY = to.y - (endDy / endLen) * (NODE_RADIUS + 7);

        return {
          ...e,
          pathD: `M ${startX.toFixed(1)} ${startY.toFixed(1)} Q ${ctrlX.toFixed(
            1
          )} ${ctrlY.toFixed(1)} ${targetX.toFixed(1)} ${targetY.toFixed(1)}`,
        };
      })
      .filter((x): x is ComputedEdge => x !== null);

    return {
      nodes: positioned,
      edges: computedEdges,
      cycles: foundCycles,
      svgWidth: width,
      svgHeight: height,
    };
  }, [room.drawMeta.maskedNodes, room.drawMeta.maskedEdges]);

  const repairStats = room.drawMeta.lastRepairStats;
  const isSingleLoop = cycles.length <= 1;
  const cycleBreakdown =
    cycles.length <= 1
      ? `1 loop · ${nodes.length} nodes`
      : `${cycles.length} loops · ${cycles.map((c) => c.length).join(" + ")}`;

  return (
    <div className="frost-card relative overflow-visible rounded-3xl p-5 sm:p-6">
      <SnowLedgeCap inset={20} />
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
          {room.drawMeta.hasDraw && (
            <span className="font-mono-code inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/25 px-3 py-1 text-xs text-[var(--text-secondary)]">
              <GitCommitHorizontal className="h-3.5 w-3.5 text-[var(--accent-hex)]" />
              {isSingleLoop
                ? `Single Hamiltonian Cycle · ${cycleBreakdown}`
                : `Valid Derangement Cover · ${cycleBreakdown}`}
            </span>
          )}
          {repairStats && (
            <span className="font-mono-code inline-flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-amber-500/20 px-3.5 py-1 text-xs font-bold text-amber-200">
              <Sparkles className="h-3.5 w-3.5" />
              {repairStats.changedCount} changed · {repairStats.unaffectedCount} unaffected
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
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              className="h-auto w-full max-w-[540px]"
              role="img"
              aria-label="Masked Secret Santa cycle graph using anonymized P-IDs"
            >
              <defs>
                <marker
                  id="arrow-amber"
                  viewBox="0 0 10 10"
                  refX="6"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto"
                >
                  <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="var(--accent-hex)" />
                </marker>
                <marker
                  id="arrow-repaired"
                  viewBox="0 0 10 10"
                  refX="6"
                  refY="5"
                  markerWidth="6.5"
                  markerHeight="6.5"
                  orient="auto"
                >
                  <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#34D399" />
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
                    strokeWidth={edge.repaired ? 3 : isSelected ? 2.8 : 2.1}
                    strokeOpacity={dim ? 0.2 : edge.repaired ? 1 : 0.86}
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
                      r={NODE_RADIUS}
                      fill={active ? "rgba(245, 158, 11, 0.28)" : "rgba(18, 6, 10, 0.88)"}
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
