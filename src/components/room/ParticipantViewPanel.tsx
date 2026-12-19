"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Gift,
  Heart,
  HeartHandshake,
  HelpCircle,
  Lock,
  MessageCircle,
  Plus,
  Send,
  Snowflake,
  Sparkles,
  Star,
  Trash2,
  Trophy,
  Unlock,
  X,
} from "lucide-react";
import {
  HEART_GIFT_COST,
  MAX_GIFTS_RECEIVED_PER_PLAYER,
  MAX_GIFTS_SENT_PER_PLAYER,
  MAX_HEARTS,
} from "@/lib/economy";
import type {
  BlindRoomView,
  GiftStatus,
  ParticipantSelfView,
  VibeTags,
  WishlistItem,
} from "@/lib/types";
import { triggerSnowburst } from "@/components/SnowCanvas";
import { SnowLedgeCap } from "@/components/SnowLedgeCap";
import { useThemeSettings } from "@/components/ThemeProvider";
import { playFrostChime } from "@/lib/sound";

interface Props {
  room: BlindRoomView;
  activeUserId: string;
  selfView: ParticipantSelfView | null;
  onSelectUser: (id: string) => void;
  onSaveVibe: (vibe: VibeTags) => Promise<void>;
  onSaveWishlist: (items: WishlistItem[]) => Promise<void>;
  onRevealSelf: () => Promise<void>;
  onUpdateGiftStatus: (status: GiftStatus) => Promise<void>;
  onSendWhisper: (channel: "toReceiver" | "toSanta", text: string) => Promise<void>;
  onSaveClues: (clues: string[]) => Promise<void>;
  onGuessSanta: (
    action: "unlock" | "guess",
    guessedGiverId?: string
  ) => Promise<{ correct?: boolean }>;
  onGiftHeart: (receiverId: string) => Promise<void>;
  onDismissLifeline: () => Promise<void>;
}

const GIFT_STEPS: { id: GiftStatus; label: string }[] = [
  { id: "CLAIMED", label: "Claimed" },
  { id: "ORDERED", label: "Ordered" },
  { id: "SHIPPED", label: "Shipped" },
  { id: "UNDER_TREE", label: "Under the Tree" },
];

