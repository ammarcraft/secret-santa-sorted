"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Lock,
  Play,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserMinus,
  UserPlus,
} from "lucide-react";
import type { BlindRoomView, BudgetConfig, ExclusionDirection } from "@/lib/types";
import {
  analyzeExclusionFeasibility,
  isDuplicateExclusionRule,
} from "@/lib/solver";
import { SnowLedgeCap } from "@/components/SnowLedgeCap";
import { openCognitoAuthModal } from "@/components/CognitoAuthModal";
import { isCognitoConfigured } from "@/lib/cognito";

interface Props {
  room: BlindRoomView;
  busy: boolean;
  onUpdateBudget: (budget: BudgetConfig) => Promise<void>;
  onAddParticipant: (name: string) => Promise<void>;
  onAddExclusion: (rule: {
    fromId: string;
    toId: string;
    direction: ExclusionDirection;
    label: string;
  }) => Promise<void>;
  onRemoveExclusion: (ruleId: string) => Promise<void>;
  onRunDraw: () => Promise<void>;
  onSimulateDropout: (droppedId: string) => Promise<void>;
}

const PRESETS: { id: BudgetConfig["preset"]; label: string; amount: number }[] = [
  { id: "hostel", label: "₹300 Hostel", amount: 300 },
  { id: "campus", label: "₹500 Campus", amount: 500 },
  { id: "remote", label: "₹1,000 Remote", amount: 1000 },
];

const RULE_TAGS = ["Roommates", "Couples", "Last Year", "Custom"];

