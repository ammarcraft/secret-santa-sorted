import {
  getRoomItem,
  json,
  parseBody,
  projectParticipantSelfView,
  putRoomItem,
  requireCode,
  withErrorHandling,
} from "./lib/dynamo.mjs";

export const handler = withErrorHandling("SaveVibe", async (event) => {
  const code = requireCode(event);
  const body = parseBody(event);
  const room = await getRoomItem(code);
  if (!room) return json(404, { error: "Room not found" });

  const participant = (room.participants || []).find(
    (p) => p.id === body.participantId
  );
  if (!participant) return json(404, { error: "Participant not found" });

  if (body.vibeTags && typeof body.vibeTags === "object") {
    participant.vibeTags = body.vibeTags;
  }
  await putRoomItem(room);
  return json(200, projectParticipantSelfView(room, body.participantId));
});
