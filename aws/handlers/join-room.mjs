import { getRoomItem, json, projectBlindRoomView, putRoomItem, uid } from "./lib/dynamo.mjs";

export const handler = async (event) => {
  const code = event.pathParameters?.code;
  const body = JSON.parse(event.body || "{}");
  const room = await getRoomItem(code);
  if (!room) return json(404, { error: "Room not found" });

  const name = (body.name || "").trim();
  if (!name) return json(400, { error: "Name is required" });

  const existing = room.participants.find(
    (p) => p.name.toLowerCase() === name.toLowerCase()
  );
  if (existing) {
    return json(200, { room: projectBlindRoomView(room), participantId: existing.id });
  }

  const participantId = uid("p");
  room.participants.push({
    id: participantId,
    name,
    handle: body.handle?.trim(),
    status: "READY",
    wishlist: [],
  });
  room.seatCapacity = Math.max(room.seatCapacity || 6, room.participants.length);
  room.auditTimeline.unshift({
    id: uid("evt"),
    timestamp: new Date().toISOString(),
    type: "MEMBER_JOINED",
    message: `${name} joined the circle.`,
  });
  await putRoomItem(room);
  return json(200, { room: projectBlindRoomView(room), participantId });
};
