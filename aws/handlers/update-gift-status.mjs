import {
  getRoomItem,
  json,
  parseBody,
  projectParticipantSelfView,
  putRoomItem,
  requireCode,
  uid,
  withErrorHandling,
} from "./lib/dynamo.mjs";

export const handler = withErrorHandling("UpdateGiftStatus", async (event) => {
  const code = requireCode(event);
  const body = parseBody(event);
  const room = await getRoomItem(code);
  if (!room) return json(404, { error: "Room not found" });
  if (!body.giverId || !body.status) {
    return json(400, { error: "giverId and status are required" });
  }

  room.giftStatusByGiver = room.giftStatusByGiver || {};
  room.giftStatusByGiver[body.giverId] = body.status;
  room.auditTimeline = room.auditTimeline || [];
  room.auditTimeline.unshift({
    id: uid("evt"),
    timestamp: new Date().toISOString(),
    type: "GIFT_UPDATED",
    message: `A gift status moved to ${String(body.status || "").replace("_", " ")}.`,
  });
  await putRoomItem(room);
  const self = projectParticipantSelfView(room, body.giverId);
  return self ? json(200, self) : json(404, { error: "Participant not found" });
});
