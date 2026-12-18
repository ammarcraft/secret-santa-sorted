import { getRoomItem, json, projectParticipantSelfView, putRoomItem } from "./lib/dynamo.mjs";

export const handler = async (event) => {
  const code = event.pathParameters?.code;
  const room = await getRoomItem(code);
  if (!room) return json(404, { error: "Room not found" });

  if (event.requestContext?.http?.method === "GET") {
    const participantId = event.pathParameters?.participantId;
    const self = projectParticipantSelfView(room, participantId);
    return self ? json(200, self) : json(404, { error: "Participant not found" });
  }

  const body = JSON.parse(event.body || "{}");
  room.unwrappedByGiver = room.unwrappedByGiver || {};
  room.unwrappedByGiver[body.giverId] = true;
  await putRoomItem(room);
  return json(200, projectParticipantSelfView(room, body.giverId));
};
