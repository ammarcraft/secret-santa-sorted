"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Copy,
  EyeOff,
  GitGraph,
  UserCheck,
} from "lucide-react";
import { TopNav } from "@/components/TopNav";
import { BlindOrganizerPanel } from "@/components/room/BlindOrganizerPanel";
import { MaskedCycleGraph } from "@/components/room/MaskedCycleGraph";
import { ParticipantViewPanel } from "@/components/room/ParticipantViewPanel";
import { santaApi } from "@/lib/api";
import type {
  BlindRoomView,
  BudgetConfig,
  ExclusionDirection,
  GiftStatus,
  ParticipantSelfView,
  VibeTags,
  WishlistItem,
} from "@/lib/types";
import { useThemeSettings } from "@/components/ThemeProvider";
import { playFrostChime } from "@/lib/sound";

type WorkspaceTab = "organizer" | "graph" | "participant";

export default function RoomWorkspacePage() {
  const params = useParams<{ code: string }>();
  const code = String(params?.code || "DEMO-26").toUpperCase();
  const { soundEnabled } = useThemeSettings();

  const [tab, setTab] = useState<WorkspaceTab>("organizer");
  const [room, setRoom] = useState<BlindRoomView | null>(null);
  const [activeUserId, setActiveUserId] = useState<string>("");
  const [selfView, setSelfView] = useState<ParticipantSelfView | null>(null);
  const [busy, setBusy] = useState(false);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const loadSelf = useCallback(
    async (roomData: BlindRoomView, preferredId?: string) => {
      const activeMembers = roomData.participants.filter(
        (p) => p.status !== "DROPPED"
      );
      const savedId =
        typeof window !== "undefined"
          ? window.localStorage.getItem(`sss_active_user_${code}`)
          : null;
      const targetId =
        preferredId && activeMembers.some((m) => m.id === preferredId)
          ? preferredId
          : savedId && activeMembers.some((m) => m.id === savedId)
          ? savedId
          : activeMembers[0]?.id ?? "";

      setActiveUserId(targetId);
      if (targetId) {
        const sv = await santaApi.getParticipantSelfView(code, targetId);
        setSelfView(sv);
      } else {
        setSelfView(null);
      }
    },
    [code]
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const data = await santaApi.getBlindRoomView(code);
      if (cancelled) return;
      setRoom(data);
      await loadSelf(data);
    })();
    return () => {
      cancelled = true;
    };
  }, [code, loadSelf]);

  const showNotice = (msg: string) => {
    setBannerMsg(msg);
    setTimeout(() => setBannerMsg(null), 4000);
  };

  const handleCopyInviteLink = async () => {
    if (typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      playFrostChime("click", soundEnabled);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleUpdateBudget = async (budget: BudgetConfig) => {
    setBusy(true);
    try {
      const updated = await santaApi.updateRoomBudget(code, budget);
      setRoom(updated);
      playFrostChime("click", soundEnabled);
    } finally {
      setBusy(false);
    }
  };

  const handleAddParticipant = async (name: string) => {
    setBusy(true);
    try {
      const res = await santaApi.joinRoom(code, { name });
      setRoom(res.room);
      await loadSelf(res.room, activeUserId);
      playFrostChime("click", soundEnabled);
    } finally {
      setBusy(false);
    }
  };

  const handleAddExclusion = async (rule: {
    fromId: string;
    toId: string;
    direction: ExclusionDirection;
    label: string;
  }) => {
    setBusy(true);
    try {
      const updated = await santaApi.addExclusion(code, rule);
      setRoom(updated);
      playFrostChime("click", soundEnabled);
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveExclusion = async (ruleId: string) => {
    setBusy(true);
    try {
      const updated = await santaApi.removeExclusion(code, ruleId);
      setRoom(updated);
      playFrostChime("click", soundEnabled);
    } finally {
      setBusy(false);
    }
  };

  const handleRunDraw = async () => {
    setBusy(true);
    try {
      const res = await santaApi.runDraw(code);
      setRoom(res.room);
      await loadSelf(res.room, activeUserId);
      if (res.ok) {
        playFrostChime("celebrate", soundEnabled);
        showNotice("Blind draw locked. Masked cycle updated with zero pair exposure.");
      } else {
        playFrostChime("error", soundEnabled);
        showNotice(res.conflict?.summary ?? "Draw blocked by rules.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSimulateDropout = async (droppedId: string) => {
    setBusy(true);
    try {
      const res = await santaApi.repairRoomDropout(code, droppedId);
      setRoom(res.room);
      await loadSelf(res.room, activeUserId);
      playFrostChime(res.ok ? "ice-crack" : "error", soundEnabled);
      showNotice(res.summary);
      if (res.ok) {
        setTab("graph");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSelectUser = async (id: string) => {
    setActiveUserId(id);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(`sss_active_user_${code}`, id);
    }
    const sv = await santaApi.getParticipantSelfView(code, id);
    setSelfView(sv);
  };

  return (
    <div className="flex flex-1 flex-col">
      <TopNav roomCode={code} />

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        {/* Room Header + View Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <Link
                href="/"
                className="frost-pill inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs text-[var(--text-secondary)] hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Home
              </Link>
              <button
                type="button"
                onClick={handleCopyInviteLink}
                className="frost-pill font-mono-code inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-white hover:brightness-110"
              >
                <span>{code}</span>
                {copiedLink ? (
                  <Check className="h-3 w-3 text-emerald-400" />
                ) : (
                  <Copy className="h-3 w-3 text-[var(--accent-hex)]" />
                )}
              </button>
            </div>
            <h1 className="font-display text-2xl text-white sm:text-3xl">
              {room?.title ?? "Loading Circle..."}
            </h1>
          </div>

          {/* 3-Tab Switcher */}
          <div className="frost-pill flex flex-wrap gap-1 rounded-2xl p-1">
            {(
              [
                {
                  id: "organizer",
                  label: "Blind Organizer View",
                  icon: EyeOff,
                },
                {
                  id: "graph",
                  label: "Masked Cycle Graph",
                  icon: GitGraph,
                },
                {
                  id: "participant",
                  label: "Participant View",
                  icon: UserCheck,
                },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    playFrostChime("click", soundEnabled);
                    setTab(item.id);
                  }}
                  className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                    active
                      ? "cta-primary"
                      : "text-[var(--text-secondary)] hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {bannerMsg && (
          <div className="frost-card font-mono-code rounded-2xl border-amber-400/40 px-4 py-3 text-xs font-semibold text-amber-200">
            {bannerMsg}
          </div>
        )}

        {!room ? (
          <div className="frost-card rounded-3xl p-10 text-center text-sm text-[var(--text-secondary)]">
            Loading Secret Santa workspace...
          </div>
        ) : tab === "organizer" ? (
          <BlindOrganizerPanel
            room={room}
            busy={busy}
            onUpdateBudget={handleUpdateBudget}
            onAddParticipant={handleAddParticipant}
            onAddExclusion={handleAddExclusion}
            onRemoveExclusion={handleRemoveExclusion}
            onRunDraw={handleRunDraw}
            onSimulateDropout={handleSimulateDropout}
          />
        ) : tab === "graph" ? (
          <MaskedCycleGraph room={room} />
        ) : (
          <ParticipantViewPanel
            key={`${activeUserId}_${selfView?.cluesWrittenForReceiver.join("|") ?? "none"}`}
            room={room}
            activeUserId={activeUserId}
            selfView={selfView}
            onSelectUser={handleSelectUser}
            onSaveVibe={async (vibe: VibeTags) => {
              const sv = await santaApi.saveVibe(code, activeUserId, vibe);
              setSelfView(sv);
              setRoom(await santaApi.getBlindRoomView(code));
            }}
            onSaveWishlist={async (items: WishlistItem[]) => {
              const sv = await santaApi.saveWishlist(code, activeUserId, items);
              setSelfView(sv);
              setRoom(await santaApi.getBlindRoomView(code));
            }}
            onRevealSelf={async () => {
              const sv = await santaApi.revealSelf(code, activeUserId);
              setSelfView(sv);
            }}
            onUpdateGiftStatus={async (status: GiftStatus) => {
              const sv = await santaApi.updateGiftStatus(code, activeUserId, status);
              setSelfView(sv);
              setRoom(await santaApi.getBlindRoomView(code));
            }}
            onSendWhisper={async (channel, text) => {
              const sv = await santaApi.sendWhisper(
                code,
                activeUserId,
                channel,
                text
              );
              setSelfView(sv);
            }}
            onSaveClues={async (clues) => {
              const sv = await santaApi.saveClues(code, activeUserId, clues);
              setSelfView(sv);
            }}
            onGuessSanta={async (action, guessedGiverId) => {
              const res = await santaApi.guessSanta(
                code,
                activeUserId,
                action,
                guessedGiverId
              );
              setSelfView(res.self);
              setRoom(res.room);
              return { correct: res.correct };
            }}
          />
        )}
      </main>
    </div>
  );
}