export function BlindOrganizerPanel({
  room,
  busy,
  onUpdateBudget,
  onAddParticipant,
  onAddExclusion,
  onRemoveExclusion,
  onRunDraw,
  onSimulateDropout,
}: Props) {
  const activeMembers = useMemo(
    () => room.participants.filter((p) => p.status !== "DROPPED"),
    [room.participants]
  );
  const maxPlayers = room.maxPlayers ?? room.seatCapacity ?? 6;
  const isRoomFull = activeMembers.length >= maxPlayers;

  const [customAmount, setCustomAmount] = useState(String(room.budget.amountInr));
  const [newFriendName, setNewFriendName] = useState("");
  const [fromId, setFromId] = useState(activeMembers[0]?.id ?? "");
  const [toId, setToId] = useState(activeMembers[1]?.id ?? "");
  const [direction, setDirection] = useState<ExclusionDirection>("mutual");
  const [ruleLabel, setRuleLabel] = useState("Roommates");
  const [dropTargetId, setDropTargetId] = useState(activeMembers[1]?.id ?? "");

  const effectiveFromId = activeMembers.some((m) => m.id === fromId)
    ? fromId
    : activeMembers[0]?.id ?? "";
  const effectiveToId = activeMembers.some((m) => m.id === toId)
    ? toId
    : activeMembers[1]?.id ?? activeMembers[0]?.id ?? "";
  const effectiveDropId = activeMembers.some((m) => m.id === dropTargetId)
    ? dropTargetId
    : activeMembers[1]?.id ?? activeMembers[0]?.id ?? "";

  const diagnostics = useMemo(
    () => analyzeExclusionFeasibility(room.participants, room.exclusions),
    [room.participants, room.exclusions]
  );

  const duplicateRuleActive = isDuplicateExclusionRule(
    room.exclusions,
    effectiveFromId,
    effectiveToId,
    direction
  );

  const hasConflict = !diagnostics.feasible || room.status === "CONFLICT";
  const isLockedNonOwner = Boolean(room.organizerProtected && !room.isOwner);
  const controlsDisabled = busy || isLockedNonOwner;

  const statusColor = hasConflict
    ? "var(--status-conflict)"
    : room.status === "DRAW_ACTIVE"
    ? "var(--status-active)"
    : "var(--status-waiting)";

  const statusText = hasConflict
    ? "⚠ CONSTRAINT CONFLICT · ACTION REQUIRED"
    : room.status === "DRAW_ACTIVE"
    ? "✓ BLIND DRAW ACTIVE · ZERO PAIR EXPOSURE"
    : "● WAITING FOR DRAW";

  const handleAddRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !effectiveFromId ||
      !effectiveToId ||
      effectiveFromId === effectiveToId ||
      duplicateRuleActive
    ) {
      return;
    }
    await onAddExclusion({
      fromId: effectiveFromId,
      toId: effectiveToId,
      direction,
      label: ruleLabel,
    });
  };

  const handleSwitchSuggestedToOneWay = async () => {
    const s = diagnostics.suggestedRule;
    if (!s || !s.canConvertToDirected || busy) return;
    await onRemoveExclusion(s.id);
    await onAddExclusion({
      fromId: s.fromId,
      toId: s.toId,
      direction: "directed",
      label: s.label || "Custom",
    });
  };

  const findRuleBetween = (a: string, b: string) =>
    room.exclusions.find(
      (r) =>
        (r.fromId === a && r.toId === b) ||
        (r.direction === "mutual" && r.fromId === b && r.toId === a)
    );

  const handleMatrixCellClick = async (rowId: string, colId: string) => {
    if (rowId === colId || busy) return;
    const existing = findRuleBetween(rowId, colId);
    if (existing) {
      await onRemoveExclusion(existing.id);
    } else {
      await onAddExclusion({
        fromId: rowId,
        toId: colId,
        direction: "mutual",
        label: ruleLabel,
      });
    }
  };

  const deadlockedSet = new Set(diagnostics.deadlockedIds);

  return (
    <div className="space-y-6">
      {/* Top Status & Action Bar */}
      <div className="frost-card relative overflow-visible rounded-3xl">
        <SnowLedgeCap inset={20} />
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-t-[23px] px-5 py-2.5 text-xs font-bold text-white"
          style={{ backgroundColor: statusColor }}
        >
          <span className="font-mono-code tracking-wider">{statusText}</span>
          <div className="flex flex-wrap items-center gap-2">
            {room.organizerProtected && (
              <span className="font-mono-code inline-flex items-center gap-1 rounded-full bg-black/30 px-2.5 py-0.5 text-[10px] font-bold text-white">
                <Lock className="h-3 w-3 text-amber-300" />
                Cognito Protected
              </span>
            )}
            <span className="font-mono-code text-[11px] opacity-90">
              {activeMembers.length} / {maxPlayers} SEATS · {room.exclusions.length} RULES
            </span>
          </div>
        </div>

        {isLockedNonOwner && (
          <div className="mx-5 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/40 bg-amber-950/40 px-4 py-2.5 text-xs text-amber-100">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 shrink-0 text-amber-300" />
              <span>
                Organizer controls locked — sign in with the owner Cognito account to
                run draw or edit rules.
              </span>
            </div>
            {isCognitoConfigured() && (
              <button
                type="button"
                onClick={() => openCognitoAuthModal()}
                className="frost-pill rounded-xl px-3 py-1 text-[11px] font-bold text-white hover:bg-white/15"
              >
                Organizer Sign-In
              </button>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 p-5 sm:p-6 lg:grid-cols-12">
          {/* Budget Controls */}
          <div className="space-y-3 lg:col-span-7">
            <div className="flex items-center justify-between">
              <h3 className="font-mono-code text-xs font-bold tracking-wider text-[var(--text-secondary)]">
                INR BUDGET &amp; SHIPPING BUFFER
              </h3>
              <span className="font-mono-code text-sm font-bold text-[var(--accent-hex)]">
                ₹{room.budget.amountInr}
                {room.budget.includeShippingBuffer ? " + ₹100 ship" : ""}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {PRESETS.map((p) => {
                const active =
                  room.budget.preset === p.id &&
                  room.budget.amountInr === p.amount;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={controlsDisabled}
                    onClick={() => {
                      setCustomAmount(String(p.amount));
                      onUpdateBudget({
                        ...room.budget,
                        preset: p.id,
                        amountInr: p.amount,
                      });
                    }}
                    className={`font-mono-code rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      active
                        ? "border-[var(--accent-hex)] bg-amber-500/20 text-white"
                        : "border-white/15 bg-black/25 text-[var(--text-secondary)] hover:border-white/35"
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}

              <div className="flex items-center gap-1 rounded-xl border border-white/15 bg-black/25 px-2.5 py-1.5">
                <span className="font-mono-code text-xs text-white/60">₹</span>
                <input
                  type="number"
                  min={100}
                  step={50}
                  disabled={controlsDisabled}
                  value={customAmount}
                  onChange={(e) => setCustomAmount(e.target.value)}
                  onBlur={() => {
                    const parsed = Math.max(50, Number(customAmount) || 500);
                    onUpdateBudget({
                      ...room.budget,
                      preset: "custom",
                      amountInr: parsed,
                    });
                  }}
                  aria-label="Custom INR budget"
                  className="font-mono-code w-full bg-transparent text-xs font-semibold text-white focus:outline-none"
                />
              </div>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2.5 pt-1 text-xs text-[var(--text-secondary)]">
              <input
                type="checkbox"
                disabled={controlsDisabled}
                checked={room.budget.includeShippingBuffer}
                onChange={(e) =>
                  onUpdateBudget({
                    ...room.budget,
                    includeShippingBuffer: e.target.checked,
                  })
                }
                className="h-4 w-4 rounded border-white/30 bg-black/30 accent-amber-500"
              />
              <span>Include ₹100 shipping buffer for remote friends</span>
            </label>
          </div>

          {/* Primary Organizer Actions */}
          <div className="flex flex-col justify-between gap-3 border-t border-white/10 pt-4 lg:col-span-5 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
            <button
              type="button"
              disabled={controlsDisabled || activeMembers.length < 3 || !diagnostics.feasible}
              onClick={onRunDraw}
              className="cta-primary flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Play className="h-4 w-4 fill-current" />
              {!diagnostics.feasible
                ? "Resolve Conflict to Run Draw"
                : room.drawMeta.hasDraw
                ? "Re-Run Blind Smart Draw"
                : "Run Smart Draw"}
            </button>

            <div className="flex items-center gap-2">
              <select
                value={effectiveDropId}
                onChange={(e) => setDropTargetId(e.target.value)}
                disabled={!room.drawMeta.hasDraw || activeMembers.length <= 3}
                aria-label="Select participant for dropout simulation"
                className="frost-input flex-1 rounded-xl px-3 py-2 text-xs"
              >
                {activeMembers.map((m) => (
                  <option key={m.id} value={m.id} className="bg-zinc-900 text-white">
                    Drop {m.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={
                  controlsDisabled ||
                  !room.drawMeta.hasDraw ||
                  !effectiveDropId ||
                  activeMembers.length <= 3
                }
                onClick={() => onSimulateDropout(effectiveDropId)}
                className="frost-pill inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-amber-300 transition hover:bg-white/15 disabled:opacity-40"
              >
                <UserMinus className="h-3.5 w-3.5" />
                Simulate Dropout
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Live Conflict Diagnostics Banner (shows proactively or after draw conflict) */}
      {(hasConflict || room.lastConflict) && (
        <div className="frost-card relative overflow-visible rounded-2xl border-rose-400/50 bg-rose-950/40 p-5">
          <SnowLedgeCap inset={16} />
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            <div className="flex-1 space-y-3">
              <div className="space-y-1">
                <div className="text-sm font-bold text-white">
                  {diagnostics.messages[0] ??
                    room.lastConflict?.summary ??
                    "No valid Secret Santa matching satisfies all exclusion rules."}
                </div>
                {diagnostics.messages.length > 1 && (
                  <ul className="space-y-1 text-xs text-rose-200">
                    {diagnostics.messages.slice(1).map((msg, i) => (
                      <li key={i}>• {msg}</li>
                    ))}
                  </ul>
                )}
              </div>

              {diagnostics.suggestedRule && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={controlsDisabled}
                    onClick={() => onRemoveExclusion(diagnostics.suggestedRule!.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300/45 bg-rose-500/25 px-3 py-1.5 text-xs font-bold text-rose-100 transition hover:bg-rose-500/35 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove {diagnostics.suggestedRule.fromName}{" "}
                    {diagnostics.suggestedRule.direction === "mutual" ? "↔" : "→"}{" "}
                    {diagnostics.suggestedRule.toName}
                  </button>

                  {diagnostics.suggestedRule.canConvertToDirected && (
                    <button
                      type="button"
                      disabled={controlsDisabled}
                      onClick={handleSwitchSuggestedToOneWay}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/45 bg-amber-500/20 px-3 py-1.5 text-xs font-bold text-amber-100 transition hover:bg-amber-500/30 disabled:opacity-50"
                    >
                      <ArrowRightLeft className="h-3.5 w-3.5" />
                      Switch to one-way (→)
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Visual Exclusion Matrix + Non-Leaking Audit Timeline */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="frost-card relative overflow-visible rounded-3xl p-5 sm:p-6 lg:col-span-7">
          <SnowLedgeCap inset={20} />
          <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-white">
                Visual Exclusion Matrix
              </h3>
              <p className="text-xs text-[var(--text-secondary)] opacity-75">
                Click any cell to toggle mutual block, or add directed one-way rules below.
              </p>
            </div>
            <div className="flex gap-1.5">
              {RULE_TAGS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setRuleLabel(tag)}
                  className={`font-mono-code rounded-lg px-2 py-1 text-[10px] font-semibold transition ${
                    ruleLabel === tag
                      ? "bg-amber-500/25 text-amber-200 border border-amber-400/40"
                      : "bg-black/25 text-white/60 border border-white/10"
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>

          {/* Clickable Grid Matrix with Deadlock Row/Column Highlights */}
          <div className="overflow-x-auto pb-1">
            <table className="w-full border-collapse text-center">
              <thead>
                <tr>
                  <th className="p-1.5 text-left font-mono-code text-[10px] text-white/50">
                    GIVER \ REC
                  </th>
                  {activeMembers.map((col) => {
                    const colIn = diagnostics.inCounts[col.id] ?? 0;
                    const colDeadlocked = deadlockedSet.has(col.id) || colIn === 0;
                    return (
                      <th
                        key={col.id}
                        className={`p-1.5 font-mono-code text-[11px] font-semibold ${
                          colDeadlocked
                            ? "text-rose-300"
                            : "text-[var(--text-secondary)]"
                        }`}
                      >
                        <div>{col.name.slice(0, 6)}</div>
                        {colIn === 0 && (
                          <div className="text-[9px] font-bold text-rose-400">
                            0 in
                          </div>
                        )}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {activeMembers.map((row) => {
                  const rowOut = diagnostics.outCounts[row.id] ?? 0;
                  const rowDeadlocked = deadlockedSet.has(row.id);
                  return (
                    <tr
                      key={row.id}
                      className={rowDeadlocked ? "bg-rose-500/5" : undefined}
                    >
                      <td className="p-1.5 text-left font-mono-code text-[11px] font-semibold">
                        <div
                          className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 ${
                            rowDeadlocked
                              ? "border border-rose-400/50 bg-rose-500/15 text-rose-200"
                              : "text-white"
                          }`}
                        >
                          <span>{row.name}</span>
                          {rowOut === 0 && (
                            <span className="rounded bg-rose-500/30 px-1 py-0.5 text-[9px] font-bold text-rose-200">
                              0 left
                            </span>
                          )}
                        </div>
                      </td>
                      {activeMembers.map((col) => {
                        const isSelf = row.id === col.id;
                        const rule = !isSelf
                          ? findRuleBetween(row.id, col.id)
                          : undefined;
                        const blockedThisWay =
                          rule &&
                          (rule.direction === "mutual" ||
                            (rule.fromId === row.id && rule.toId === col.id));
                        return (
                          <td key={col.id} className="p-1">
                            <button
                              type="button"
                              disabled={isSelf || controlsDisabled}
                              onClick={() => handleMatrixCellClick(row.id, col.id)}
                              title={
                                isSelf
                                  ? "Self-draw always blocked"
                                  : blockedThisWay
                                  ? `${row.name} × ${col.name} (${rule?.label || "Blocked"}) — click to remove`
                                  : `Allow ${row.name} -> ${col.name} — click to block`
                              }
                              className={`h-8 w-full min-w-[38px] rounded-lg border font-mono-code text-[11px] font-bold transition ${
                                isSelf
                                  ? "cursor-not-allowed border-white/5 bg-white/5 text-white/25"
                                  : blockedThisWay
                                  ? "border-rose-400/50 bg-rose-500/25 text-rose-200 hover:bg-rose-500/35"
                                  : "border-white/10 bg-black/20 text-emerald-300/60 hover:border-amber-400/40 hover:text-white"
                              }`}
                            >
                              {isSelf ? "—" : blockedThisWay ? "✕" : "✓"}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Directed / Custom Rule Adder with Duplicate Guard */}
          <div className="space-y-2 pt-1">
            <form
              onSubmit={handleAddRule}
              className="grid grid-cols-1 gap-2 sm:grid-cols-12"
            >
              <select
                value={effectiveFromId}
                onChange={(e) => setFromId(e.target.value)}
                className="frost-input rounded-xl px-2.5 py-2 text-xs sm:col-span-3"
              >
                {activeMembers.map((m) => (
                  <option key={m.id} value={m.id} className="bg-zinc-900">
                    {m.name}
                  </option>
                ))}
              </select>

              <select
                value={direction}
                onChange={(e) => setDirection(e.target.value as ExclusionDirection)}
                className="frost-input font-mono-code rounded-xl px-2.5 py-2 text-xs sm:col-span-3"
              >
                <option value="mutual" className="bg-zinc-900">
                  ↔ Mutual
                </option>
                <option value="directed" className="bg-zinc-900">
                  → One-Way
                </option>
              </select>

              <select
                value={effectiveToId}
                onChange={(e) => setToId(e.target.value)}
                className="frost-input rounded-xl px-2.5 py-2 text-xs sm:col-span-3"
              >
                {activeMembers.map((m) => (
                  <option key={m.id} value={m.id} className="bg-zinc-900">
                    {m.name}
                  </option>
                ))}
              </select>

              <button
                type="submit"
                disabled={
                  controlsDisabled ||
                  effectiveFromId === effectiveToId ||
                  duplicateRuleActive
                }
                className="frost-pill inline-flex items-center justify-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold text-white hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-40 sm:col-span-3"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Rule
              </button>
            </form>

            {duplicateRuleActive && (
              <div className="font-mono-code text-[11px] text-amber-300">
                Rule already active for this pair and direction.
              </div>
            )}
          </div>

          {/* Active Rules Pills */}
          {room.exclusions.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {room.exclusions.map((r) => {
                const fromName =
                  room.participants.find((p) => p.id === r.fromId)?.name ?? r.fromId;
                const toName =
                  room.participants.find((p) => p.id === r.toId)?.name ?? r.toId;
                return (
                  <span
                    key={r.id}
                    className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/25 px-3 py-1 text-xs text-white"
                  >
                    <span className="font-semibold">
                      {fromName} {r.direction === "mutual" ? "↔" : "→"} {toName}
                    </span>
                    {r.label && (
                      <span className="font-mono-code text-[10px] text-[var(--accent-hex)]">
                        {r.label}
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={controlsDisabled}
                      onClick={() => onRemoveExclusion(r.id)}
                      className="text-white/50 hover:text-rose-300 disabled:opacity-35"
                      aria-label="Remove exclusion"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </span>
                );
              })}
            </div>
          )}

          {/* Inline Pre-Draw Feasibility Warning Under Matrix */}
          {!diagnostics.feasible && diagnostics.messages.length > 0 && (
            <div className="rounded-2xl border border-rose-400/40 bg-rose-950/35 px-3.5 py-2.5 text-xs text-rose-100 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-rose-200">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>Draw currently blocked:</span>
              </div>
              {diagnostics.messages.map((m, idx) => (
                <div key={idx} className="text-[11px] text-rose-200/90">
                  • {m}
                </div>
              ))}
            </div>
          )}
          </div>
        </div>

        {/* Non-Leaking Audit Timeline + Add Friend */}
        <div className="frost-card relative overflow-visible rounded-3xl p-5 sm:p-6 lg:col-span-5">
          <SnowLedgeCap inset={20} />
          <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">
              Blind Audit Timeline
            </h3>
            <span className="font-mono-code inline-flex items-center gap-1 text-[10px] text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              ZERO PAIR LEAK
            </span>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newFriendName.trim() || isRoomFull) return;
              await onAddParticipant(newFriendName.trim());
              setNewFriendName("");
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              disabled={isRoomFull}
              placeholder={
                isRoomFull
                  ? `Room full (${activeMembers.length}/${maxPlayers} seats)`
                  : "Add participant to room..."
              }
              value={newFriendName}
              onChange={(e) => setNewFriendName(e.target.value)}
              className="frost-input flex-1 rounded-xl px-3 py-2 text-xs disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={busy || isRoomFull || !newFriendName.trim()}
              className="frost-pill inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-white hover:bg-white/15 disabled:opacity-40"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Add
            </button>
          </form>

          <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
            {room.auditTimeline.map((evt) => (
              <div
                key={evt.id}
                className="rounded-xl border border-white/10 bg-black/25 px-3.5 py-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-code text-[10px] font-bold tracking-wider text-[var(--accent-hex)]">
                    {evt.type}
                  </span>
                  <span className="font-mono-code text-[10px] text-white/45">
                    {new Date(evt.timestamp).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  {evt.message}
                </p>
              </div>
            ))}
          </div>

          {room.participants.some((p) => p.status === "DROPPED") && (
            <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-xs text-amber-200">
              <div className="flex items-center gap-1.5 font-semibold">
                <ShieldAlert className="h-3.5 w-3.5" />
                Dropped out:
              </div>
              <div className="font-mono-code mt-1 text-[11px]">
                {room.participants
                  .filter((p) => p.status === "DROPPED")
                  .map((p) => p.name)
                  .join(", ")}
              </div>
            </div>
          )}

          {room.drawMeta.lastRepairStats && (
            <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
              <div className="flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {room.drawMeta.lastRepairStats.changedCount} changed ·{" "}
                {room.drawMeta.lastRepairStats.unaffectedCount} unaffected
              </div>
            </div>
          )}
          </div>
        </div>
      </div>
    </div>
  );
}
