"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  Copy,
  Edit3,
  Lock,
  MessageSquareShare,
  Minus,
  Plus,
  Sparkles,
  Users,
  ArrowRight,
  X,
} from "lucide-react";
import { TopNav } from "@/components/TopNav";
import { SnowLedgeCap } from "@/components/SnowLedgeCap";
import { openCognitoAuthModal, useCognitoSession } from "@/components/CognitoAuthModal";
import {
  getInitialCreateRoomName,
  isCognitoConfigured,
} from "@/lib/cognito";
import { clampMaxPlayers, MAX_PLAYERS, MIN_PLAYERS, santaApi } from "@/lib/api";
import { useThemeSettings } from "@/components/ThemeProvider";
import { playFrostChime } from "@/lib/sound";

interface PreviewMember {
  id: string;
  name: string;
  handle: string;
  role: "HOST" | "READY";
}

const INITIAL_MEMBERS: PreviewMember[] = [
  { id: "m1", name: "Aarav", handle: "+91 98••• 410", role: "HOST" },
  { id: "m2", name: "Diya", handle: "diya@campus.in", role: "READY" },
  { id: "m3", name: "Kabir", handle: "+91 97••• 812", role: "READY" },
  { id: "m4", name: "Meera", handle: "meera@hostel.in", role: "READY" },
];

