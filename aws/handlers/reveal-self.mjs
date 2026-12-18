import {
  getRoomItem,
  json,
  parseBody,
  projectParticipantSelfView,
  putRoomItem,
  requireCode,
  withErrorHandling,
} from "./lib/dynamo.mjs";

export const handler = withErrorHandling("RevealSelf", async (event) => {
  const code = requireCode(event);
  const room = await getRoomItem(code);
  if (!room) return json(404, { error: "Room not found" });

  if (event.requestContext?.http?.method === "GET") {
    const participantId = event.pathParameters?.participantId;
    const self = projectParticipantSelfView(room, participantId);
    return self ? json(200, self) : json(404, { error: "Participant not found" });
  }

  const body = parseBody(event);
  if (!body.giverId) return json(400, { error: "giverId is required" });
  room.unwrappedByGiver = room.unwrappedByGiver || {};
  room.unwrappedByGiver[body.giverId] = true;
  await putRoomItem(room);
  const self = projectParticipantSelfView(room, body.giverId);
  return self ? json(200, self) : json(404, { error: "Participant not found" });
});
