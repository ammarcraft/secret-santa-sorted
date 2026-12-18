import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
} from "@aws-sdk/lib-dynamodb";

const client = new DynamoDBClient({});
export const ddb = DynamoDBDocumentClient.from(client, {
  marshallOptions: {
    removeUndefinedValues: true,
    convertEmptyValues: false,
  },
  unmarshallOptions: {
    wrapNumbers: false,
  },
});

export const TABLE_NAME = process.env.TABLE_NAME;

export function corsHeaders() {
  return {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": process.env.ALLOWED_ORIGIN || "*",
    "Access-Control-Allow-Headers": "Content-Type,Authorization",
    "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
  };
}

export function json(statusCode, body) {
  return {
    statusCode,
    headers: corsHeaders(),
    body: JSON.stringify(body),
  };
}

export class HttpError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

export function parseBody(event) {
  if (!event || event.body == null || event.body === "") {
    return {};
  }
  const raw = event.isBase64Encoded
    ? Buffer.from(event.body, "base64").toString("utf8")
    : event.body;

  if (typeof raw === "object") return raw;
  try {
    return JSON.parse(raw);
  } catch {
    throw new HttpError(400, "Invalid JSON request body");
  }
}

export function requireCode(event) {
  const code = String(event?.pathParameters?.code || "").trim().toUpperCase();
  if (!code) {
    throw new HttpError(400, "Room code path parameter is required");
  }
  return code;
}

/**
 * Recursively strips undefined object properties and undefined array entries
 * before writing to DynamoDB so marshalling never fails on nested items.
 */
export function sanitizeForDynamo(value) {
  if (value === undefined) return undefined;
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) {
    return value
      .map((item) => sanitizeForDynamo(item))
      .filter((item) => item !== undefined);
  }
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    if (v === undefined) continue;
    const cleaned = sanitizeForDynamo(v);
    if (cleaned !== undefined) {
      out[k] = cleaned;
    }
  }
  return out;
}

export function withErrorHandling(name, fn) {
  return async (event) => {
    try {
      if (!TABLE_NAME) {
        throw new Error("TABLE_NAME environment variable is not configured");
      }
      return await fn(event);
    } catch (err) {
      const status = err instanceof HttpError ? err.statusCode : 500;
      console.error(`[${name}] Handler error:`, {
        message: err?.message,
        name: err?.name,
        stack: err?.stack,
        path: event?.rawPath || event?.pathParameters,
      });
      return json(status, {
        error: err?.message || "Internal server error",
      });
    }
  };
}

export function clampMaxPlayers(value, fallback = 6) {
  const num = Number(value);
  if (!Number.isFinite(num)) {
    return Math.min(24, Math.max(3, fallback));
  }
  return Math.min(24, Math.max(3, Math.round(num)));
}

