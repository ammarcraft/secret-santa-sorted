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
  const targetId = body.giverId || body.participantId;
  if (!targetId) return json(400, { error: "giverId is required" });

  if (body.action === "dismiss-lifeline") {
    const p = (room.participants || []).find((x) => x.id === targetId);
    if (!p) return json(404, { error: "Participant not found" });
    p.unseenLifelines = 0;
    p.pendingLifelineNotice = false;
    await putRoomItem(room);
    return json(200, projectParticipantSelfView(room, targetId));
  }

  room.unwrappedByGiver = room.unwrappedByGiver || {};
  room.unwrappedByGiver[targetId] = true;
  await putRoomItem(room);
  const self = projectParticipantSelfView(room, targetId);
  return self ? json(200, self) : json(404, { error: "Participant not found" });
});
