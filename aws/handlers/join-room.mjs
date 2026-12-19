import { getOptionalCognitoUser } from "./auth.mjs";
import {
  clampMaxPlayers,
  getRoomItem,
  json,
  parseBody,
  projectBlindRoomView,
  putRoomItem,
  requireCode,
  uid,
  withErrorHandling,
} from "./lib/dynamo.mjs";
import { hydrateParticipantEconomy } from "./lib/economy.mjs";

export const handler = withErrorHandling("JoinRoom", async (event) => {
  const code = requireCode(event);
  const body = parseBody(event);
  const room = await getRoomItem(code);
  if (!room) return json(404, { error: "Room not found" });

  const name = String(body.name || "").trim();
  if (!name) return json(400, { error: "Name is required" });

  room.participants = room.participants || [];
  room.auditTimeline = room.auditTimeline || [];

  const user = await getOptionalCognitoUser(event).catch(() => null);
  const existing = room.participants.find(
    (p) => p.name.toLowerCase() === name.toLowerCase()
  );
  if (existing) {
    if (typeof body.handle === "string" && body.handle.trim()) {
      existing.handle = body.handle.trim();
      await putRoomItem(room);
    }
    return json(200, {
      room: projectBlindRoomView(room, user?.sub ?? null),
      participantId: existing.id,
    });
  }

  const activeCount = room.participants.filter((p) => p.status !== "DROPPED").length;
  const maxPlayers = clampMaxPlayers(
    room.maxPlayers ?? room.seatCapacity,
    Math.max(6, activeCount)
  );
  room.maxPlayers = maxPlayers;
  room.seatCapacity = maxPlayers;

  if (activeCount >= maxPlayers) {
    return json(409, {
      error: `Room is full (${activeCount} of ${maxPlayers} seats filled).`,
    });
  }

  const participantId = uid("p");
  const nextParticipant = hydrateParticipantEconomy({
    id: participantId,
    name,
    status: "READY",
    wishlist: [],
  });
  if (typeof body.handle === "string" && body.handle.trim()) {
    nextParticipant.handle = body.handle.trim();
  }

  room.participants.push(nextParticipant);
  room.auditTimeline.unshift({
    id: uid("evt"),
    timestamp: new Date().toISOString(),
    type: "MEMBER_JOINED",
    message: `${name} joined the circle.`,
  });
  await putRoomItem(room);
  return json(200, {
    room: projectBlindRoomView(room, user?.sub ?? null),
    participantId,
  });
});
