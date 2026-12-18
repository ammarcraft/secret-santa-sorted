import { getRoomItem, json, projectParticipantSelfView, putRoomItem, uid } from "./lib/dynamo.mjs";

export const handler = async (event) => {
  const code = event.pathParameters?.code;
  const body = JSON.parse(event.body || "{}");
  const room = await getRoomItem(code);
  if (!room) return json(404, { error: "Room not found" });

  room.giftStatusByGiver = room.giftStatusByGiver || {};
  room.giftStatusByGiver[body.giverId] = body.status;
  room.auditTimeline.unshift({
    id: uid("evt"),
    timestamp: new Date().toISOString(),
    type: "GIFT_UPDATED",
    message: `A gift status moved to ${String(body.status || "").replace("_", " ")}.`,
  });
  await putRoomItem(room);
  return json(200, projectParticipantSelfView(room, body.giverId));
};