export function ParticipantViewPanel({
  room,
  activeUserId,
  selfView,
  onSelectUser,
  onSaveVibe,
  onSaveWishlist,
  onRevealSelf,
  onUpdateGiftStatus,
  onSendWhisper,
  onSaveClues,
  onGuessSanta,
  onGiftHeart,
  onDismissLifeline,
}: Props) {
  const { soundEnabled } = useThemeSettings();
  const activeMembers = room.participants.filter((p) => p.status !== "DROPPED");

  // Wishlist item form
  const [itemTitle, setItemTitle] = useState("");
  const [itemUrl, setItemUrl] = useState("");
  const [itemPrice, setItemPrice] = useState("499");
  const [itemPriority, setItemPriority] = useState(true);

  // Shattering animation state for ice seal
  const [shattering, setShattering] = useState(false);

  // Whispers & clues
  const [santaMsg, setSantaMsg] = useState("");
  const [receiverMsg, setReceiverMsg] = useState("");
  const [cluesDraft, setCluesDraft] = useState<string[]>(() => [
    selfView?.cluesWrittenForReceiver[0] ?? "",
    selfView?.cluesWrittenForReceiver[1] ?? "",
    selfView?.cluesWrittenForReceiver[2] ?? "",
  ]);
  const [cluesSavedToast, setCluesSavedToast] = useState(false);
  const [selectedSuspectId, setSelectedSuspectId] = useState(
    () => selfView?.incomingSantaClues.candidates[0]?.id ?? ""
  );
  const [guessFeedback, setGuessFeedback] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);
  const [popoverCoords, setPopoverCoords] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });
  const walletBtnRef = useRef<HTMLButtonElement | null>(null);
  const walletPopoverRef = useRef<HTMLDivElement | null>(null);
  const [confirmGiftTargetId, setConfirmGiftTargetId] = useState<string | null>(null);
  const [giftingId, setGiftingId] = useState<string | null>(null);
  const [lifelineFeedback, setLifelineFeedback] = useState<{
    kind: "ok" | "err";
    text: string;
  } | null>(null);

  const updatePopoverPosition = () => {
    const btn = walletBtnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const width = 288;
    const left = Math.max(
      12,
      Math.min(window.innerWidth - width - 12, rect.right - width)
    );
    const top = Math.min(window.innerHeight - 280, rect.bottom + 8);
    setPopoverCoords({ top: Math.max(12, top), left });
  };

  useEffect(() => {
    if (!walletOpen) return;

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        walletBtnRef.current?.contains(target) ||
        walletPopoverRef.current?.contains(target)
      ) {
        return;
      }
      setWalletOpen(false);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setWalletOpen(false);
    };

    const onViewportChange = () => {
      setWalletOpen(false);
    };

    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onViewportChange, { capture: true, passive: true });
    window.addEventListener("resize", onViewportChange, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onViewportChange, { capture: true });
      window.removeEventListener("resize", onViewportChange);
    };
  }, [walletOpen]);

  if (!selfView) {
    return (
      <div className="frost-card rounded-3xl p-8 text-center text-sm text-[var(--text-secondary)]">
        Select an active participant to preview their Secret Santa view.
      </div>
    );
  }

  const currentVibe: VibeTags = selfView.participant.vibeTags ?? {
    cozyVsTech: "Cozy",
    funnyVsUseful: "Useful",
    sweetVsPractical: "Sweet",
  };

  const handleVibePick = async (
    key: keyof VibeTags,
    val: VibeTags[keyof VibeTags]
  ) => {
    playFrostChime("click", soundEnabled);
    await onSaveVibe({
      ...currentVibe,
      [key]: val,
    } as VibeTags);
  };

  const handleAddWishlistItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemTitle.trim()) return;
    const next: WishlistItem[] = [
      ...selfView.participant.wishlist,
      {
        id: `w_${Date.now()}`,
        title: itemTitle.trim(),
        url: itemUrl.trim() || "https://amazon.in",
        priceInr: Math.max(50, Number(itemPrice) || 500),
        priority: itemPriority,
      },
    ];
    await onSaveWishlist(next);
    setItemTitle("");
    setItemUrl("");
    playFrostChime("click", soundEnabled);
  };

  const handleTogglePriority = async (id: string) => {
    const next = selfView.participant.wishlist.map((w) =>
      w.id === id ? { ...w, priority: !w.priority } : w
    );
    await onSaveWishlist(next);
  };

  const handleRemoveWishlist = async (id: string) => {
    const next = selfView.participant.wishlist.filter((w) => w.id !== id);
    await onSaveWishlist(next);
  };

  const handleIceShatter = async () => {
    if (!selfView.hasDraw || selfView.unwrapped || shattering) return;
    setShattering(true);
    playFrostChime("ice-crack", soundEnabled);
    setTimeout(async () => {
      await onRevealSelf();
      setShattering(false);
    }, 360);
  };

  const effectiveSuspectId =
    selectedSuspectId || selfView.incomingSantaClues.candidates[0]?.id || "";

  const handleGuessSubmit = async () => {
    if (!effectiveSuspectId) return;
    const res = await onGuessSanta("guess", effectiveSuspectId);
    if (res.correct) {
      playFrostChime("celebrate", soundEnabled);
      triggerSnowburst();
      setGuessFeedback("Bullseye! You guessed your Secret Santa!");
    } else if (res.correct === false) {
      playFrostChime("error", soundEnabled);
      setGuessFeedback("Not them — lost 1 heart.");
    }
  };

  const incoming = selfView.incomingSantaClues;
  const guessState = incoming.guessState;
  const totalClues = incoming.totalClues;
  const unlockedCount = Math.min(guessState.unlockedCount, totalClues);
  const outOfHearts = guessState.heartsLeft <= 0 || guessState.failed;
  const canUnlock =
    selfView.hasDraw &&
    totalClues > 0 &&
    unlockedCount < totalClues &&
    !guessState.solved &&
    !outOfHearts &&
    !unlocking;

  const handleUnlockNextClue = async () => {
    if (!canUnlock) return;
    setUnlocking(true);
    playFrostChime("click", soundEnabled);
    try {
      await onGuessSanta("unlock");
    } finally {
      setUnlocking(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Demo Friend Switcher + Candy Coins Wallet Pill */}
      <div className="frost-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="font-mono-code text-xs font-bold tracking-wider text-[var(--accent-hex)]">
            ACTIVE FRIEND VIEW
          </div>
          <div className="flex flex-wrap gap-1.5">
            {activeMembers.map((m) => {
              const active = m.id === activeUserId;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    playFrostChime("click", soundEnabled);
                    onSelectUser(m.id);
                  }}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "cta-primary"
                      : "frost-pill text-[var(--text-secondary)] hover:text-white"
                  }`}
                >
                  {m.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Candy Coins Wallet Pill */}
        <div className="relative">
          <button
            ref={walletBtnRef}
            type="button"
            aria-expanded={walletOpen}
            onClick={() => {
              playFrostChime("click", soundEnabled);
              if (!walletOpen) {
                updatePopoverPosition();
              }
              setWalletOpen((o) => !o);
            }}
            className="frost-pill font-mono-code inline-flex items-center gap-2 rounded-full border-amber-400/40 bg-amber-500/15 px-3.5 py-1.5 text-xs font-bold text-amber-100 transition hover:bg-amber-500/25"
          >
            <span aria-hidden="true">🍬</span>
            <span>{selfView.wallet.candyCoins} Candy Coins</span>
            {walletOpen ? (
              <ChevronUp className="h-3.5 w-3.5 text-amber-300" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 text-amber-300" />
            )}
          </button>

          {walletOpen &&
            typeof document !== "undefined" &&
            createPortal(
              <div
                ref={walletPopoverRef}
                role="dialog"
                aria-label="How to earn Candy Coins"
                className="animate-modal-enter rounded-2xl p-4 space-y-2.5"
                style={{
                  position: "fixed",
                  top: popoverCoords.top,
                  left: popoverCoords.left,
                  width: 288,
                  zIndex: 70,
                  background: "var(--popover-bg)",
                  border: "1px solid var(--popover-border)",
                  backdropFilter: "blur(20px)",
                  WebkitBackdropFilter: "blur(20px)",
                  boxShadow: "0 20px 50px rgba(0, 0, 0, 0.65)",
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-code text-[11px] font-bold tracking-wider text-[var(--accent-hex)]">
                    HOW TO EARN CANDY COINS
                  </span>
                  <span className="font-mono-code text-[10px] text-white/75">
                    {selfView.wallet.heartGiftsSent}/{MAX_GIFTS_SENT_PER_PLAYER} SENT
                  </span>
                </div>
                <div className="space-y-1.5 text-xs">
                  {[
                    { key: "wishlist_saved" as const, label: "Save wishlist item", pts: "+25" },
                    { key: "vibe_saved" as const, label: "Complete vibe quiz", pts: "+15" },
                    { key: "clues_saved" as const, label: "Leave 3 Santa clues", pts: "+30" },
                    { key: "whisper_sent" as const, label: "Send a whisper Q&A", pts: "+10" },
                  ].map((row) => {
                    const claimed = Boolean(selfView.wallet.rewardFlags?.[row.key]);
                    return (
                      <div
                        key={row.key}
                        className={`flex items-center justify-between rounded-xl border px-2.5 py-1.5 ${
                          claimed
                            ? "border-emerald-400/40 bg-emerald-500/20 text-emerald-100"
                            : "border-white/15 bg-white/5 text-white/90"
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <span className="font-mono-code text-[11px] font-bold">
                            {claimed ? "✓" : "○"}
                          </span>
                          {row.label}
                        </span>
                        <span className="font-mono-code text-[11px] font-bold text-[var(--accent-hex)]">
                          {row.pts}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <p className="text-[11px] leading-relaxed text-white/75">
                  Spend {HEART_GIFT_COST} Candy Coins in Support Circle to gift an anonymous +1 Heart.
                </p>
              </div>,
              document.body
            )}
        </div>
      </div>

      {/* Anonymous Lifeline Received Notice */}
      {selfView.wallet.pendingLifelineNotice && (
        <div className="frost-card flex items-center justify-between gap-3 rounded-2xl border-emerald-400/45 bg-emerald-950/45 px-4 py-3 text-xs text-emerald-100">
          <div className="flex items-center gap-2.5">
            <Heart className="h-4 w-4 shrink-0 fill-rose-400 text-rose-400" />
            <span className="font-semibold">
              Someone in the circle gifted you +1 Heart!
            </span>
          </div>
          <button
            type="button"
            onClick={onDismissLifeline}
            className="rounded-lg p-1 text-emerald-200/80 hover:bg-white/10 hover:text-white"
            aria-label="Dismiss lifeline notice"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Top Grid: Ice-Break Gift Unwrap Reveal + Gift Progress + Whisper Q&A */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Ice-Break Gift Unwrap Card */}
        <div className="frost-card relative overflow-visible rounded-3xl p-5 sm:p-6 lg:col-span-7">
          <SnowLedgeCap inset={20} />
          <div className="space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Gift className="h-4 w-4 text-[var(--accent-hex)]" />
              <h3 className="text-base font-bold text-white">
                Your Assigned Giftee
              </h3>
            </div>
            <span className="font-mono-code text-[11px] text-[var(--text-secondary)]">
              BUDGET ₹{room.budget.amountInr}
              {room.budget.includeShippingBuffer ? " + ₹100" : ""}
            </span>
          </div>

          {!selfView.hasDraw ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-black/25 p-8 text-center text-sm text-[var(--text-secondary)]">
              Organizer hasn&apos;t locked the blind draw yet.
            </div>
          ) : !selfView.unwrapped ? (
            <button
              type="button"
              onClick={handleIceShatter}
              className={`group relative flex w-full flex-col items-center justify-center overflow-hidden rounded-2xl border border-sky-200/35 bg-gradient-to-br from-sky-200/15 via-white/10 to-rose-300/10 p-10 text-center transition hover:border-sky-200/60 ${
                shattering ? "animate-ice-shatter" : ""
              }`}
            >
              {/* Frosted diagonal ice sheen */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.22),transparent_60%)]"
              />
              <Snowflake className="mb-3 h-10 w-10 text-sky-200 transition duration-300 group-hover:rotate-45 group-hover:scale-110" />
              <div className="font-display text-xl tracking-wide text-white">
                ICE-SEALED MATCH
              </div>
              <div className="font-mono-code mt-1.5 text-xs text-sky-100/85">
                CLICK TO SHATTER ICE &amp; UNWRAP
              </div>
            </button>
          ) : selfView.receiver ? (
            <div className="space-y-4">
              <div className="rounded-2xl border border-amber-400/35 bg-black/30 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-mono-code text-[10px] font-bold tracking-widest text-[var(--accent-hex)]">
                      YOU ARE SANTA FOR
                    </div>
                    <div className="font-display mt-0.5 text-2xl text-white">
                      {selfView.receiver.name}
                    </div>
                  </div>
                  {selfView.receiver.vibeTags && (
                    <div className="flex flex-wrap gap-1.5">
                      {Object.values(selfView.receiver.vibeTags).map((tag) => (
                        <span
                          key={tag}
                          className="font-mono-code rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Receiver's Wishlist */}
                <div className="mt-4 space-y-2">
                  <div className="font-mono-code text-[10px] font-bold tracking-wider text-white/60">
                    THEIR WISHLIST
                  </div>
                  {selfView.receiver.wishlist.length === 0 ? (
                    <p className="text-xs text-white/60">
                      No wishlist links yet — rely on their Vibe Tags above or
                      send an anonymous whisper!
                    </p>
                  ) : (
                    selfView.receiver.wishlist.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {item.priority && (
                            <Star className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-400" />
                          )}
                          <span className="truncate font-semibold text-white">
                            {item.title}
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0">
                          <span className="font-mono-code text-[var(--accent-hex)]">
                            ₹{item.priceInr}
                          </span>
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-sky-300 hover:text-sky-200"
                            title="Open store link"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Gift Progress Tracker */}
              <div className="space-y-2">
                <div className="font-mono-code text-[10px] font-bold tracking-wider text-[var(--text-secondary)]">
                  GIFT PROGRESS TRACKER
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {GIFT_STEPS.map((step) => {
                    const active = selfView.giftStatus === step.id;
                    return (
                      <button
                        key={step.id}
                        type="button"
                        onClick={() => {
                          playFrostChime("click", soundEnabled);
                          onUpdateGiftStatus(step.id);
                        }}
                        className={`font-mono-code rounded-xl border px-2.5 py-2 text-[11px] font-bold transition ${
                          active
                            ? "border-emerald-400/60 bg-emerald-500/25 text-emerald-200"
                            : "border-white/10 bg-black/20 text-white/60 hover:text-white"
                        }`}
                      >
                        {active ? `✓ ${step.label}` : step.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : null}
          </div>
        </div>

        {/* Anonymous Whisper Q&A */}
        <div className="frost-card relative overflow-visible rounded-3xl p-5 sm:p-6 lg:col-span-5 flex flex-col justify-between">
          <SnowLedgeCap inset={20} />
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageCircle className="h-4 w-4 text-[var(--accent-hex)]" />
                <h3 className="text-base font-bold text-white">
                  Anonymous Whisper Q&amp;A
                </h3>
              </div>
              <span className="font-mono-code text-[10px] text-white/60">
                1-LINE THREADS
              </span>
            </div>

            {/* Thread 1: Ask your receiver anonymously */}
            <div className="rounded-2xl border border-white/10 bg-black/25 p-3.5 space-y-2.5">
              <div className="font-mono-code text-[10px] font-bold tracking-wider text-[var(--accent-hex)]">
                ASK YOUR RECEIVER (AS SECRET SANTA)
              </div>
              <div className="space-y-1.5 max-h-24 overflow-y-auto">
                {selfView.whisperToReceiver.length === 0 ? (
                  <p className="text-xs text-white/50">
                    Ask size, flavor, or shipping preference without revealing
                    your name.
                  </p>
                ) : (
                  selfView.whisperToReceiver.map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-lg px-2.5 py-1.5 text-xs ${
                        m.senderRole === "santa"
                          ? "bg-amber-500/15 text-amber-100"
                          : "bg-white/10 text-white"
                      }`}
                    >
                      <span className="font-mono-code mr-1.5 text-[10px] font-bold opacity-75">
                        {m.senderRole === "santa" ? "YOU (SANTA):" : "THEM:"}
                      </span>
                      {m.text}
                    </div>
                  ))
                )}
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!santaMsg.trim()) return;
                  await onSendWhisper("toReceiver", santaMsg.trim());
                  setSantaMsg("");
                  playFrostChime("click", soundEnabled);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  disabled={!selfView.hasDraw}
                  placeholder="Ask your giftee..."
                  value={santaMsg}
                  onChange={(e) => setSantaMsg(e.target.value)}
                  className="frost-input flex-1 rounded-xl px-3 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  disabled={!selfView.hasDraw || !santaMsg.trim()}
                  className="frost-pill rounded-xl px-3 py-1.5 text-white hover:bg-white/15 disabled:opacity-40"
                  aria-label="Send anonymous question"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>
            </div>

            {/* Thread 2: Reply to your own Secret Santa */}
            <div className="rounded-2xl border border-white/10 bg-black/25 p-3.5 space-y-2.5">
              <div className="font-mono-code text-[10px] font-bold tracking-wider text-emerald-300">
                WHISPERS FROM YOUR SANTA
              </div>
              <div className="space-y-1.5 max-h-24 overflow-y-auto">
                {selfView.whisperFromSanta.length === 0 ? (
                  <p className="text-xs text-white/50">
                    No incoming questions from your Santa yet.
                  </p>
                ) : (
                  selfView.whisperFromSanta.map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-lg px-2.5 py-1.5 text-xs ${
                        m.senderRole === "santa"
                          ? "bg-emerald-500/15 text-emerald-100"
                          : "bg-white/10 text-white"
                      }`}
                    >
                      <span className="font-mono-code mr-1.5 text-[10px] font-bold opacity-75">
                        {m.senderRole === "santa" ? "SANTA:" : "YOU:"}
                      </span>
                      {m.text}
                    </div>
                  ))
                )}
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!receiverMsg.trim()) return;
                  await onSendWhisper("toSanta", receiverMsg.trim());
                  setReceiverMsg("");
                  playFrostChime("click", soundEnabled);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  disabled={!selfView.hasDraw}
                  placeholder="Reply to your Santa..."
                  value={receiverMsg}
                  onChange={(e) => setReceiverMsg(e.target.value)}
                  className="frost-input flex-1 rounded-xl px-3 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  disabled={!selfView.hasDraw || !receiverMsg.trim()}
                  className="frost-pill rounded-xl px-3 py-1.5 text-white hover:bg-white/15 disabled:opacity-40"
                  aria-label="Reply to Santa"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>

      {/* Middle Grid: Vibe Check Mini-Quiz + Platform-Agnostic Wishlist */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Vibe Check Mini-Quiz */}
        <div className="frost-card relative overflow-visible rounded-3xl p-5 sm:p-6 lg:col-span-5">
          <SnowLedgeCap inset={20} />
          <div className="space-y-4">
          <div>
            <h3 className="text-base font-bold text-white">
              Vibe Check Mini-Quiz
            </h3>
            <p className="text-xs text-[var(--text-secondary)] opacity-75">
              Saved as fallback Gift Vibe Tags for your Santa.
            </p>
          </div>

          <div className="space-y-3">
            {(
              [
                {
                  key: "cozyVsTech",
                  label: "VIBE 01",
                  a: "Cozy",
                  b: "Tech",
                },
                {
                  key: "funnyVsUseful",
                  label: "VIBE 02",
                  a: "Funny",
                  b: "Useful",
                },
                {
                  key: "sweetVsPractical",
                  label: "VIBE 03",
                  a: "Sweet",
                  b: "Practical",
                },
              ] as const
            ).map((row) => (
              <div key={row.key} className="space-y-1">
                <div className="font-mono-code text-[10px] text-white/55">
                  {row.label}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {[row.a, row.b].map((opt) => {
                    const selected = currentVibe[row.key] === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => handleVibePick(row.key, opt)}
                        className={`rounded-xl border py-2.5 text-xs font-bold transition ${
                          selected
                            ? "border-[var(--accent-hex)] bg-amber-500/20 text-white"
                            : "border-white/15 bg-black/20 text-white/65 hover:text-white"
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
          </div>
        </div>

        {/* Platform-Agnostic Wishlist */}
        <div className="frost-card relative overflow-visible rounded-3xl p-5 sm:p-6 lg:col-span-7">
          <SnowLedgeCap inset={20} />
          <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-white">
                Platform-Agnostic Wishlist
              </h3>
              <p className="text-xs text-[var(--text-secondary)] opacity-75">
                Any store link (Amazon, Blinkit, Nykaa, local shop) + INR estimate.
              </p>
            </div>
            <span className="font-mono-code text-xs text-[var(--accent-hex)]">
              {selfView.participant.wishlist.length} ITEMS
            </span>
          </div>

          <form
            onSubmit={handleAddWishlistItem}
            className="grid grid-cols-1 gap-2 sm:grid-cols-12"
          >
            <input
              type="text"
              placeholder="Gift title..."
              value={itemTitle}
              onChange={(e) => setItemTitle(e.target.value)}
              className="frost-input rounded-xl px-3 py-2 text-xs sm:col-span-4"
            />
            <input
              type="url"
              placeholder="https://store-link..."
              value={itemUrl}
              onChange={(e) => setItemUrl(e.target.value)}
              className="frost-input rounded-xl px-3 py-2 text-xs sm:col-span-4"
            />
            <input
              type="number"
              min={50}
              placeholder="₹499"
              value={itemPrice}
              onChange={(e) => setItemPrice(e.target.value)}
              className="frost-input font-mono-code rounded-xl px-3 py-2 text-xs sm:col-span-2"
            />
            <div className="flex gap-1.5 sm:col-span-2">
              <button
                type="button"
                onClick={() => setItemPriority((p) => !p)}
                title="Toggle priority star"
                className="frost-pill flex items-center justify-center rounded-xl px-2.5 py-2"
              >
                <Star
                  className={`h-3.5 w-3.5 ${
                    itemPriority
                      ? "fill-amber-400 text-amber-400"
                      : "text-white/40"
                  }`}
                />
              </button>
              <button
                type="submit"
                className="cta-primary flex flex-1 items-center justify-center rounded-xl px-3 py-2 text-xs font-bold"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </form>

          <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
            {selfView.participant.wishlist.map((w) => (
              <div
                key={w.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => handleTogglePriority(w.id)}
                    aria-label="Toggle priority"
                  >
                    <Star
                      className={`h-3.5 w-3.5 ${
                        w.priority
                          ? "fill-amber-400 text-amber-400"
                          : "text-white/35"
                      }`}
                    />
                  </button>
                  <span className="truncate font-semibold text-white">
                    {w.title}
                  </span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono-code text-[var(--accent-hex)]">
                    ₹{w.priceInr}
                  </span>
                  <a
                    href={w.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sky-300 hover:text-sky-200"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => handleRemoveWishlist(w.id)}
                    className="text-white/45 hover:text-rose-300"
                    aria-label="Remove item"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
          </div>
        </div>
      </div>

      {/* Bottom Section: Full-width "Guess Your Santa" above 2-col Support Circle + Leaderboard */}
      <div className="space-y-6">
        {/* Top Row (Full Width): Write 3 Clues + Play Guess Your Santa */}
        <div className="frost-card relative overflow-visible rounded-3xl p-5 sm:p-6">
          <SnowLedgeCap inset={20} />
          <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <HelpCircle className="h-4 w-4 text-[var(--accent-hex)]" />
              <h3 className="text-base font-bold text-white">
                &ldquo;Guess Your Santa&rdquo; 3-Clue Mini-Game
              </h3>
            </div>
            <div className="flex items-center gap-1">
              {[0, 1, 2].map((idx) => (
                <Heart
                  key={idx}
                  className={`h-4 w-4 transition ${
                    idx < guessState.heartsLeft
                      ? "fill-rose-500 text-rose-500"
                      : "text-white/20"
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-2">
            {/* Receiver plays: unlock clues & guess */}
            <div className="rounded-2xl border border-white/10 bg-black/25 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono-code text-[10px] font-bold tracking-wider text-emerald-300">
                  UNMASK YOUR SANTA
                </span>
                <span className="font-mono-code text-[10px] text-white/75">
                  {totalClues === 0
                    ? "0 CLUES READY"
                    : `${unlockedCount}/${totalClues} UNLOCKED`}
                </span>
              </div>

              {selfView.hasDraw && totalClues === 0 ? (
                <div className="rounded-xl border border-white/10 bg-black/30 px-3 py-4 text-center text-xs text-white/65">
                  Your Santa hasn&apos;t left clues yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {Array.from({ length: totalClues }, (_, idx) => {
                    const unlockedText = incoming.unlockedClues[idx];
                    const isUnlocked = unlockedText !== undefined;
                    const isNextLocked = !isUnlocked && idx === unlockedCount;

                    if (!isUnlocked && canUnlock) {
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={handleUnlockNextClue}
                          className={`w-full rounded-xl border px-3 py-2 text-left text-xs transition cursor-pointer ${
                            isNextLocked
                              ? "border-amber-400/40 bg-amber-500/10 text-white/85 hover:border-amber-300 hover:bg-amber-500/20"
                              : "border-white/15 bg-black/30 text-white/55 hover:border-amber-400/35 hover:text-white/80"
                          }`}
                        >
                          <div className="flex items-center gap-1.5 font-mono-code text-[10px] opacity-85">
                            <Lock className="h-3 w-3 text-amber-300" />
                            CLUE 0{idx + 1}
                          </div>
                          <div className="mt-1">
                            {isNextLocked
                              ? "Locked — tap here or Unlock Clue"
                              : "Locked"}
                          </div>
                        </button>
                      );
                    }

                    return (
                      <div
                        key={idx}
                        className={`rounded-xl border px-3 py-2 text-xs ${
                          isUnlocked
                            ? "border-amber-400/45 bg-amber-500/15 text-white"
                            : "border-white/10 bg-black/30 text-white/45"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-mono-code text-[10px] opacity-80">
                          {isUnlocked ? (
                            <Unlock className="h-3 w-3 text-amber-300" />
                          ) : (
                            <Lock className="h-3 w-3" />
                          )}
                          CLUE 0{idx + 1}
                        </div>
                        <div className="mt-1">
                          {isUnlocked
                            ? unlockedText
                            : outOfHearts
                            ? "Locked (0 hearts left)"
                            : "Locked"}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={!canUnlock}
                  onClick={handleUnlockNextClue}
                  className="flex-1 rounded-xl border border-amber-400/50 bg-amber-500/20 py-2 text-xs font-bold text-amber-100 transition hover:border-amber-300 hover:bg-amber-500/30 cursor-pointer disabled:cursor-not-allowed disabled:border-white/10 disabled:bg-black/20 disabled:text-white/40"
                >
                  {unlocking
                    ? "Unlocking..."
                    : totalClues > 0 && unlockedCount >= totalClues
                    ? "All Clues Unlocked"
                    : "Unlock Clue"}
                </button>
              </div>

              <div className="flex gap-2 pt-1">
                <select
                  value={effectiveSuspectId}
                  onChange={(e) => setSelectedSuspectId(e.target.value)}
                  disabled={
                    !selfView.hasDraw || guessState.solved || outOfHearts
                  }
                  className="frost-input flex-1 rounded-xl px-2.5 py-2 text-xs disabled:opacity-45"
                >
                  {incoming.candidates.map((c) => (
                    <option key={c.id} value={c.id} className="bg-zinc-900">
                      {c.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={
                    !selfView.hasDraw ||
                    guessState.solved ||
                    outOfHearts ||
                    !effectiveSuspectId
                  }
                  onClick={handleGuessSubmit}
                  className="cta-primary rounded-xl px-4 py-2 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Guess
                </button>
              </div>

              {(guessFeedback || guessState.solved || outOfHearts) && (
                <div
                  className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                    guessState.solved
                      ? "bg-emerald-500/20 text-emerald-200 border border-emerald-400/40"
                      : outOfHearts
                      ? "bg-rose-500/20 text-rose-200 border border-rose-400/40"
                      : "bg-amber-500/15 text-amber-200"
                  }`}
                >
                  {guessState.solved
                    ? `Solved! +${guessState.score} pts`
                    : outOfHearts
                    ? "Out of hearts — ask a friend for a Mystery Lifeline (+1 Heart)."
                    : guessFeedback}
                </div>
              )}
            </div>

            {/* Santa writes 3 cryptic clues for their receiver */}
            <div className="rounded-2xl border border-white/10 bg-black/25 p-4 space-y-3">
              <div className="font-mono-code text-[10px] font-bold tracking-wider text-[var(--accent-hex)]">
                LEAVE 3 CRYPTIC CLUES FOR{" "}
                {selfView.receiver?.name.toUpperCase() || "YOUR GIFTEE"}
              </div>
              <div className="space-y-2">
                {[0, 1, 2].map((idx) => (
                  <input
                    key={idx}
                    type="text"
                    placeholder={`Clue ${idx + 1}...`}
                    value={cluesDraft[idx] ?? ""}
                    onChange={(e) => {
                      const next = [...cluesDraft];
                      next[idx] = e.target.value;
                      setCluesDraft(next);
                    }}
                    className="frost-input w-full rounded-xl px-3 py-2 text-xs"
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={async () => {
                  await onSaveClues(cluesDraft);
                  setCluesSavedToast(true);
                  playFrostChime("click", soundEnabled);
                  setTimeout(() => setCluesSavedToast(false), 1800);
                }}
                className="frost-pill flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold text-white hover:bg-white/15"
              >
                {cluesSavedToast ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Clues Saved
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5 text-[var(--accent-hex)]" />
                    Save 3 Clues
                  </>
                )}
              </button>
            </div>
          </div>
          </div>
        </div>

        {/* Bottom Row: Support Circle (left) + Group Accuracy Leaderboard (right) */}
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
          {/* Support Circle — Mystery Lifeline */}
          <div className="frost-card relative overflow-visible rounded-3xl p-5 sm:p-6">
            <SnowLedgeCap inset={20} />
            <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <HeartHandshake className="h-4 w-4 text-rose-400" />
                <h3 className="text-base font-bold text-white">
                  Support Circle — Mystery Lifeline
                </h3>
              </div>
              <span className="font-mono-code text-[10px] text-amber-200">
                {selfView.wallet.candyCoins} COINS · {MAX_GIFTS_SENT_PER_PLAYER - selfView.wallet.heartGiftsSent} LEFT
              </span>
            </div>

            {lifelineFeedback && (
              <div
                className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                  lifelineFeedback.kind === "ok"
                    ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                    : "border-rose-400/40 bg-rose-500/15 text-rose-200"
                }`}
              >
                {lifelineFeedback.text}
              </div>
            )}

            <div className="space-y-2 max-h-[480px] overflow-y-auto pr-1">
              {selfView.supportCircle
                .filter((m) => m.id !== activeUserId)
                .map((member) => {
                  let blockReason: string | null = null;
                  if (member.droppedOut) {
                    blockReason = "Dropped";
                  } else if (member.guessedCorrectly) {
                    blockReason = "Solved";
                  } else if (member.hearts >= MAX_HEARTS) {
                    blockReason = "Full 3/3";
                  } else if (selfView.wallet.giftedToIds.includes(member.id)) {
                    blockReason = "Already gifted";
                  } else if (selfView.wallet.heartGiftsSent >= MAX_GIFTS_SENT_PER_PLAYER) {
                    blockReason = "Max 2 sent";
                  } else if (member.heartGiftsReceived >= MAX_GIFTS_RECEIVED_PER_PLAYER) {
                    blockReason = "Max 2 received";
                  } else if (selfView.wallet.candyCoins < HEART_GIFT_COST) {
                    blockReason = "Need 50 coins";
                  }

                  const isConfirming = confirmGiftTargetId === member.id;
                  const isSending = giftingId === member.id;

                  return (
                    <div
                      key={member.id}
                      className="rounded-xl border border-white/10 bg-black/25 px-3 py-2.5 text-xs space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-white truncate">
                            {member.name}
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5">
                            <span className="inline-flex items-center gap-0.5">
                              {[0, 1, 2].map((i) => (
                                <Heart
                                  key={i}
                                  className={`h-3 w-3 ${
                                    i < member.hearts
                                      ? "fill-rose-500 text-rose-500"
                                      : "text-white/20"
                                  }`}
                                />
                              ))}
                            </span>
                            <span className="font-mono-code text-[10px] text-white/60">
                              {member.hearts}/{MAX_HEARTS}
                            </span>
                          </div>
                        </div>

                        {blockReason ? (
                          <span className="font-mono-code rounded-lg border border-white/10 bg-black/30 px-2.5 py-1 text-[10px] font-semibold text-white/45">
                            {blockReason}
                          </span>
                        ) : isConfirming ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isSending}
                              onClick={async () => {
                                setGiftingId(member.id);
                                setLifelineFeedback(null);
                                try {
                                  await onGiftHeart(member.id);
                                  setConfirmGiftTargetId(null);
                                  setLifelineFeedback({
                                    kind: "ok",
                                    text: `Sent an anonymous +1 Heart to ${member.name}!`,
                                  });
                                } catch (err) {
                                  setLifelineFeedback({
                                    kind: "err",
                                    text:
                                      err instanceof Error
                                        ? err.message
                                        : "Failed to gift heart.",
                                  });
                                } finally {
                                  setGiftingId(null);
                                }
                              }}
                              className="cta-primary rounded-lg px-2.5 py-1 text-[11px] font-bold disabled:opacity-50"
                            >
                              {isSending ? "Sending..." : "Confirm anonymous gift?"}
                            </button>
                            <button
                              type="button"
                              disabled={isSending}
                              onClick={() => setConfirmGiftTargetId(null)}
                              className="frost-pill rounded-lg px-2 py-1 text-[11px] text-white/75 hover:text-white"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={giftingId !== null}
                            onClick={() => {
                              playFrostChime("click", soundEnabled);
                              setLifelineFeedback(null);
                              setConfirmGiftTargetId(member.id);
                            }}
                            className="rounded-xl border border-amber-400/45 bg-amber-500/20 px-2.5 py-1.5 text-[11px] font-bold text-amber-100 transition hover:border-amber-300 hover:bg-amber-500/30 disabled:opacity-40"
                          >
                            Gift +1 Heart ({HEART_GIFT_COST} Candy Coins)
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
            </div>
          </div>

          {/* Group Accuracy Leaderboard */}
          <div className="frost-card relative overflow-visible rounded-3xl p-5 sm:p-6">
            <SnowLedgeCap inset={20} />
            <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-[var(--accent-hex)]" />
              <h3 className="text-base font-bold text-white">
                Accuracy Leaderboard
              </h3>
            </div>
            <span className="font-mono-code text-[10px] text-white/60">
              FEWER CLUES = HIGHER SCORE
            </span>
          </div>

          <div className="space-y-2 max-h-[480px] overflow-y-auto pr-1">
            {room.leaderboard.map((entry, idx) => (
              <div
                key={entry.participantId}
                className="flex items-center justify-between rounded-xl border border-white/10 bg-black/25 px-3.5 py-2.5 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <span className="font-mono-code w-5 text-[11px] font-bold text-[var(--accent-hex)]">
                    #{idx + 1}
                  </span>
                  <span className="font-semibold text-white">{entry.name}</span>
                </div>
                <div className="flex items-center gap-3 font-mono-code text-[11px]">
                  <span className="text-white/60">
                    {entry.cluesUsed}c · {entry.heartsRemaining}♥
                  </span>
                  <span
                    className={`rounded-md px-2 py-0.5 font-bold ${
                      entry.solved
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-white/10 text-white/65"
                    }`}
                  >
                    {entry.solved ? `${entry.score} PTS` : "PENDING"}
                  </span>
                </div>
              </div>
            ))}
          </div>
          </div>
        </div>
        </div>
      </div>
    </div>
  );
}
