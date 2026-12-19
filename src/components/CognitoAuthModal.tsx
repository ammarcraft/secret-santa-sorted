"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Edit3,
  Loader2,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  User,
  X,
} from "lucide-react";
import {
  confirmSignUp,
  DISPLAY_NAME_MAX,
  DISPLAY_NAME_MIN,
  getDisplayName,
  getStoredSession,
  isCognitoConfigured,
  resendConfirmationCode,
  signIn,
  signOut,
  signUp,
  subscribeCognitoAuth,
  updateDisplayName,
  type CognitoSession,
} from "@/lib/cognito";
import { ApiError, santaApi } from "@/lib/api";
import type { ProtectedRoomSummary } from "@/lib/types";
import { useThemeSettings } from "./ThemeProvider";
import { playFrostChime } from "@/lib/sound";
import { useRouter } from "next/navigation";

export function useCognitoSession(): CognitoSession | null {
  return useSyncExternalStore(
    subscribeCognitoAuth,
    getStoredSession,
    () => null
  );
}

export function openCognitoAuthModal() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("sss:open-auth"));
  }
}

export function CognitoAuthModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const { soundEnabled } = useThemeSettings();
  const session = useCognitoSession();
  const configured = isCognitoConfigured();
  const sessionSub = session?.sub ?? null;

  const [mode, setMode] = useState<"signin" | "signup" | "verify">("signin");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [editingName, setEditingName] = useState(false);
  const [editNameValue, setEditNameValue] = useState("");
  const [savingName, setSavingName] = useState(false);

  const [myRooms, setMyRooms] = useState<ProtectedRoomSummary[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [roomsError, setRoomsError] = useState<{
    message: string;
    status?: number;
  } | null>(null);
  const [roomsRefreshTick, setRoomsRefreshTick] = useState(0);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !sessionSub) return;

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 10_000);
    let active = true;

    (async () => {
      setLoadingRooms(true);
      setRoomsError(null);
      try {
        const list = await santaApi.getMyRooms({ signal: controller.signal });
        if (active) {
          setMyRooms(list);
        }
      } catch (err) {
        if (!active) return;
        if (err instanceof DOMException && err.name === "AbortError") {
          setRoomsError({
            message: "Request timed out after 10s. Check your connection and retry.",
          });
        } else if (err instanceof ApiError) {
          setRoomsError({
            status: err.status,
            message:
              err.status === 401
                ? "Session expired — please sign out and sign in again."
                : `${err.message} (HTTP ${err.status})`,
          });
        } else {
          setRoomsError({
            message:
              err instanceof Error
                ? err.message
                : "Network or CORS error loading protected rooms.",
          });
        }
      } finally {
        window.clearTimeout(timeoutId);
        if (active) setLoadingRooms(false);
      }
    })();

    return () => {
      active = false;
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [open, sessionSub, roomsRefreshTick]);

  if (!open || !configured || typeof document === "undefined") return null;

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await signIn(email, password);
      playFrostChime("celebrate", soundEnabled);
      setPassword("");
    } catch (err) {
      playFrostChime("error", soundEnabled);
      setError(err instanceof Error ? err.message : "Failed to sign in.");
    } finally {
      setBusy(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await signUp(email, password, displayName);
      playFrostChime("click", soundEnabled);
      if (res.userConfirmed) {
        await signIn(email, password);
        setPassword("");
      } else {
        setMode("verify");
        setNotice(
          "We sent a 6-digit verification code to your email (check spam/junk if missing)."
        );
      }
    } catch (err) {
      playFrostChime("error", soundEnabled);
      setError(err instanceof Error ? err.message : "Failed to create account.");
    } finally {
      setBusy(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await confirmSignUp(email, otpCode);
      if (password) {
        await signIn(email, password);
        setPassword("");
      } else {
        setMode("signin");
        setNotice("Email verified! Sign in with your password.");
      }
      playFrostChime("celebrate", soundEnabled);
    } catch (err) {
      playFrostChime("error", soundEnabled);
      setError(err instanceof Error ? err.message : "Invalid verification code.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingName(true);
    setError(null);
    setNotice(null);
    try {
      await updateDisplayName(editNameValue);
      setEditingName(false);
      setNotice("Display name updated.");
      playFrostChime("click", soundEnabled);
    } catch (err) {
      playFrostChime("error", soundEnabled);
      setError(err instanceof Error ? err.message : "Failed to update display name.");
    } finally {
      setSavingName(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    try {
      await signOut();
      setMyRooms([]);
      setRoomsError(null);
      setEditingName(false);
      playFrostChime("click", soundEnabled);
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      style={{ zIndex: 70 }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Organizer Cognito Account"
        className="animate-modal-enter w-full max-w-md rounded-3xl p-6 space-y-4"
        style={{
          background: "var(--popover-bg)",
          border: "1px solid var(--popover-border)",
          backdropFilter: "blur(20px)",
          WebkitBackdropFilter: "blur(20px)",
          boxShadow: "0 20px 50px rgba(0, 0, 0, 0.65)",
        }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[var(--accent-hex)]" />
            <h2 className="text-sm font-bold text-white">
              {session ? "Organizer Account" : "Optional Organizer Sign-In"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-white/70 hover:bg-white/10 hover:text-white"
            aria-label="Close account modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {notice && (
          <div className="flex items-start gap-2 rounded-xl border border-emerald-400/40 bg-emerald-950/50 px-3 py-2 text-xs text-emerald-100">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" />
            <span>{notice}</span>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-400/45 bg-rose-950/60 px-3 py-2 text-xs text-rose-100">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-300" />
            <span>{error}</span>
          </div>
        )}

        {session ? (
          <div className="space-y-4">
            {/* Profile Card: Display Name + Email + Inline Edit Name */}
            <div className="rounded-2xl border border-emerald-400/35 bg-emerald-500/15 px-3.5 py-3 text-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <User className="h-3.5 w-3.5 shrink-0 text-[var(--accent-hex)]" />
                  <span className="truncate text-sm font-bold text-white">
                    {session.name ? session.name : getDisplayName(session)}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {!editingName && (
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setNotice(null);
                        setEditNameValue(session.name || "");
                        setEditingName(true);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-black/25 px-2 py-1 text-[10px] font-semibold text-white/85 hover:bg-white/10"
                    >
                      <Edit3 className="h-3 w-3" />
                      Edit Name
                    </button>
                  )}
                  <span className="font-mono-code text-[10px] font-bold text-emerald-300">
                    VERIFIED
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 text-[11px] text-white/75">
                <Mail className="h-3 w-3 shrink-0 text-emerald-300/80" />
                <span className="truncate">{session.email}</span>
              </div>

              {editingName && (
                <form onSubmit={handleSaveName} className="space-y-2 pt-1">
                  {!session.accessToken ? (
                    <p className="text-[11px] text-amber-200">
                      This older session lacks an access token. Please sign out and sign in once to edit your name.
                    </p>
                  ) : (
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        required
                        minLength={DISPLAY_NAME_MIN}
                        maxLength={DISPLAY_NAME_MAX}
                        placeholder="Enter display name (2–40 chars)"
                        value={editNameValue}
                        onChange={(e) => setEditNameValue(e.target.value)}
                        className="frost-input flex-1 rounded-xl px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="submit"
                        disabled={savingName}
                        className="cta-primary inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" />
                        {savingName ? "Saving..." : "Save"}
                      </button>
                      <button
                        type="button"
                        disabled={savingName}
                        onClick={() => setEditingName(false)}
                        className="frost-pill rounded-xl px-2.5 py-1.5 text-xs text-white/75 hover:text-white"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </form>
              )}
            </div>

            {/* Protected Rooms List */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono-code text-[10px] font-bold tracking-wider text-[var(--accent-hex)]">
                  MY PROTECTED ROOMS
                </span>
                <button
                  type="button"
                  disabled={loadingRooms}
                  onClick={() => setRoomsRefreshTick((t) => t + 1)}
                  className="inline-flex items-center gap-1 text-[10px] text-white/60 hover:text-white disabled:opacity-40"
                  title="Refresh protected rooms"
                >
                  <RefreshCw className={`h-3 w-3 ${loadingRooms ? "animate-spin" : ""}`} />
                  Refresh
                </button>
              </div>

              {loadingRooms ? (
                <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/30 p-3 text-xs text-white/70">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-hex)]" />
                  <span>Loading protected rooms...</span>
                </div>
              ) : roomsError ? (
                <div className="space-y-2 rounded-xl border border-rose-400/40 bg-rose-950/45 p-3 text-xs text-rose-100">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-300" />
                    <span>{roomsError.message}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRoomsRefreshTick((t) => t + 1)}
                    className="frost-pill inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/15"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Retry
                  </button>
                </div>
              ) : myRooms.length === 0 ? (
                <div className="rounded-xl border border-white/10 bg-black/30 p-3 text-xs text-white/65">
                  No protected rooms yet. Toggle Cognito Lock when creating a room.
                </div>
              ) : (
                <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                  {myRooms.map((r) => (
                    <button
                      key={r.code}
                      type="button"
                      onClick={() => {
                        onClose();
                        router.push(`/room/${r.code}`);
                      }}
                      className="flex w-full items-center justify-between rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-left text-xs transition hover:border-amber-400/45 hover:bg-white/10"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-semibold text-white truncate">
                          <Lock className="h-3 w-3 text-amber-300 shrink-0" />
                          <span className="truncate">{r.title}</span>
                        </div>
                        <div className="font-mono-code text-[10px] text-white/60">
                          {r.code} · {r.maxPlayers} seats
                        </div>
                      </div>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--accent-hex)]" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleSignOut}
              className="frost-pill flex w-full items-center justify-center gap-2 rounded-2xl py-2.5 text-xs font-bold text-rose-200 hover:bg-rose-500/20 disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        ) : (
          <div className="space-y-3.5">
            {mode !== "verify" && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setNotice(null);
                    setMode("signin");
                  }}
                  className={`font-mono-code rounded-xl px-3 py-1.5 text-xs font-bold ${
                    mode === "signin"
                      ? "bg-white/20 text-white"
                      : "text-white/60 hover:text-white"
                  }`}
                >
                  SIGN IN
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setNotice(null);
                    setMode("signup");
                  }}
                  className={`font-mono-code rounded-xl px-3 py-1.5 text-xs font-bold ${
                    mode === "signup"
                      ? "bg-white/20 text-white"
                      : "text-white/60 hover:text-white"
                  }`}
                >
                  CREATE ACCOUNT
                </button>
              </div>
            )}

            {mode === "verify" ? (
              <form onSubmit={handleVerify} className="space-y-3">
                <div>
                  <label className="font-mono-code mb-1 block text-[11px] text-[var(--text-secondary)]">
                    6-DIGIT EMAIL VERIFICATION CODE
                  </label>
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    placeholder="123456"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    className="frost-input font-mono-code w-full rounded-xl px-3.5 py-2.5 text-sm tracking-widest"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="cta-primary w-full rounded-2xl py-2.5 text-xs font-bold disabled:opacity-50"
                >
                  {busy ? "Verifying..." : "Verify Email & Sign In"}
                </button>
                <div className="flex items-center justify-between text-[11px] text-white/65">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      try {
                        await resendConfirmationCode(email);
                        setNotice("Verification code re-sent. Check inbox & spam.");
                      } catch (err) {
                        setError(
                          err instanceof Error ? err.message : "Failed to resend code."
                        );
                      }
                    }}
                    className="underline hover:text-white"
                  >
                    Resend code
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("signin")}
                    className="hover:text-white"
                  >
                    Back to Sign In
                  </button>
                </div>
              </form>
            ) : (
              <form
                onSubmit={mode === "signin" ? handleSignIn : handleSignUp}
                className="space-y-3"
              >
                {mode === "signup" && (
                  <div>
                    <label className="font-mono-code mb-1 block text-[11px] text-[var(--text-secondary)]">
                      YOUR NAME (DISPLAY NAME)
                    </label>
                    <input
                      type="text"
                      required
                      minLength={DISPLAY_NAME_MIN}
                      maxLength={DISPLAY_NAME_MAX}
                      autoComplete="name"
                      placeholder="e.g. Maya Sharma"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="frost-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                    />
                  </div>
                )}

                <div>
                  <label className="font-mono-code mb-1 block text-[11px] text-[var(--text-secondary)]">
                    EMAIL
                  </label>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="organizer@campus.in"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="frost-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="font-mono-code mb-1 block text-[11px] text-[var(--text-secondary)]">
                    PASSWORD
                  </label>
                  <input
                    type="password"
                    required
                    autoComplete={
                      mode === "signin" ? "current-password" : "new-password"
                    }
                    placeholder="Min 8 chars, upper + lower + number"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="frost-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="cta-primary w-full rounded-2xl py-2.5 text-xs font-bold disabled:opacity-50"
                >
                  {busy
                    ? "Please wait..."
                    : mode === "signin"
                    ? "Sign In"
                    : "Create Organizer Account"}
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