export function uid(prefix) {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

export async function getRoomItem(code) {
  const normalized = String(code || "").trim().toUpperCase();
  const res = await ddb.send(
    new GetCommand({
      TableName: TABLE_NAME,
      Key: { PK: `ROOM#${normalized}`, SK: "METADATA" },
    })
  );
  return res.Item?.data ?? null;
}

export async function putRoomItem(room) {
  const normalized = room.code.trim().toUpperCase();
  const ttl = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 60; // 60 days
  const sanitized = sanitizeForDynamo(room);
  await ddb.send(
    new PutCommand({
      TableName: TABLE_NAME,
      Item: {
        PK: `ROOM#${normalized}`,
        SK: "METADATA",
        data: sanitized,
        ttl,
      },
    })
  );
}

/**
 * Strict Blind Organizer projection: never returns raw giver->receiver assignments.
 */
export function projectBlindRoomView(room) {
  const hasDraw = Object.keys(room.assignments || {}).length > 0;
  const maskedNodes = (room.participants || [])
    .filter((p) => p.status !== "DROPPED")
    .map((p) => ({
      maskedId: room.maskedAliasById?.[p.id] || "P?",
      active: true,
    }))
    .sort((a, b) => parseInt(a.maskedId.slice(1), 10) - parseInt(b.maskedId.slice(1), 10));

  const maskedEdges = hasDraw
    ? Object.entries(room.assignments)
        .map(([giverId, receiverId]) => {
          const fromMasked = room.maskedAliasById?.[giverId];
          const toMasked = room.maskedAliasById?.[receiverId];
          if (!fromMasked || !toMasked) return null;
          const kind = room.repairedEdgeKeys?.[`${giverId}->${receiverId}`];
          const edge = { fromMasked, toMasked, repaired: Boolean(kind) };
          if (kind) edge.kind = kind;
          return edge;
        })
        .filter(Boolean)
    : [];

  const status = room.lastConflict
    ? "CONFLICT"
    : hasDraw
    ? "DRAW_ACTIVE"
    : "WAITING";

  const activeCount = (room.participants || []).filter(
    (p) => p.status !== "DROPPED"
  ).length;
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
    budget: room.budget,
    status,
    participants: room.participants || [],
    exclusions: room.exclusions || [],
    drawMeta: {
      hasDraw,
      isHamiltonianCycle: Boolean(room.isHamiltonianCycle),
      drawnAt: room.drawnAt,
      maskedNodes,
      maskedEdges,
      lastRepairStats: room.lastRepairStats,
    },
    auditTimeline: room.auditTimeline || [],
    leaderboard: (room.participants || [])
      .filter((p) => p.status !== "DROPPED")
      .map((p) => {
        const gs = room.guessByReceiver?.[p.id] || {
          unlockedCount: 0,
          heartsLeft: 3,
          solved: false,
          score: 0,
        };
        return {
          participantId: p.id,
          name: p.name,
          solved: Boolean(gs.solved),
          cluesUsed: gs.unlockedCount || 0,
          heartsRemaining: gs.heartsLeft ?? 3,
          score: gs.score || 0,
        };
      })
      .sort((a, b) => b.score - a.score),
    lastConflict: room.lastConflict,
  };
}

export function projectParticipantSelfView(room, participantId) {
  const participant = (room.participants || []).find((p) => p.id === participantId);
  if (!participant) return null;
  const receiverId = room.assignments?.[participantId];
  const receiver = receiverId
    ? room.participants.find((p) => p.id === receiverId)
    : undefined;
  const santaId = Object.keys(room.assignments || {}).find(
    (g) => room.assignments[g] === participantId
  );
  const incomingCluesRaw = santaId ? room.cluesByGiver?.[santaId] || [] : [];
  const nonEmptyClues = incomingCluesRaw
    .map((c) => String(c ?? "").trim())
    .filter((c) => c.length > 0);
  const rawGuessState = room.guessByReceiver?.[participantId] || {
    unlockedCount: 0,
    heartsLeft: 3,
    guesses: [],
    solved: false,
    failed: false,
    score: 0,
  };
  const guessState = {
    ...rawGuessState,
    unlockedCount: Math.min(rawGuessState.unlockedCount || 0, nonEmptyClues.length),
  };

  return {
    participant,
    hasDraw: Object.keys(room.assignments || {}).length > 0,
    unwrapped: Boolean(room.unwrappedByGiver?.[participantId]),
    receiver:
      receiver && participant.status !== "DROPPED"
        ? {
            id: receiver.id,
            name: receiver.name,
            vibeTags: receiver.vibeTags,
            wishlist: receiver.wishlist || [],
          }
        : undefined,
    giftStatus: room.giftStatusByGiver?.[participantId] || "CLAIMED",
    cluesWrittenForReceiver: room.cluesByGiver?.[participantId] || ["", "", ""],
    whisperToReceiver: receiverId
      ? room.whispersByPair?.[`${participantId}->${receiverId}`] || []
      : [],
    incomingSantaClues: {
      unlockedClues: nonEmptyClues.slice(0, guessState.unlockedCount),
      totalClues: nonEmptyClues.length,
      guessState,
      candidates: (room.participants || [])
        .filter((p) => p.id !== participantId && p.status !== "DROPPED")
        .map((p) => ({ id: p.id, name: p.name })),
    },
    whisperFromSanta: santaId
      ? room.whispersByPair?.[`${santaId}->${participantId}`] || []
      : [],
  };
}