export default function LandingPage() {
  const router = useRouter();
  const { soundEnabled } = useThemeSettings();

  const [roomCode] = useState("DEMO-26");
  const [roomTitle, setRoomTitle] = useState("Winter Hostel & Campus Crew");
  const [editingTitle, setEditingTitle] = useState(false);
  const [seatCapacity] = useState(6);
  const [members, setMembers] = useState<PreviewMember[]>(INITIAL_MEMBERS);

  const [inviteName, setInviteName] = useState("");
  const [inviteContact, setInviteContact] = useState("");
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedWa, setCopiedWa] = useState(false);
  const [launchingDemo, setLaunchingDemo] = useState(false);
  const [launchingGame, setLaunchingGame] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"create" | "join">("create");
  const [formHostName, setFormHostName] = useState("");
  const [hostNameTouched, setHostNameTouched] = useState(false);
  const [formRoomTitle, setFormRoomTitle] = useState("Hostel Secret Santa");
  const [formRoomCode, setFormRoomCode] = useState("SANTA-26");
  const [formMaxPlayers, setFormMaxPlayers] = useState(6);
  const [formBudget, setFormBudget] = useState(500);
  const [formOrganizerProtected, setFormOrganizerProtected] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const cognitoConfigured = isCognitoConfigured();
  const cognitoSession = useCognitoSession();

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopiedCode(true);
      playFrostChime("click", soundEnabled);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleCopyWhatsApp = async () => {
    const url =
      typeof window !== "undefined"
        ? `${window.location.origin}/room/${roomCode}`
        : `/room/${roomCode}`;
    const msg = `Secret Santa, Sorted (${roomTitle}) — Join code: ${roomCode} · Budget: ₹500 · ${url}`;
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedWa(true);
      playFrostChime("click", soundEnabled);
      setTimeout(() => setCopiedWa(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleAddInvite = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = inviteName.trim();
    if (!cleanName) return;
    setMembers((prev) => [
      ...prev,
      {
        id: `m_${Date.now()}`,
        name: cleanName,
        handle: inviteContact.trim() || "Invited",
        role: "READY",
      },
    ]);
    setInviteName("");
    setInviteContact("");
    playFrostChime("click", soundEnabled);
  };

  const handleLaunchDemo = async () => {
    setLaunchingDemo(true);
    setActionError(null);
    playFrostChime("celebrate", soundEnabled);
    try {
      const room = await santaApi.launchDemoRoom();
      router.push(`/room/${room.code}`);
    } catch (err) {
      playFrostChime("error", soundEnabled);
      setActionError(
        err instanceof Error ? err.message : "Failed to launch demo room."
      );
    } finally {
      setLaunchingDemo(false);
    }
  };

  const handleLaunchFestiveGame = async () => {
    setLaunchingGame(true);
    setActionError(null);
    playFrostChime("celebrate", soundEnabled);
    try {
      const room = await santaApi.launchDemoRoom();
      router.push(`/room/${room.code}?view=participant`);
    } catch (err) {
      playFrostChime("error", soundEnabled);
      setActionError(
        err instanceof Error ? err.message : "Failed to launch festive game."
      );
    } finally {
      setLaunchingGame(false);
    }
  };

  const handleModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setModalError(null);
    playFrostChime("click", soundEnabled);
    const effectiveHostName = hostNameTouched
      ? formHostName
      : formHostName || getInitialCreateRoomName(cognitoSession);

    try {
      if (modalMode === "create") {
        const validatedMax = clampMaxPlayers(formMaxPlayers, 6);
        const { room, hostId } = await santaApi.createRoom({
          code: formRoomCode,
          title: formRoomTitle,
          hostName: effectiveHostName,
          maxPlayers: validatedMax,
          seatCapacity: validatedMax,
          organizerProtected: Boolean(cognitoSession && formOrganizerProtected),
          budget: {
            preset: formBudget === 300 ? "hostel" : formBudget === 500 ? "campus" : formBudget === 1000 ? "remote" : "custom",
            amountInr: formBudget,
            includeShippingBuffer: false,
          },
        });
        if (typeof window !== "undefined") {
          window.localStorage.setItem(`sss_active_user_${room.code}`, hostId);
        }
        router.push(`/room/${room.code}`);
      } else {
        const code = formRoomCode.trim().toUpperCase() || "DEMO-26";
        const { room, participantId } = await santaApi.joinRoom(code, {
          name: effectiveHostName.trim() || "Guest",
        });
        if (typeof window !== "undefined") {
          window.localStorage.setItem(`sss_active_user_${room.code}`, participantId);
        }
        router.push(`/room/${room.code}`);
      }
    } catch (err) {
      playFrostChime("error", soundEnabled);
      setModalError(
        err instanceof Error ? err.message : "Unable to open room."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col">
      <TopNav roomCode={roomCode} />

      <main className="mx-auto flex w-full max-w-7xl flex-1 items-center px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
        <div className="grid w-full grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left Column: Winter Hacks Split Hero */}
          <section className="lg:col-span-7 space-y-7">
            <div className="space-y-4">
              <div className="frost-pill font-mono-code inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-[11px] font-semibold tracking-[0.18em] text-[var(--accent-hex)]">
                <Sparkles className="h-3.5 w-3.5" />
                ZERO-LEAK · BLIND DRAW · AWS
              </div>

              <h1 className="font-display text-4xl leading-[0.98] tracking-tight text-white sm:text-6xl lg:text-[4.25rem]">
                SECRET SANTA,
                <br />
                <span style={{ color: "var(--accent-hex)" }}>SORTED</span>
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
                Constrained Hamiltonian draws, O(1) dropout splicing, and
                ice-sealed unwraps. Organizers verify every rule without ever
                seeing a single pair.
              </p>
            </div>

            {/* 3-Column Translucent Summary Strip with Per-Card SnowLedgeCap */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3 pt-2">
              {[
                { label: "BUDGET", value: "₹500", sub: "INR · +₹100 OPT" },
                { label: "EXCHANGE", value: "DEC 25", sub: "20:00 IST" },
                { label: "MODE", value: "BLIND DRAW", sub: "ZERO-LEAK" },
              ].map((item) => (
                <div
                  key={item.label}
                  className="frost-card relative overflow-visible rounded-2xl px-4 py-4"
                >
                  <SnowLedgeCap inset={12} />
                  <div className="font-mono-code text-[10px] font-semibold tracking-[0.16em] text-[var(--text-secondary)] opacity-80">
                    {item.label}
                  </div>
                  <div className="font-display mt-1 text-xl text-white">
                    {item.value}
                  </div>
                  <div className="font-mono-code mt-0.5 text-[11px] text-[var(--accent-hex)]">
                    {item.sub}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Right Column: Floating Frosted Glass Room Card */}
          <section className="lg:col-span-5">
            <div className="frost-card relative overflow-visible rounded-3xl">
              <SnowLedgeCap inset={16} />
              {/* Solid Top Status Strip */}
              <div
                className="flex items-center justify-between rounded-t-[23px] px-5 py-2.5 text-xs font-semibold text-white"
                style={{ backgroundColor: "var(--status-active)" }}
              >
                <span className="font-mono-code tracking-wider">
                  ✓ BLIND DRAW READY
                </span>
                <span className="font-mono-code text-[11px] opacity-90">
                  {members.length} / {Math.max(seatCapacity, members.length)} SEATS
                </span>
              </div>

              <div className="space-y-4 p-5 sm:p-6">
                {/* Mono Join Code + 1-click copy */}
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="frost-pill font-mono-code inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-bold tracking-widest text-white transition hover:brightness-110"
                  >
                    <span>{roomCode}</span>
                    {copiedCode ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                    )}
                  </button>

                  <span className="font-mono-code text-xs text-[var(--text-secondary)]">
                    {members.length} of {Math.max(seatCapacity, members.length)} seats filled
                  </span>
                </div>

                {/* Editable Room Title */}
                <div className="flex items-center justify-between gap-2">
                  {editingTitle ? (
                    <input
                      type="text"
                      value={roomTitle}
                      onChange={(e) => setRoomTitle(e.target.value)}
                      onBlur={() => setEditingTitle(false)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") setEditingTitle(false);
                      }}
                      autoFocus
                      className="frost-input w-full rounded-xl px-3 py-1.5 text-base font-bold"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditingTitle(true)}
                      className="group flex items-center gap-2 text-left"
                    >
                      <h2 className="text-lg font-bold text-white">
                        {roomTitle}
                      </h2>
                      <Edit3 className="h-3.5 w-3.5 text-[var(--text-secondary)] opacity-60 transition group-hover:opacity-100" />
                    </button>
                  )}
                </div>

                {/* Member List */}
                <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                  {members.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between rounded-xl border border-white/10 bg-black/20 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-white">
                          {m.name}
                        </div>
                        <div className="font-mono-code truncate text-[11px] text-[var(--text-secondary)] opacity-75">
                          {m.handle}
                        </div>
                      </div>
                      <span
                        className={`font-mono-code rounded-md px-2 py-0.5 text-[10px] font-bold tracking-wider ${
                          m.role === "HOST"
                            ? "bg-amber-500/20 text-amber-300 border border-amber-400/30"
                            : "bg-emerald-500/20 text-emerald-300 border border-emerald-400/30"
                        }`}
                      >
                        {m.role}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Inline WhatsApp / Email Invite Box */}
                <form onSubmit={handleAddInvite} className="space-y-2">
                  <div className="grid grid-cols-5 gap-2">
                    <input
                      type="text"
                      placeholder="Friend name"
                      value={inviteName}
                      onChange={(e) => setInviteName(e.target.value)}
                      className="frost-input col-span-2 rounded-xl px-3 py-2 text-xs placeholder:text-white/40"
                    />
                    <input
                      type="text"
                      placeholder="WhatsApp / Email"
                      value={inviteContact}
                      onChange={(e) => setInviteContact(e.target.value)}
                      className="frost-input col-span-2 rounded-xl px-3 py-2 text-xs placeholder:text-white/40"
                    />
                    <button
                      type="submit"
                      className="frost-pill inline-flex items-center justify-center rounded-xl text-xs font-semibold text-white transition hover:bg-white/15"
                      title="Add invitee"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleCopyWhatsApp}
                    className="frost-pill flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] transition hover:bg-white/10 hover:text-white"
                  >
                    {copiedWa ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        WhatsApp Invite Copied
                      </>
                    ) : (
                      <>
                        <MessageSquareShare className="h-3.5 w-3.5 text-[var(--accent-hex)]" />
                        Copy WhatsApp Invite
                      </>
                    )}
                  </button>
                </form>

                {/* 2 Stacked CTA Buttons */}
                <div className="space-y-2.5 pt-1">
                  {actionError && (
                    <div className="flex items-start gap-2 rounded-xl border border-rose-400/45 bg-rose-950/60 px-3 py-2 text-xs text-rose-100">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-300" />
                      <span>{actionError}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleLaunchDemo}
                    disabled={launchingDemo || launchingGame}
                    className="cta-primary flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-bold tracking-wide disabled:opacity-60"
                  >
                    <Users className="h-4 w-4" />
                    <span>
                      {launchingDemo
                        ? "Preparing 6-Friend Circle..."
                        : "Launch Live Demo (6 Friends)"}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </button>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => {
                        playFrostChime("click", soundEnabled);
                        setModalError(null);
                        setHostNameTouched(false);
                        setFormHostName("");
                        setModalOpen(true);
                      }}
                      className="frost-pill flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-xs font-semibold text-white transition hover:bg-white/15"
                    >
                      Create / Join Room
                    </button>

                    <button
                      type="button"
                      onClick={handleLaunchFestiveGame}
                      disabled={launchingDemo || launchingGame}
                      className="frost-pill flex w-full items-center justify-center gap-1.5 rounded-2xl border-amber-400/35 px-4 py-3 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/15 hover:text-white disabled:opacity-60"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[var(--accent-hex)]" />
                      <span>
                        {launchingGame
                          ? "Opening Game..."
                          : "Festive Game (Guess Santa)"}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      </main>

      {/* Create / Join Room Frosted Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
          <div className="frost-card animate-modal-enter relative w-full max-w-md rounded-3xl p-6">
            <div className="flex items-center justify-between pb-4">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setModalMode("create")}
                  className={`font-mono-code rounded-xl px-3 py-1.5 text-xs font-bold ${
                    modalMode === "create"
                      ? "bg-white/20 text-white"
                      : "text-white/60 hover:text-white"
                  }`}
                >
                  CREATE ROOM
                </button>
                <button
                  type="button"
                  onClick={() => setModalMode("join")}
                  className={`font-mono-code rounded-xl px-3 py-1.5 text-xs font-bold ${
                    modalMode === "join"
                      ? "bg-white/20 text-white"
                      : "text-white/60 hover:text-white"
                  }`}
                >
                  JOIN CODE
                </button>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-white/70 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleModalSubmit} className="space-y-3.5">
              <div>
                <label className="font-mono-code mb-1 block text-[11px] text-[var(--text-secondary)]">
                  YOUR NAME
                </label>
                <input
                  type="text"
                  required
                  placeholder="Enter your name"
                  value={
                    hostNameTouched
                      ? formHostName
                      : formHostName || getInitialCreateRoomName(cognitoSession)
                  }
                  onChange={(e) => {
                    setHostNameTouched(true);
                    setFormHostName(e.target.value);
                  }}
                  className="frost-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="font-mono-code mb-1 block text-[11px] text-[var(--text-secondary)]">
                  ROOM CODE
                </label>
                <input
                  type="text"
                  required
                  value={formRoomCode}
                  onChange={(e) => setFormRoomCode(e.target.value.toUpperCase())}
                  className="frost-input font-mono-code w-full rounded-xl px-3.5 py-2.5 text-sm uppercase"
                />
              </div>

              {modalMode === "create" && (
                <>
                  <div>
                    <label className="font-mono-code mb-1 block text-[11px] text-[var(--text-secondary)]">
                      CIRCLE TITLE
                    </label>
                    <input
                      type="text"
                      required
                      value={formRoomTitle}
                      onChange={(e) => setFormRoomTitle(e.target.value)}
                      className="frost-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="font-mono-code text-[11px] text-[var(--text-secondary)]">
                        GROUP SIZE / TOTAL SEATS
                      </label>
                      <span className="font-mono-code text-[11px] text-[var(--accent-hex)]">
                        MIN {MIN_PLAYERS} · MAX {MAX_PLAYERS}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setFormMaxPlayers((n) => Math.max(MIN_PLAYERS, n - 1))
                        }
                        aria-label="Decrease group size"
                        className="frost-pill flex h-10 w-10 items-center justify-center rounded-xl text-white hover:bg-white/15"
                      >
                        <Minus className="h-4 w-4" />
                      </button>

                      <input
                        type="number"
                        min={MIN_PLAYERS}
                        max={MAX_PLAYERS}
                        value={formMaxPlayers}
                        onChange={(e) => {
                          const raw = Number(e.target.value);
                          if (!Number.isNaN(raw)) {
                            setFormMaxPlayers(
                              Math.min(MAX_PLAYERS, Math.max(1, Math.round(raw)))
                            );
                          }
                        }}
                        onBlur={() =>
                          setFormMaxPlayers((n) => clampMaxPlayers(n, 6))
                        }
                        aria-label="Group size"
                        className="frost-input font-mono-code h-10 flex-1 rounded-xl text-center text-sm font-bold"
                      />

                      <button
                        type="button"
                        onClick={() =>
                          setFormMaxPlayers((n) => Math.min(MAX_PLAYERS, n + 1))
                        }
                        aria-label="Increase group size"
                        className="frost-pill flex h-10 w-10 items-center justify-center rounded-xl text-white hover:bg-white/15"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-2 grid grid-cols-6 gap-1.5">
                      {[4, 6, 8, 12, 16, 24].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setFormMaxPlayers(preset)}
                          className={`font-mono-code rounded-lg border py-1.5 text-[11px] font-bold transition ${
                            formMaxPlayers === preset
                              ? "border-[var(--accent-hex)] bg-amber-500/25 text-white"
                              : "border-white/15 bg-black/20 text-white/65 hover:text-white"
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="font-mono-code mb-1 block text-[11px] text-[var(--text-secondary)]">
                      BUDGET (INR)
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {[300, 500, 1000].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setFormBudget(amt)}
                          className={`font-mono-code rounded-xl border py-2 text-xs font-bold transition ${
                            formBudget === amt
                              ? "border-[var(--accent-hex)] bg-amber-500/20 text-white"
                              : "border-white/15 bg-black/20 text-white/70"
                          }`}
                        >
                          ₹{amt}
                        </button>
                      ))}
                    </div>
                  </div>

                  {cognitoConfigured && (
                    <div className="rounded-2xl border border-white/15 bg-black/25 px-3.5 py-2.5 text-xs">
                      {cognitoSession ? (
                        <label className="flex cursor-pointer items-start gap-2.5">
                          <input
                            type="checkbox"
                            checked={formOrganizerProtected}
                            onChange={(e) =>
                              setFormOrganizerProtected(e.target.checked)
                            }
                            className="mt-0.5 h-4 w-4 rounded border-white/30 bg-black/30 accent-amber-500"
                          />
                          <span className="space-y-0.5">
                            <span className="flex items-center gap-1.5 font-semibold text-white">
                              <Lock className="h-3.5 w-3.5 text-amber-300" />
                              Lock organizer controls with Cognito
                            </span>
                            <span className="block text-[11px] text-[var(--text-secondary)] opacity-80">
                              Friends still join with just the room code — only your
                              account can run the draw or change rules.
                            </span>
                          </span>
                        </label>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openCognitoAuthModal()}
                          className="text-left text-[11px] text-amber-200 hover:text-amber-100 underline"
                        >
                          Optional: Sign in with Cognito to lock organizer controls &amp; save rooms.
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}

              {modalError && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-400/45 bg-rose-950/60 px-3 py-2 text-xs text-rose-100">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-300" />
                  <span>{modalError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="cta-primary mt-2 w-full rounded-2xl py-3 text-sm font-bold"
              >
                {submitting
                  ? "Opening..."
                  : modalMode === "create"
                  ? "Create & Enter Workspace"
                  : "Join Room Workspace"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
