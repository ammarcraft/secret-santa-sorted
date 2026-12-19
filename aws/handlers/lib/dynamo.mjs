import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
} from "@aws-sdk/lib-dynamodb";
import {
  buildSupportCircle,
  hydrateParticipantEconomy,
  hydrateRoomEconomy,
  nonNegInt,
} from "./economy.mjs";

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
  const room = res.Item?.data ?? null;
  if (!room) return null;
  room.version = nonNegInt(res.Item?.version ?? room.version, 0);
  return hydrateRoomEconomy(room);
}

export async function putRoomItem(room) {
  const normalized = room.code.trim().toUpperCase();
  const ttl = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 60; // 60 days
  const nextVersion = nonNegInt(room.version, 0) + 1;
  room.version = nextVersion;
  const sanitized = sanitizeForDynamo(room);
  await ddb.send(
    new PutCommand({
      TableName: TABLE_NAME,
      Item: {
        PK: `ROOM#${normalized}`,
        SK: "METADATA",
        data: sanitized,
        version: nextVersion,
        ttl,
      },
    })
  );
}

export async function putRoomItemWithVersion(room, expectedVersion) {
  const normalized = room.code.trim().toUpperCase();
  const ttl = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 60;
  const nextVersion = expectedVersion + 1;
  room.version = nextVersion;
  const sanitized = sanitizeForDynamo(room);

  const condition =
    expectedVersion === 0
      ? "attribute_not_exists(version) OR version = :expected"
      : "version = :expected";

  await ddb.send(
    new PutCommand({
      TableName: TABLE_NAME,
      Item: {
        PK: `ROOM#${normalized}`,
        SK: "METADATA",
        data: sanitized,
        version: nextVersion,
        ttl,
      },
      ConditionExpression: condition,
      ExpressionAttributeValues: {
        ":expected": expectedVersion,
      },
    })
  );
}

export async function putUserRoomIndex(userSub, entry) {
  const code = String(entry.code || "").trim().toUpperCase();
  const ttl = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 60;
  await ddb.send(
    new PutCommand({
      TableName: TABLE_NAME,
      Item: sanitizeForDynamo({
        PK: `USER#${userSub}`,
        SK: `ROOM#${code}`,
        code,
        title: entry.title,
        maxPlayers: entry.maxPlayers,
        createdAt: entry.createdAt || new Date().toISOString(),
        ttl,
      }),
    })
  );
}

export async function queryUserRooms(userSub) {
  const res = await ddb.send(
    new QueryCommand({
      TableName: TABLE_NAME,
      KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)",
      ExpressionAttributeValues: {
        ":pk": `USER#${userSub}`,
        ":prefix": "ROOM#",
      },
    })
  );
  return (res.Items || [])
    .map((item) => ({
      code: item.code,
      title: item.title,
      maxPlayers: item.maxPlayers,
      createdAt: item.createdAt,
    }))
    .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
}

function sanitizePublicParticipant(p) {
  const out = {
    id: p.id,
    name: p.name,
    status: p.status,
    wishlist: p.wishlist || [],
  };
  if (p.handle !== undefined) out.handle = p.handle;
  if (p.isHost !== undefined) out.isHost = p.isHost;
  if (p.vibeTags !== undefined) out.vibeTags = p.vibeTags;
  return out;
}

/**
 * Strict Blind Organizer projection: never returns raw giver->receiver assignments,
 * never returns ownerSub/ownerEmail or other participants' candyCoins, rewardFlags, or giftedToIds.
 * @param {any} room
 * @param {string | null} [viewerSub]
 */
export function projectBlindRoomView(room, viewerSub = null) {
  hydrateRoomEconomy(room);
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
    organizerProtected: Boolean(room.organizerProtected),
    isOwner: Boolean(
      room.organizerProtected && viewerSub && room.ownerSub === viewerSub
    ),
    budget: room.budget,
    status,
    participants: (room.participants || []).map(sanitizePublicParticipant),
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
          heartsLeft: p.hearts ?? 3,
          solved: false,
          score: 0,
        };
        return {
          participantId: p.id,
          name: p.name,
          solved: Boolean(gs.solved),
          cluesUsed: gs.unlockedCount || 0,
          heartsRemaining: gs.heartsLeft ?? p.hearts ?? 3,
          score: gs.score || 0,
        };
      })
      .sort((a, b) => b.score - a.score),
    supportCircle: buildSupportCircle(room),
    lastConflict: room.lastConflict,
  };
}

export function projectParticipantSelfView(room, participantId) {
  hydrateRoomEconomy(room);
  const rawParticipant = (room.participants || []).find((p) => p.id === participantId);
  if (!rawParticipant) return null;
  const gs = room.guessByReceiver?.[participantId];
  const hydrated = hydrateParticipantEconomy(rawParticipant, gs?.heartsLeft);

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
  const rawGuessState = gs || {
    unlockedCount: 0,
    heartsLeft: hydrated.hearts,
    guesses: [],
    solved: false,
    failed: false,
    score: 0,
  };
  const guessState = {
    ...rawGuessState,
    heartsLeft: hydrated.hearts,
    failed: hydrated.hearts <= 0 && !rawGuessState.solved,
    unlockedCount: Math.min(rawGuessState.unlockedCount || 0, nonEmptyClues.length),
  };

  return {
    participant: sanitizePublicParticipant(hydrated),
    hasDraw: Object.keys(room.assignments || {}).length > 0,
    unwrapped: Boolean(room.unwrappedByGiver?.[participantId]),
    receiver:
      receiver && hydrated.status !== "DROPPED"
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
    wallet: {
      candyCoins: hydrated.candyCoins,
      rewardFlags: hydrated.rewardFlags,
      heartGiftsSent: hydrated.heartGiftsSent,
      heartGiftsReceived: hydrated.heartGiftsReceived,
      giftedToIds: hydrated.giftedToIds,
      unseenLifelines: hydrated.unseenLifelines,
      pendingLifelineNotice: hydrated.pendingLifelineNotice,
    },
    supportCircle: buildSupportCircle(room),
  };
}
