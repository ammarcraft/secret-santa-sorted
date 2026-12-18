import {
  getRoomItem,
  json,
  parseBody,
  projectParticipantSelfView,
  putRoomItem,
  requireCode,
  withErrorHandling,
} from "./lib/dynamo.mjs";

export const handler = withErrorHandling("SaveWishlist", async (event) => {
  const code = requireCode(event);
  const body = parseBody(event);
  const room = await getRoomItem(code);
  if (!room) return json(404, { error: "Room not found" });

  const participant = (room.participants || []).find(
    (p) => p.id === body.participantId
  );
  if (!participant) return json(404, { error: "Participant not found" });

  participant.wishlist = Array.isArray(body.wishlist) ? body.wishlist : [];
  await putRoomItem(room);
  return json(200, projectParticipantSelfView(room, body.participantId));
});
