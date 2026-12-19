import { generateConstrainedDraw, isSingleHamiltonianCycle, repairDropout } from "./solver";
import { getAuthHeader, getStoredSession } from "./cognito";
import {
  buildSupportCircle,
  grantOneTimeReward,
  hydrateParticipantEconomy,
  hydrateRoomEconomy,
  qualifiesForCluesReward,
  qualifiesForVibeReward,
  qualifiesForWishlistReward,
  validateAndApplyHeartGift,
} from "./economy";
import type {
  AuditEvent,
  BlindRoomView,
  BudgetConfig,
  ConflictReport,
  ExclusionRule,
  GiftStatus,
  GuessState,
  LeaderboardEntry,
  MaskedEdge,
  Participant,
  ParticipantSelfView,
  ProtectedRoomSummary,
  SecretRoomRecord,
  VibeTags,
  WhisperMessage,
  WishlistItem,
} from "./types";

const API_BASE = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "";
const STORAGE_PREFIX = "sss_room_v1_";
const memoryStore = new Map<string, SecretRoomRecord>();

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 24;

export function clampMaxPlayers(value: unknown, fallback = 6): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, fallback));
  return Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, Math.round(num)));
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function readLocalRoom(code: string): SecretRoomRecord | null {
  const normalized = code.trim().toUpperCase();
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${normalized}`);
      if (raw) {
        const parsed = hydrateRoomEconomy(JSON.parse(raw) as SecretRoomRecord);
        memoryStore.set(normalized, parsed);
        return parsed;
      }
    } catch {
      // ignore storage errors
    }
  }
  const mem = memoryStore.get(normalized);
  return mem ? hydrateRoomEconomy(mem) : null;
}

function writeLocalRoom(room: SecretRoomRecord): void {
  const normalized = room.code.trim().toUpperCase();
  hydrateRoomEconomy(room);
  room.version = (room.version ?? 0) + 1;
  memoryStore.set(normalized, room);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        `${STORAGE_PREFIX}${normalized}`,
        JSON.stringify(room)
      );
    } catch {
      // ignore storage quota errors
    }
  }
}

function generateMaskedAliases(participants: Participant[]): Record<string, string> {
  const active = participants.filter((p) => p.status !== "DROPPED");
  const indices = active.map((_, i) => i + 1);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  const map: Record<string, string> = {};
  active.forEach((p, idx) => {
    map[p.id] = `P${indices[idx]}`;
  });
  return map;
}

function buildLeaderboard(room: SecretRoomRecord): LeaderboardEntry[] {
  return room.participants
    .filter((p) => p.status !== "DROPPED")
    .map((p) => {
      const gs = room.guessByReceiver[p.id] ?? {
        unlockedCount: 0,
        heartsLeft: 3,
        guesses: [],
        solved: false,
        failed: false,
        score: 0,
      };
      return {
        participantId: p.id,
        name: p.name,
        solved: gs.solved,
        cluesUsed: gs.unlockedCount,
        heartsRemaining: gs.heartsLeft,
        score: gs.score,
      };
    })
    .sort((a, b) => b.score - a.score || a.cluesUsed - b.cluesUsed);
}

function sanitizePublicParticipant(p: Participant): Participant {
  return {
    id: p.id,
    name: p.name,
    handle: p.handle,
    isHost: p.isHost,
    status: p.status,
    vibeTags: p.vibeTags,
    wishlist: p.wishlist,
  };
}

/**
 * Strict Blind Organizer projection.
 * NEVER returns raw `assignments`, `maskedAliasById`, or private wallet/giftedToIds fields.
 */
export function projectBlindRoomView(room: SecretRoomRecord): BlindRoomView {
  hydrateRoomEconomy(room);
  const hasDraw = Object.keys(room.assignments).length > 0;
  const maskedNodes = room.participants
    .filter((p) => p.status !== "DROPPED")
    .map((p) => ({
      maskedId: room.maskedAliasById[p.id] ?? "P?",
      active: true,
    }))
    .sort((a, b) => {
      const na = parseInt(a.maskedId.slice(1), 10) || 0;
      const nb = parseInt(b.maskedId.slice(1), 10) || 0;
      return na - nb;
    });

  const maskedEdges: MaskedEdge[] = hasDraw
    ? Object.entries(room.assignments)
        .map(([giverId, receiverId]) => {
          const fromMasked = room.maskedAliasById[giverId];
          const toMasked = room.maskedAliasById[receiverId];
          if (!fromMasked || !toMasked) return null;
          const repairKind = room.repairedEdgeKeys[`${giverId}->${receiverId}`];
          return {
            fromMasked,
            toMasked,
            repaired: Boolean(repairKind),
            kind: repairKind,
          } as MaskedEdge;
        })
        .filter((e): e is MaskedEdge => e !== null)
    : [];

  const status: BlindRoomView["status"] = room.lastConflict
    ? "CONFLICT"
    : hasDraw
    ? "DRAW_ACTIVE"
    : "WAITING";

  const activeCount = room.participants.filter((p) => p.status !== "DROPPED").length;
  const maxPlayers = clampMaxPlayers(
    room.maxPlayers ?? room.seatCapacity,
    Math.max(6, activeCount)
  );

  return {
    code: room.code,
    title: room.title,
    exchangeDate: room.exchangeDate,
    maxPlayers,
    seatCapacity: maxPlayers,
    organizerProtected: Boolean(room.organizerProtected),
    isOwner: Boolean(
      room.organizerProtected &&
        room.ownerSub &&
        getStoredSession()?.sub === room.ownerSub
    ),
    budget: room.budget,
    status,
    participants: room.participants.map(sanitizePublicParticipant),
    exclusions: room.exclusions,
    drawMeta: {
      hasDraw,
      isHamiltonianCycle: room.isHamiltonianCycle,
      drawnAt: room.drawnAt,
      maskedNodes,
      maskedEdges,
      lastRepairStats: room.lastRepairStats,
    },
    auditTimeline: room.auditTimeline,
    leaderboard: buildLeaderboard(room),
    supportCircle: buildSupportCircle(room),
    lastConflict: room.lastConflict,
  };
}

export function projectParticipantSelfView(
  room: SecretRoomRecord,
  participantId: string
): ParticipantSelfView | null {
  hydrateRoomEconomy(room);
  const rawParticipant = room.participants.find((p) => p.id === participantId);
  if (!rawParticipant) return null;
  const gs = room.guessByReceiver[participantId];
  const hydrated = hydrateParticipantEconomy(rawParticipant, gs?.heartsLeft);

  const hasDraw = Object.keys(room.assignments).length > 0;
  const receiverId = room.assignments[participantId];
  const receiver = receiverId
    ? room.participants.find((p) => p.id === receiverId)
    : undefined;

  const pairKeyOut = receiverId ? `${participantId}->${receiverId}` : "";
  const santaId = Object.keys(room.assignments).find(
    (g) => room.assignments[g] === participantId
  );
  const pairKeyIn = santaId ? `${santaId}->${participantId}` : "";

  const incomingCluesRaw = santaId ? room.cluesByGiver[santaId] ?? [] : [];
  const nonEmptyClues = incomingCluesRaw
    .map((c) => String(c ?? "").trim())
    .filter((c) => c.length > 0);
  const rawGuessState: GuessState = gs ?? {
    unlockedCount: 0,
    heartsLeft: hydrated.hearts ?? 3,
    guesses: [],
    solved: false,
    failed: false,
    score: 0,
  };
  const guessState: GuessState = {
    ...rawGuessState,
    heartsLeft: hydrated.hearts ?? 3,
    failed: (hydrated.hearts ?? 3) <= 0 && !rawGuessState.solved,
    unlockedCount: Math.min(rawGuessState.unlockedCount, nonEmptyClues.length),
  };

  return {
    participant: sanitizePublicParticipant(hydrated),
    hasDraw,
    unwrapped: Boolean(room.unwrappedByGiver[participantId]),
    receiver:
      receiver && hydrated.status !== "DROPPED"
        ? {
            id: receiver.id,
            name: receiver.name,
            vibeTags: receiver.vibeTags,
            wishlist: receiver.wishlist,
          }
        : undefined,
    giftStatus: room.giftStatusByGiver[participantId] ?? "CLAIMED",
    cluesWrittenForReceiver: room.cluesByGiver[participantId] ?? ["", "", ""],
    whisperToReceiver: pairKeyOut ? room.whispersByPair[pairKeyOut] ?? [] : [],
    incomingSantaClues: {
      unlockedClues: nonEmptyClues.slice(0, guessState.unlockedCount),
      totalClues: nonEmptyClues.length,
      guessState,
      candidates: room.participants
        .filter((p) => p.id !== participantId && p.status !== "DROPPED")
        .map((p) => ({ id: p.id, name: p.name })),
    },
    whisperFromSanta: pairKeyIn ? room.whispersByPair[pairKeyIn] ?? [] : [],
    wallet: {
      candyCoins: hydrated.candyCoins ?? 60,
      rewardFlags: hydrated.rewardFlags ?? {},
      heartGiftsSent: hydrated.heartGiftsSent ?? 0,
      heartGiftsReceived: hydrated.heartGiftsReceived ?? 0,
      giftedToIds: hydrated.giftedToIds ?? [],
      unseenLifelines: hydrated.unseenLifelines ?? 0,
      pendingLifelineNotice: Boolean(hydrated.pendingLifelineNotice),
    },
    supportCircle: buildSupportCircle(room),
  };
}

export function createDemoRoomRecord(code = "DEMO-26"): SecretRoomRecord {
  const participants: Participant[] = [
    {
      id: "p_aarav",
      name: "Aarav",
      handle: "@aarav.k",
      isHost: true,
      status: "READY",
      vibeTags: { cozyVsTech: "Tech", funnyVsUseful: "Useful", sweetVsPractical: "Practical" },
      wishlist: [
        {
          id: "w1",
          title: "Keychron Coiled USB-C Cable",
          url: "https://amazon.in",
          priceInr: 499,
          priority: true,
        },
        {
          id: "w2",
          title: "Blue Tokai Attikan Roast",
          url: "https://bluetokaicoffee.com",
          priceInr: 480,
          priority: false,
        },
      ],
    },
    {
      id: "p_diya",
      name: "Diya",
      handle: "@diya.m",
      status: "READY",
      vibeTags: { cozyVsTech: "Cozy", funnyVsUseful: "Useful", sweetVsPractical: "Sweet" },
      wishlist: [
        {
          id: "w3",
          title: "Ceramic Matcha Whisk Set",
          url: "https://amazon.in",
          priceInr: 520,
          priority: true,
        },
      ],
    },
    {
      id: "p_kabir",
      name: "Kabir",
      handle: "@kabir.s",
      status: "READY",
      vibeTags: { cozyVsTech: "Tech", funnyVsUseful: "Funny", sweetVsPractical: "Practical" },
      wishlist: [
        {
          id: "w4",
          title: "Desk Cable Organizer Dock",
          url: "https://flipkart.com",
          priceInr: 449,
          priority: true,
        },
      ],
    },
    {
      id: "p_meera",
      name: "Meera",
      handle: "@meera.r",
      status: "READY",
      vibeTags: { cozyVsTech: "Cozy", funnyVsUseful: "Funny", sweetVsPractical: "Sweet" },
      wishlist: [
        {
          id: "w5",
          title: "Mulled Spice Scented Candle",
          url: "https://nykaa.com",
          priceInr: 490,
          priority: true,
        },
      ],
    },
    {
      id: "p_rohan",
      name: "Rohan",
      handle: "@rohan.v",
      status: "READY",
      vibeTags: { cozyVsTech: "Tech", funnyVsUseful: "Useful", sweetVsPractical: "Practical" },
      wishlist: [
        {
          id: "w6",
          title: "Anker Braided MagSafe Stand",
          url: "https://amazon.in",
          priceInr: 550,
          priority: true,
        },
      ],
    },
    {
      id: "p_zoya",
      name: "Zoya",
      handle: "@zoya.n",
      status: "READY",
      vibeTags: { cozyVsTech: "Cozy", funnyVsUseful: "Useful", sweetVsPractical: "Sweet" },
      wishlist: [
        {
          id: "w7",
          title: "Lindt Sea Salt Dark Truffles",
          url: "https://blinkit.com",
          priceInr: 475,
          priority: true,
        },
      ],
    },
  ];

  const exclusions: ExclusionRule[] = [
    {
      id: "ex_1",
      fromId: "p_aarav",
      toId: "p_diya",
      direction: "mutual",
      label: "Roommates",
    },
    {
      id: "ex_2",
      fromId: "p_kabir",
      toId: "p_meera",
      direction: "mutual",
      label: "Couples",
    },
    {
      id: "ex_3",
      fromId: "p_rohan",
      toId: "p_zoya",
      direction: "directed",
      label: "Last Year",
    },
  ];

  const draw = generateConstrainedDraw(participants, exclusions);
  const assignments = draw.assignments ?? {};
  const cluesByGiver: Record<string, string[]> = {};
  const defaultCluesByName: Record<string, string[]> = {
    Aarav: [
      "I always show up to calls with a mechanical keyboard.",
      "My wishlist has dark roast coffee from Chikmagalur.",
      "I created this room.",
    ],
    Diya: [
      "I prefer cozy ceramic mugs over tech gadgets.",
      "I live in the same flat as the room host.",
      "My initials come right after C.",
    ],
    Kabir: [
      "My desk setup is strictly cable-managed.",
      "I lean funny + practical on vibe checks.",
      "I cannot draw Meera this year.",
    ],
    Meera: [
      "Scented candles are top of my wishlist.",
      "I picked Cozy + Funny + Sweet.",
      "My name starts with M.",
    ],
    Rohan: [
      "I'm team MagSafe accessories.",
      "Last year I gifted Zoya.",
      "My handle ends in .v",
    ],
    Zoya: [
      "Dark chocolate truffles never miss for me.",
      "I'm the final seat in the 6-friend circle.",
      "My name starts with the last letter of the alphabet.",
    ],
  };

  for (const p of participants) {
    cluesByGiver[p.id] = defaultCluesByName[p.name] ?? [
      "Check my vibe tags for a hint.",
      "I'm inside this 6-friend circle.",
      "Look at who's in the room!",
    ];
    p.candyCoins = 130; // 60 start + 25 wishlist + 15 vibe + 30 clues
    p.rewardFlags = {
      wishlist_saved: true,
      vibe_saved: true,
      clues_saved: true,
    };
    p.hearts = p.id === "p_kabir" ? 1 : p.id === "p_meera" ? 2 : 3;
    p.heartGiftsSent = 0;
    p.heartGiftsReceived = 0;
    p.giftedToIds = [];
    p.unseenLifelines = 0;
    p.pendingLifelineNotice = false;
  }

  return {
    code: code.toUpperCase(),
    title: "Winter Hostel & Campus Crew",
    exchangeDate: "DEC 25",
    maxPlayers: 6,
    seatCapacity: 6,
    version: 0,
    budget: {
      preset: "campus",
      amountInr: 500,
      includeShippingBuffer: true,
    },
    participants,
    exclusions,
    assignments,
    isHamiltonianCycle: Boolean(draw.isHamiltonianCycle),
    drawnAt: nowIso(),
    maskedAliasById: generateMaskedAliases(participants),
    repairedEdgeKeys: {},
    unwrappedByGiver: {},
    giftStatusByGiver: {
      p_aarav: "CLAIMED",
      p_diya: "ORDERED",
      p_kabir: "CLAIMED",
      p_meera: "SHIPPED",
      p_rohan: "CLAIMED",
      p_zoya: "CLAIMED",
    },
    cluesByGiver,
    whispersByPair: {},
    guessByReceiver: {
      p_kabir: {
        unlockedCount: 1,
        heartsLeft: 1,
        guesses: [],
        solved: false,
        failed: false,
        score: 0,
      },
      p_meera: {
        unlockedCount: 1,
        heartsLeft: 2,
        guesses: [],
        solved: false,
        failed: false,
        score: 0,
      },
    },
    auditTimeline: [
      {
        id: uid("evt"),
        timestamp: nowIso(),
        type: "ROOM_CREATED",
        message: "Room initialized with ₹500 budget (+ ₹100 shipping buffer).",
      },
      {
        id: uid("evt"),
        timestamp: nowIso(),
        type: "EXCLUSION_UPDATED",
        message: "3 exclusion constraints active (Roommates, Couples, Last Year).",
      },
      {
        id: uid("evt"),
        timestamp: nowIso(),
        type: "DRAW_RUN",
        message:
          "Blind draw executed: 6-node Hamiltonian cycle locked with zero pair leakage.",
      },
    ],
  };
}

async function remoteFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const authHeaders = await getAuthHeader();
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...authHeaders,
      ...(init?.headers ?? {}),
    },
  });
  const text = await res.text();
  if (!res.ok) {
    let message = text || `API error ${res.status}`;
    try {
      const parsed = JSON.parse(text) as { error?: string; message?: string };
      message = parsed.error || parsed.message || message;
    } catch {
      // keep raw text
    }
    throw new ApiError(res.status, message);
  }
  return (text ? JSON.parse(text) : {}) as T;
}

async function seedRemoteDemoRoom(demoCode = "DEMO-26"): Promise<BlindRoomView> {
  const seed = createDemoRoomRecord(demoCode);
  const host = seed.participants[0];

  const created = await remoteFetch<{ room: BlindRoomView; hostId: string }>(
    "/rooms",
    {
      method: "POST",
      body: JSON.stringify({
        code: demoCode,
        title: seed.title,
        hostName: host.name,
        hostHandle: host.handle,
        seatCapacity: seed.seatCapacity,
        budget: seed.budget,
      }),
    }
  );

  const idBySeedId = new Map<string, string>();
  idBySeedId.set(host.id, created.hostId);

  for (const p of seed.participants.slice(1)) {
    const joined = await remoteFetch<{
      room: BlindRoomView;
      participantId: string;
    }>(`/rooms/${demoCode}/join`, {
      method: "POST",
      body: JSON.stringify({ name: p.name, handle: p.handle }),
    });
    idBySeedId.set(p.id, joined.participantId);
  }

  for (const ex of seed.exclusions) {
    const fromId = idBySeedId.get(ex.fromId);
    const toId = idBySeedId.get(ex.toId);
    if (!fromId || !toId) continue;
    await remoteFetch<BlindRoomView>(`/rooms/${demoCode}/exclusions`, {
      method: "POST",
      body: JSON.stringify({
        fromId,
        toId,
        direction: ex.direction,
        label: ex.label,
      }),
    });
  }

  // Sequential updates prevent DynamoDB single-item last-writer-wins races
  for (const p of seed.participants) {
    const realId = idBySeedId.get(p.id);
    if (!realId) continue;
    if (p.vibeTags) {
      await remoteFetch(`/rooms/${demoCode}/vibe`, {
        method: "PUT",
        body: JSON.stringify({ participantId: realId, vibeTags: p.vibeTags }),
      });
    }
    if (p.wishlist.length > 0) {
      await remoteFetch(`/rooms/${demoCode}/wishlist`, {
        method: "PUT",
        body: JSON.stringify({ participantId: realId, wishlist: p.wishlist }),
      });
    }
    const clues = seed.cluesByGiver[p.id];
    if (clues) {
      await remoteFetch(`/rooms/${demoCode}/clues`, {
        method: "PUT",
        body: JSON.stringify({ giverId: realId, clues }),
      });
    }
    const status = seed.giftStatusByGiver[p.id];
    if (status && status !== "CLAIMED") {
      await remoteFetch(`/rooms/${demoCode}/gift-status`, {
        method: "PUT",
        body: JSON.stringify({ giverId: realId, status }),
      });
    }
  }

  const drawRes = await remoteFetch<{ room: BlindRoomView; ok: boolean }>(
    `/rooms/${demoCode}/draw`,
    { method: "POST" }
  );
  return drawRes.room;
}

function appendAudit(
  room: SecretRoomRecord,
  type: AuditEvent["type"],
  message: string
) {
  room.auditTimeline = [
    {
      id: uid("evt"),
      timestamp: nowIso(),
      type,
      message,
    },
    ...room.auditTimeline,
  ].slice(0, 25);
}

function assertLocalOrganizer(room: SecretRoomRecord): void {
  if (!room.organizerProtected) return;
  const session = getStoredSession();
  if (!session?.sub) {
    throw new ApiError(401, "Sign in with Cognito to perform this action.");
  }
  if (session.sub !== room.ownerSub) {
    throw new ApiError(
      403,
      "Only the room organizer (Cognito owner) can perform this action."
    );
  }
}

function getOrSeedRoom(code: string): SecretRoomRecord {
  const normalized = code.trim().toUpperCase();
  const existing = readLocalRoom(normalized);
  if (existing) return existing;
  const seeded = createDemoRoomRecord(normalized);
  writeLocalRoom(seeded);
  return seeded;
}

export const santaApi = {
  isRemote: Boolean(API_BASE),

  async launchDemoRoom(): Promise<BlindRoomView> {
    const demoCode = "DEMO-26";
    if (API_BASE) {
      try {
        const existing = await remoteFetch<BlindRoomView>(
          `/rooms/${demoCode}/blind`
        );
        if (existing.participants.length >= 6 && existing.drawMeta.hasDraw) {
          return existing;
        }
      } catch (err) {
        if (!(err instanceof ApiError && err.status === 404)) {
          throw err;
        }
      }
      return seedRemoteDemoRoom(demoCode);
    }
    const fresh = createDemoRoomRecord(demoCode);
    writeLocalRoom(fresh);
    return projectBlindRoomView(fresh);
  },

  async createRoom(input: {
    code?: string;
    title: string;
    hostName: string;
    hostHandle?: string;
    maxPlayers?: number;
    seatCapacity?: number;
    organizerProtected?: boolean;
    budget?: BudgetConfig;
  }): Promise<{ room: BlindRoomView; hostId: string }> {
    const code = (
      input.code?.trim() ||
      `SANTA-${Math.floor(10 + Math.random() * 89)}`
    ).toUpperCase();

    const requestedMax = input.maxPlayers ?? input.seatCapacity;
    if (
      requestedMax !== undefined &&
      (!Number.isFinite(Number(requestedMax)) ||
        Number(requestedMax) < MIN_PLAYERS ||
        Number(requestedMax) > MAX_PLAYERS)
    ) {
      throw new ApiError(
        400,
        `Group size must be between ${MIN_PLAYERS} and ${MAX_PLAYERS} players.`
      );
    }
    const maxPlayers = clampMaxPlayers(requestedMax, 6);
    const organizerProtected = Boolean(input.organizerProtected);

    if (API_BASE) {
      return remoteFetch<{ room: BlindRoomView; hostId: string }>("/rooms", {
        method: "POST",
        body: JSON.stringify({
          ...input,
          code,
          maxPlayers,
          seatCapacity: maxPlayers,
          organizerProtected,
        }),
      });
    }

    const session = getStoredSession();
    if (organizerProtected && !session?.sub) {
      throw new ApiError(401, "Sign in with Cognito to lock organizer controls.");
    }

    const hostId = uid("p");
    const room: SecretRoomRecord = {
      code,
      title: input.title.trim() || "Secret Santa Circle",
      exchangeDate: "DEC 25",
      maxPlayers,
      seatCapacity: maxPlayers,
      organizerProtected,
      ownerSub: organizerProtected ? session?.sub : undefined,
      version: 0,
      budget: input.budget ?? {
        preset: "campus",
        amountInr: 500,
        includeShippingBuffer: false,
      },
      participants: [
        hydrateParticipantEconomy({
          id: hostId,
          name: input.hostName.trim() || "Host",
          handle: input.hostHandle?.trim(),
          isHost: true,
          status: "READY",
          wishlist: [],
        }),
      ],
      exclusions: [],
      assignments: {},
      isHamiltonianCycle: false,
      maskedAliasById: {},
      repairedEdgeKeys: {},
      unwrappedByGiver: {},
      giftStatusByGiver: {},
      cluesByGiver: {},
      whispersByPair: {},
      guessByReceiver: {},
      auditTimeline: [
        {
          id: uid("evt"),
          timestamp: nowIso(),
          type: "ROOM_CREATED",
          message: `Room ${code} created by ${input.hostName.trim() || "Host"}.`,
        },
      ],
    };
    writeLocalRoom(room);
    return { room: projectBlindRoomView(room), hostId };
  },

  async getMyRooms(options?: { signal?: AbortSignal }): Promise<ProtectedRoomSummary[]> {
    if (API_BASE) {
      const res = await remoteFetch<{ rooms: ProtectedRoomSummary[] }>("/my-rooms", {
        signal: options?.signal,
      });
      return res.rooms ?? [];
    }
    const session = getStoredSession();
    if (!session?.sub) return [];
    const results: ProtectedRoomSummary[] = [];
    for (const room of memoryStore.values()) {
      if (room.organizerProtected && room.ownerSub === session.sub) {
        results.push({
          code: room.code,
          title: room.title,
          maxPlayers: room.maxPlayers ?? room.seatCapacity ?? 6,
          createdAt: room.auditTimeline?.[0]?.timestamp ?? nowIso(),
        });
      }
    }
    return results;
  },

  async joinRoom(
    code: string,
    input: { name: string; handle?: string }
  ): Promise<{ room: BlindRoomView; participantId: string }> {
    const normalized = code.trim().toUpperCase();
    if (API_BASE) {
      return remoteFetch<{ room: BlindRoomView; participantId: string }>(
        `/rooms/${normalized}/join`,
        {
          method: "POST",
          body: JSON.stringify(input),
        }
      );
    }

    const room = getOrSeedRoom(normalized);
    const trimmed = input.name.trim();
    const existing = room.participants.find(
      (p) => p.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (existing) {
      if (input.handle) existing.handle = input.handle;
      writeLocalRoom(room);
      return { room: projectBlindRoomView(room), participantId: existing.id };
    }

    const activeCount = room.participants.filter(
      (p) => p.status !== "DROPPED"
    ).length;
    const maxPlayers = clampMaxPlayers(
      room.maxPlayers ?? room.seatCapacity,
      Math.max(6, activeCount)
    );
    room.maxPlayers = maxPlayers;
    room.seatCapacity = maxPlayers;

    if (activeCount >= maxPlayers) {
      throw new ApiError(
        409,
        `Room is full (${activeCount} of ${maxPlayers} seats filled).`
      );
    }

    const participantId = uid("p");
    room.participants.push(
      hydrateParticipantEconomy({
        id: participantId,
        name: trimmed,
        handle: input.handle?.trim(),
        status: "READY",
        wishlist: [],
      })
    );
    appendAudit(room, "MEMBER_JOINED", `${trimmed} joined the circle.`);
    writeLocalRoom(room);
    return { room: projectBlindRoomView(room), participantId };
  },

  async getBlindRoomView(code: string): Promise<BlindRoomView> {
    const normalized = code.trim().toUpperCase();
    if (API_BASE) {
      try {
        return await remoteFetch<BlindRoomView>(`/rooms/${normalized}/blind`);
      } catch (err) {
        if (
          normalized === "DEMO-26" &&
          err instanceof ApiError &&
          err.status === 404
        ) {
          return seedRemoteDemoRoom(normalized);
        }
        throw err;
      }
    }
    const room = getOrSeedRoom(normalized);
    return projectBlindRoomView(room);
  },

  async getParticipantSelfView(
    code: string,
    participantId: string
  ): Promise<ParticipantSelfView | null> {
    const normalized = code.trim().toUpperCase();
    if (API_BASE) {
      return remoteFetch<ParticipantSelfView>(
        `/rooms/${normalized}/self/${participantId}`
      );
    }
    const room = getOrSeedRoom(normalized);
    return projectParticipantSelfView(room, participantId);
  },

  async updateRoomBudget(
    code: string,
    budget: BudgetConfig,
    title?: string
  ): Promise<BlindRoomView> {
    const normalized = code.trim().toUpperCase();
    if (API_BASE) {
      return remoteFetch<BlindRoomView>(`/rooms/${normalized}/budget`, {
        method: "PUT",
        body: JSON.stringify({ budget, title }),
      });
    }
    const room = getOrSeedRoom(normalized);
    assertLocalOrganizer(room);
    room.budget = budget;
    if (title !== undefined && title.trim()) {
      room.title = title.trim();
    }
    writeLocalRoom(room);
    return projectBlindRoomView(room);
  },

  async addExclusion(
    code: string,
    rule: Omit<ExclusionRule, "id">
  ): Promise<BlindRoomView> {
    const normalized = code.trim().toUpperCase();
    if (API_BASE) {
      return remoteFetch<BlindRoomView>(`/rooms/${normalized}/exclusions`, {
        method: "POST",
        body: JSON.stringify(rule),
      });
    }
    const room = getOrSeedRoom(normalized);
    assertLocalOrganizer(room);
    const exists = room.exclusions.some(
      (e) =>
        (e.fromId === rule.fromId && e.toId === rule.toId) ||
        (rule.direction === "mutual" &&
          e.fromId === rule.toId &&
          e.toId === rule.fromId)
    );
    if (!exists && rule.fromId !== rule.toId) {
      room.exclusions.push({ ...rule, id: uid("ex") });
      room.lastConflict = undefined;
      appendAudit(
        room,
        "EXCLUSION_UPDATED",
        `Exclusion rule added (${rule.label || rule.direction}).`
      );
      writeLocalRoom(room);
    }
    return projectBlindRoomView(room);
  },

  async removeExclusion(code: string, ruleId: string): Promise<BlindRoomView> {
    const normalized = code.trim().toUpperCase();
    if (API_BASE) {
      return remoteFetch<BlindRoomView>(
        `/rooms/${normalized}/exclusions/${ruleId}`,
        { method: "DELETE" }
      );
    }
    const room = getOrSeedRoom(normalized);
    assertLocalOrganizer(room);
    room.exclusions = room.exclusions.filter((e) => e.id !== ruleId);
    room.lastConflict = undefined;
    appendAudit(room, "EXCLUSION_UPDATED", "Exclusion rule removed.");
    writeLocalRoom(room);
    return projectBlindRoomView(room);
  },

  async runDraw(
    code: string
  ): Promise<{ room: BlindRoomView; ok: boolean; conflict?: ConflictReport }> {
    const normalized = code.trim().toUpperCase();
    if (API_BASE) {
      return remoteFetch(`/rooms/${normalized}/draw`, { method: "POST" });
    }
    const room = getOrSeedRoom(normalized);
    assertLocalOrganizer(room);
    const res = generateConstrainedDraw(room.participants, room.exclusions);
    if (!res.ok || !res.assignments) {
      room.lastConflict = res.conflict;
      appendAudit(
        room,
        "DRAW_RUN",
        `Draw blocked: ${res.conflict?.summary ?? "Exclusion conflict"}`
      );
      writeLocalRoom(room);
      return { room: projectBlindRoomView(room), ok: false, conflict: res.conflict };
    }

    room.assignments = res.assignments;
    room.isHamiltonianCycle = Boolean(res.isHamiltonianCycle);
    room.drawnAt = nowIso();
    room.maskedAliasById = generateMaskedAliases(room.participants);
    room.repairedEdgeKeys = {};
    room.lastRepairStats = undefined;
    room.lastConflict = undefined;
    room.unwrappedByGiver = {};
    room.guessByReceiver = {};
    for (const p of room.participants) {
      p.hearts = 3;
    }

    const count = Object.keys(res.assignments).length;
    appendAudit(
      room,
      "DRAW_RUN",
      `Blind draw locked for ${count} participants (${
        res.isHamiltonianCycle ? "single Hamiltonian cycle" : "multi-cycle derangement"
      }).`
    );
    writeLocalRoom(room);
    return { room: projectBlindRoomView(room), ok: true };
  },

  async repairRoomDropout(
    code: string,
    droppedId: string
  ): Promise<{ room: BlindRoomView; ok: boolean; summary: string }> {
    const normalized = code.trim().toUpperCase();
    if (API_BASE) {
      return remoteFetch(`/rooms/${normalized}/dropout`, {
        method: "POST",
        body: JSON.stringify({ droppedId }),
      });
    }
    const room = getOrSeedRoom(normalized);
    assertLocalOrganizer(room);
    const dropped = room.participants.find((p) => p.id === droppedId);
    if (!dropped) {
      return {
        room: projectBlindRoomView(room),
        ok: false,
        summary: "Participant not found.",
      };
    }

    const repair = repairDropout(
      room.assignments,
      droppedId,
      room.participants,
      room.exclusions
    );

    if (!repair.ok || !repair.nextAssignments) {
      room.lastConflict = repair.conflict;
      appendAudit(room, "DROPOUT_REPAIRED", repair.auditSummary);
      writeLocalRoom(room);
      return {
        room: projectBlindRoomView(room),
        ok: false,
        summary: repair.auditSummary,
      };
    }

    dropped.status = "DROPPED";
    room.assignments = repair.nextAssignments;
    room.isHamiltonianCycle = isSingleHamiltonianCycle(repair.nextAssignments);
    delete room.maskedAliasById[droppedId];

    const repairedMap: Record<string, "spliced" | "rerouted"> = {};
    for (const edge of repair.repairedEdges) {
      repairedMap[`${edge.giverId}->${edge.newReceiverId}`] = edge.kind;
    }
    room.repairedEdgeKeys = repairedMap;
    room.lastRepairStats = {
      changedCount: repair.changedCount,
      unaffectedCount: repair.unaffectedCount,
      method: repair.method ?? "splice",
      summary: repair.auditSummary,
    };
    room.lastConflict = undefined;
    appendAudit(room, "DROPOUT_REPAIRED", repair.auditSummary);
    writeLocalRoom(room);
    return {
      room: projectBlindRoomView(room),
      ok: true,
      summary: repair.auditSummary,
    };
  },

  async saveWishlist(
    code: string,
    participantId: string,
    wishlist: WishlistItem[]
  ): Promise<ParticipantSelfView | null> {
    const normalized = code.trim().toUpperCase();
    if (API_BASE) {
      return remoteFetch(`/rooms/${normalized}/wishlist`, {
        method: "PUT",
        body: JSON.stringify({ participantId, wishlist }),
      });
    }
    const room = getOrSeedRoom(normalized);
    const p = room.participants.find((x) => x.id === participantId);
    if (!p) return null;
    p.wishlist = wishlist;
    const reward = grantOneTimeReward(
      p,
      "wishlist_saved",
      qualifiesForWishlistReward(wishlist)
    );
    writeLocalRoom(room);
    const self = projectParticipantSelfView(room, participantId);
    if (!self) return null;
    return {
      ...self,
      candyCoins: self.wallet.candyCoins,
      rewardGranted: reward.rewardGranted,
      rewardAmount: reward.rewardAmount,
      rewardFlags: self.wallet.rewardFlags,
    };
  },

  async saveVibe(
    code: string,
    participantId: string,
    vibeTags: VibeTags
  ): Promise<ParticipantSelfView | null> {
    const normalized = code.trim().toUpperCase();
    if (API_BASE) {
      return remoteFetch(`/rooms/${normalized}/vibe`, {
        method: "PUT",
        body: JSON.stringify({ participantId, vibeTags }),
      });
    }
    const room = getOrSeedRoom(normalized);
    const p = room.participants.find((x) => x.id === participantId);
    if (!p) return null;
    p.vibeTags = vibeTags;
    const reward = grantOneTimeReward(
      p,
      "vibe_saved",
      qualifiesForVibeReward(vibeTags)
    );
    writeLocalRoom(room);
    const self = projectParticipantSelfView(room, participantId);
    if (!self) return null;
    return {
      ...self,
      candyCoins: self.wallet.candyCoins,
      rewardGranted: reward.rewardGranted,
      rewardAmount: reward.rewardAmount,
      rewardFlags: self.wallet.rewardFlags,
    };
  },

  async saveClues(
    code: string,
    giverId: string,
    clues: string[]
  ): Promise<ParticipantSelfView | null> {
    const normalized = code.trim().toUpperCase();
    if (API_BASE) {
      return remoteFetch(`/rooms/${normalized}/clues`, {
        method: "PUT",
        body: JSON.stringify({ giverId, clues }),
      });
    }
    const room = getOrSeedRoom(normalized);
    const p = room.participants.find((x) => x.id === giverId);
    if (!p) return null;
    const nextClues = clues.slice(0, 3);
    room.cluesByGiver[giverId] = nextClues;
    const reward = grantOneTimeReward(
      p,
      "clues_saved",
      qualifiesForCluesReward(nextClues)
    );
    writeLocalRoom(room);
    const self = projectParticipantSelfView(room, giverId);
    if (!self) return null;
    return {
      ...self,
      candyCoins: self.wallet.candyCoins,
      rewardGranted: reward.rewardGranted,
      rewardAmount: reward.rewardAmount,
      rewardFlags: self.wallet.rewardFlags,
    };
  },

  async revealSelf(
    code: string,
    giverId: string
  ): Promise<ParticipantSelfView | null> {
    const normalized = code.trim().toUpperCase();
    if (API_BASE) {
      return remoteFetch(`/rooms/${normalized}/reveal`, {
        method: "POST",
        body: JSON.stringify({ giverId }),
      });
    }
    const room = getOrSeedRoom(normalized);
    room.unwrappedByGiver[giverId] = true;
    writeLocalRoom(room);
    return projectParticipantSelfView(room, giverId);
  },

  async dismissLifelineNotice(
    code: string,
    participantId: string
  ): Promise<ParticipantSelfView | null> {
    const normalized = code.trim().toUpperCase();
    if (API_BASE) {
      return remoteFetch(`/rooms/${normalized}/reveal`, {
        method: "POST",
        body: JSON.stringify({ giverId: participantId, action: "dismiss-lifeline" }),
      });
    }
    const room = getOrSeedRoom(normalized);
    const p = room.participants.find((x) => x.id === participantId);
    if (p) {
      p.unseenLifelines = 0;
      p.pendingLifelineNotice = false;
      writeLocalRoom(room);
    }
    return projectParticipantSelfView(room, participantId);
  },

  async sendWhisper(
    code: string,
    participantId: string,
    channel: "toReceiver" | "toSanta",
    text: string
  ): Promise<ParticipantSelfView | null> {
    const normalized = code.trim().toUpperCase();
    if (API_BASE) {
      return remoteFetch(`/rooms/${normalized}/whisper`, {
        method: "POST",
        body: JSON.stringify({ participantId, channel, text }),
      });
    }
    const room = getOrSeedRoom(normalized);
    const p = room.participants.find((x) => x.id === participantId);
    if (!p) return null;
    const trimmed = text.trim();
    if (!trimmed) return projectParticipantSelfView(room, participantId);

    let pairKey = "";
    let senderRole: WhisperMessage["senderRole"] = "santa";
    if (channel === "toReceiver") {
      const recId = room.assignments[participantId];
      if (recId) pairKey = `${participantId}->${recId}`;
      senderRole = "santa";
    } else {
      const santaId = Object.keys(room.assignments).find(
        (g) => room.assignments[g] === participantId
      );
      if (santaId) pairKey = `${santaId}->${participantId}`;
      senderRole = "receiver";
    }

    let reward: { rewardGranted?: ParticipantSelfView["rewardGranted"]; rewardAmount: number } = {
      rewardAmount: 0,
    };
    if (pairKey) {
      const list = room.whispersByPair[pairKey] ?? [];
      list.push({
        id: uid("msg"),
        senderRole,
        text: trimmed,
        createdAt: nowIso(),
      });
      room.whispersByPair[pairKey] = list;
      reward = grantOneTimeReward(p, "whisper_sent", true);
      writeLocalRoom(room);
    }
    const self = projectParticipantSelfView(room, participantId);
    if (!self) return null;
    return {
      ...self,
      candyCoins: self.wallet.candyCoins,
      rewardGranted: reward.rewardGranted,
      rewardAmount: reward.rewardAmount,
      rewardFlags: self.wallet.rewardFlags,
    };
  },

  async giftHeart(
    code: string,
    senderId: string,
    receiverId: string
  ): Promise<{
    ok: boolean;
    self: ParticipantSelfView | null;
    room: BlindRoomView;
  }> {
    const normalized = code.trim().toUpperCase();
    if (API_BASE) {
      return remoteFetch(`/rooms/${normalized}/gift-heart`, {
        method: "POST",
        body: JSON.stringify({ senderId, receiverId }),
      });
    }
    const room = getOrSeedRoom(normalized);
    const res = validateAndApplyHeartGift(room, senderId, receiverId);
    if (!res.ok) {
      throw new ApiError(res.status, res.error);
    }
    appendAudit(
      room,
      "HEART_GIFTED",
      "A mystery lifeline restored +1 heart in the circle."
    );
    writeLocalRoom(room);
    return {
      ok: true,
      self: projectParticipantSelfView(room, senderId),
      room: projectBlindRoomView(room),
    };
  },

  async updateGiftStatus(
    code: string,
    giverId: string,
    status: GiftStatus
  ): Promise<ParticipantSelfView | null> {
    const normalized = code.trim().toUpperCase();
    if (API_BASE) {
      return remoteFetch(`/rooms/${normalized}/gift-status`, {
        method: "PUT",
        body: JSON.stringify({ giverId, status }),
      });
    }
    const room = getOrSeedRoom(normalized);
    room.giftStatusByGiver[giverId] = status;
    appendAudit(room, "GIFT_UPDATED", `A gift status moved to ${status.replace("_", " ")}.`);
    writeLocalRoom(room);
    return projectParticipantSelfView(room, giverId);
  },

  async guessSanta(
    code: string,
    receiverId: string,
    action: "unlock" | "guess",
    guessedGiverId?: string
  ): Promise<{
    self: ParticipantSelfView | null;
    correct?: boolean;
    room: BlindRoomView;
  }> {
    const normalized = code.trim().toUpperCase();
    if (API_BASE) {
      return remoteFetch(`/rooms/${normalized}/guess-santa`, {
        method: "POST",
        body: JSON.stringify({ receiverId, action, guessedGiverId }),
      });
    }
    const room = getOrSeedRoom(normalized);
    const santaId = Object.keys(room.assignments).find(
      (g) => room.assignments[g] === receiverId
    );
    const state: GuessState = room.guessByReceiver[receiverId] ?? {
      unlockedCount: 0,
      heartsLeft: 3,
      guesses: [],
      solved: false,
      failed: false,
      score: 0,
    };

    const incomingCluesRaw = santaId ? room.cluesByGiver[santaId] ?? [] : [];
    const totalClues = incomingCluesRaw.filter(
      (c) => String(c ?? "").trim().length > 0
    ).length;

    let correct: boolean | undefined;

    if (
      action === "unlock" &&
      !state.solved &&
      !state.failed &&
      state.heartsLeft > 0 &&
      totalClues > 0
    ) {
      state.unlockedCount = Math.min(totalClues, state.unlockedCount + 1);
    } else if (
      action === "guess" &&
      guessedGiverId &&
      !state.solved &&
      !state.failed &&
      state.heartsLeft > 0 &&
      santaId
    ) {
      if (!state.guesses.includes(guessedGiverId)) {
        state.guesses.push(guessedGiverId);
      }
      if (guessedGiverId === santaId) {
        correct = true;
        state.solved = true;
        // Higher score for fewer clues used and more hearts left
        state.score = Math.max(
          100,
          400 - state.unlockedCount * 60 + state.heartsLeft * 50
        );
        const pName =
          room.participants.find((p) => p.id === receiverId)?.name ?? "Someone";
        appendAudit(
          room,
          "SANTA_GUESSED",
          `${pName} guessed their Santa correctly (+${state.score} pts).`
        );
      } else {
        correct = false;
        state.heartsLeft = Math.max(0, state.heartsLeft - 1);
        if (state.heartsLeft === 0) {
          state.failed = true;
        }
      }
    }

    room.guessByReceiver[receiverId] = state;
    const recParticipant = room.participants.find((p) => p.id === receiverId);
    if (recParticipant) {
      recParticipant.hearts = state.heartsLeft;
    }
    writeLocalRoom(room);
    return {
      self: projectParticipantSelfView(room, receiverId),
      correct,
      room: projectBlindRoomView(room),
    };
  },
};
