import {
  getRoomItem,
  json,
  parseBody,
  projectParticipantSelfView,
  putRoomItem,
  requireCode,
  withErrorHandling,
} from "./lib/dynamo.mjs";

export const handler = withErrorHandling("SaveClues", async (event) => {
  const code = requireCode(event);
  const body = parseBody(event);
  const room = await getRoomItem(code);
  if (!room) return json(404, { error: "Room not found" });
  if (!body.giverId) return json(400, { error: "giverId is required" });

  room.cluesByGiver = room.cluesByGiver || {};
  room.cluesByGiver[body.giverId] = Array.isArray(body.clues)
    ? body.clues.slice(0, 3).map((c) => String(c ?? ""))
    : ["", "", ""];
  await putRoomItem(room);
  const self = projectParticipantSelfView(room, body.giverId);
  return self ? json(200, self) : json(404, { error: "Participant not found" });
});
