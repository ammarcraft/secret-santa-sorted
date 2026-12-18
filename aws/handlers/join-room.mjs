import {
  getRoomItem,
  json,
  parseBody,
  projectBlindRoomView,
  putRoomItem,
  requireCode,
  uid,
  withErrorHandling,
} from "./lib/dynamo.mjs";

export const handler = withErrorHandling("JoinRoom", async (event) => {
  const code = requireCode(event);
  const body = parseBody(event);
  const room = await getRoomItem(code);
  if (!room) return json(404, { error: "Room not found" });

  const name = String(body.name || "").trim();
  if (!name) return json(400, { error: "Name is required" });

  room.participants = room.participants || [];
  room.auditTimeline = room.auditTimeline || [];

  const existing = room.participants.find(
    (p) => p.name.toLowerCase() === name.toLowerCase()
  );
  if (existing) {
    if (typeof body.handle === "string" && body.handle.trim()) {
      existing.handle = body.handle.trim();
      await putRoomItem(room);
    }
    return json(200, { room: projectBlindRoomView(room), participantId: existing.id });
  }

  const participantId = uid("p");
  const nextParticipant = {
    id: participantId,
    name,
    status: "READY",
    wishlist: [],
  };
  if (typeof body.handle === "string" && body.handle.trim()) {
    nextParticipant.handle = body.handle.trim();
  }

  room.participants.push(nextParticipant);
  room.seatCapacity = Math.max(room.seatCapacity || 6, room.participants.length);
  room.auditTimeline.unshift({
    id: uid("evt"),
    timestamp: new Date().toISOString(),
    type: "MEMBER_JOINED",
    message: `${name} joined the circle.`,
  });
  await putRoomItem(room);
  return json(200, { room: projectBlindRoomView(room), participantId });
});
