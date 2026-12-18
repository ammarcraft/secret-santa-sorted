import { getRoomItem, json, projectParticipantSelfView, putRoomItem } from "./lib/dynamo.mjs";

export const handler = async (event) => {
  const code = event.pathParameters?.code;
  const body = JSON.parse(event.body || "{}");
  const room = await getRoomItem(code);
  if (!room) return json(404, { error: "Room not found" });

  room.cluesByGiver = room.cluesByGiver || {};
  room.cluesByGiver[body.giverId] = (body.clues || []).slice(0, 3);
  await putRoomItem(room);
  return json(200, projectParticipantSelfView(room, body.giverId));
};
