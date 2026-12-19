"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  EyeOff,
  GitGraph,
  UserCheck,
  X,
} from "lucide-react";
import { TopNav } from "@/components/TopNav";
import { BlindOrganizerPanel } from "@/components/room/BlindOrganizerPanel";
import { MaskedCycleGraph } from "@/components/room/MaskedCycleGraph";
import { ParticipantViewPanel } from "@/components/room/ParticipantViewPanel";
import { santaApi } from "@/lib/api";
import { subscribeCognitoAuth } from "@/lib/cognito";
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

function RoomWorkspaceInner({ initialView }: { initialView: string | null }) {
  const params = useParams<{ code: string }>();
  const code = String(params?.code || "DEMO-26").toUpperCase();
  const { soundEnabled } = useThemeSettings();

  const initialTab: WorkspaceTab =
    initialView === "participant" ||
    initialView === "graph" ||
    initialView === "organizer"
      ? initialView
      : "organizer";

  const [tab, setTab] = useState<WorkspaceTab>(initialTab);
  const [room, setRoom] = useState<BlindRoomView | null>(null);
  const [activeUserId, setActiveUserId] = useState<string>("");
  const [selfView, setSelfView] = useState<ParticipantSelfView | null>(null);
  const [busy, setBusy] = useState(false);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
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
    const fetchRoom = async () => {
      try {
        setLoadError(null);
        const data = await santaApi.getBlindRoomView(code);
        if (cancelled) return;
        setRoom(data);
        await loadSelf(data);
      } catch (err) {
        if (cancelled) return;
        setLoadError(
          err instanceof Error ? err.message : "Failed to load room."
        );
      }
    };
    fetchRoom();
    const unsubAuth = subscribeCognitoAuth(() => {
      fetchRoom();
    });
    return () => {
      cancelled = true;
      unsubAuth();
    };
  }, [code, loadSelf]);

  const showNotice = (msg: string) => {
    setErrorMsg(null);
    setBannerMsg(msg);
    setTimeout(() => setBannerMsg(null), 4000);
  };

  const handleActionError = (err: unknown, fallback: string) => {
    playFrostChime("error", soundEnabled);
    setErrorMsg(err instanceof Error ? err.message : fallback);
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
    setErrorMsg(null);
    try {
      const updated = await santaApi.updateRoomBudget(code, budget);
      setRoom(updated);
      playFrostChime("click", soundEnabled);
    } catch (err) {
      handleActionError(err, "Failed to update budget.");
    } finally {
      setBusy(false);
    }
  };

  const handleAddParticipant = async (name: string) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await santaApi.joinRoom(code, { name });
      setRoom(res.room);
      await loadSelf(res.room, activeUserId);
      playFrostChime("click", soundEnabled);
    } catch (err) {
      handleActionError(err, "Failed to add participant.");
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
    setErrorMsg(null);
    try {
      const updated = await santaApi.addExclusion(code, rule);
      setRoom(updated);
      playFrostChime("click", soundEnabled);
    } catch (err) {
      handleActionError(err, "Failed to add exclusion rule.");
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveExclusion = async (ruleId: string) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const updated = await santaApi.removeExclusion(code, ruleId);
      setRoom(updated);
      playFrostChime("click", soundEnabled);
    } catch (err) {
      handleActionError(err, "Failed to remove exclusion rule.");
    } finally {
      setBusy(false);
    }
  };

  const handleRunDraw = async () => {
    setBusy(true);
    setErrorMsg(null);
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
    } catch (err) {
      handleActionError(err, "Failed to run smart draw.");
    } finally {
      setBusy(false);
    }
  };

  const handleSimulateDropout = async (droppedId: string) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await santaApi.repairRoomDropout(code, droppedId);
      setRoom(res.room);
      await loadSelf(res.room, activeUserId);
      playFrostChime(res.ok ? "ice-crack" : "error", soundEnabled);
      showNotice(res.summary);
      if (res.ok) {
        setTab("graph");
      }
    } catch (err) {
      handleActionError(err, "Failed to repair dropout.");
    } finally {
      setBusy(false);
    }
  };

  const handleSelectUser = async (id: string) => {
    setActiveUserId(id);
    setErrorMsg(null);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(`sss_active_user_${code}`, id);
    }
    try {
      const sv = await santaApi.getParticipantSelfView(code, id);
      setSelfView(sv);
    } catch (err) {
      handleActionError(err, "Failed to load participant view.");
    }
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
              {room && (
                <span className="frost-pill font-mono-code rounded-full px-3 py-1 text-xs text-[var(--text-secondary)]">
                  {room.participants.filter((p) => p.status !== "DROPPED").length} of{" "}
                  {room.maxPlayers ?? room.seatCapacity ?? 6} seats filled
                </span>
              )}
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

        {errorMsg && (
          <div className="frost-card flex items-center justify-between gap-3 rounded-2xl border-rose-400/50 bg-rose-950/50 px-4 py-3 text-xs font-semibold text-rose-100">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-300" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="rounded-lg p-1 text-rose-200/75 hover:bg-white/10 hover:text-white"
              aria-label="Dismiss error"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {bannerMsg && (
          <div className="frost-card font-mono-code rounded-2xl border-amber-400/40 px-4 py-3 text-xs font-semibold text-amber-200">
            {bannerMsg}
          </div>
        )}

        {loadError ? (
          <div className="frost-card rounded-3xl p-8 text-center space-y-4">
            <AlertTriangle className="mx-auto h-8 w-8 text-rose-400" />
            <div className="text-base font-bold text-white">{loadError}</div>
            <Link
              href="/"
              className="cta-primary inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-xs font-bold"
            >
              Back to Home
            </Link>
          </div>
        ) : !room ? (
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
              try {
                const sv = await santaApi.saveVibe(code, activeUserId, vibe);
                setSelfView(sv);
                setRoom(await santaApi.getBlindRoomView(code));
                if (sv?.rewardGranted && sv.rewardAmount) {
                  showNotice(`+${sv.rewardAmount} Candy Coins earned for Vibe Check!`);
                }
              } catch (err) {
                handleActionError(err, "Failed to save vibe tags.");
              }
            }}
            onSaveWishlist={async (items: WishlistItem[]) => {
              try {
                const sv = await santaApi.saveWishlist(code, activeUserId, items);
                setSelfView(sv);
                setRoom(await santaApi.getBlindRoomView(code));
                if (sv?.rewardGranted && sv.rewardAmount) {
                  showNotice(`+${sv.rewardAmount} Candy Coins earned for Wishlist!`);
                }
              } catch (err) {
                handleActionError(err, "Failed to save wishlist.");
              }
            }}
            onRevealSelf={async () => {
              try {
                const sv = await santaApi.revealSelf(code, activeUserId);
                setSelfView(sv);
              } catch (err) {
                handleActionError(err, "Failed to unwrap match.");
              }
            }}
            onUpdateGiftStatus={async (status: GiftStatus) => {
              try {
                const sv = await santaApi.updateGiftStatus(code, activeUserId, status);
                setSelfView(sv);
                setRoom(await santaApi.getBlindRoomView(code));
              } catch (err) {
                handleActionError(err, "Failed to update gift status.");
              }
            }}
            onSendWhisper={async (channel, text) => {
              try {
                const sv = await santaApi.sendWhisper(
                  code,
                  activeUserId,
                  channel,
                  text
                );
                setSelfView(sv);
                if (sv?.rewardGranted && sv.rewardAmount) {
                  showNotice(`+${sv.rewardAmount} Candy Coins earned for Whisper Q&A!`);
                }
              } catch (err) {
                handleActionError(err, "Failed to send whisper.");
              }
            }}
            onSaveClues={async (clues) => {
              try {
                const sv = await santaApi.saveClues(code, activeUserId, clues);
                setSelfView(sv);
                if (sv?.rewardGranted && sv.rewardAmount) {
                  showNotice(`+${sv.rewardAmount} Candy Coins earned for leaving 3 Clues!`);
                }
              } catch (err) {
                handleActionError(err, "Failed to save clues.");
              }
            }}
            onGuessSanta={async (action, guessedGiverId) => {
              try {
                const res = await santaApi.guessSanta(
                  code,
                  activeUserId,
                  action,
                  guessedGiverId
                );
                setSelfView(res.self);
                setRoom(res.room);
                return { correct: res.correct };
              } catch (err) {
                handleActionError(err, "Failed to submit guess.");
                return {};
              }
            }}
            onGiftHeart={async (receiverId: string) => {
              try {
                const res = await santaApi.giftHeart(code, activeUserId, receiverId);
                setSelfView(res.self);
                setRoom(res.room);
                playFrostChime("celebrate", soundEnabled);
                showNotice("Anonymous +1 Heart lifeline sent (-50 Candy Coins).");
              } catch (err) {
                handleActionError(err, "Unable to send Mystery Lifeline.");
                throw err;
              }
            }}
            onDismissLifeline={async () => {
              try {
                const sv = await santaApi.dismissLifelineNotice(code, activeUserId);
                setSelfView(sv);
              } catch (err) {
                handleActionError(err, "Failed to dismiss notice.");
              }
            }}
          />
        )}
      </main>
    </div>
  );
}

function RoomWorkspaceWithParams() {
  const searchParams = useSearchParams();
  const view = searchParams.get("view");
  return <RoomWorkspaceInner key={view ?? "organizer"} initialView={view} />;
}

export default function RoomWorkspacePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-center text-sm text-[var(--text-secondary)]">
          Loading Secret Santa workspace...
        </div>
      }
    >
      <RoomWorkspaceWithParams />
    </Suspense>
  );
}
