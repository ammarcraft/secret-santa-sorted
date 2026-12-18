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

export const handler = withErrorHandling("WhisperQa", async (event) => {
  const code = requireCode(event);
  const body = parseBody(event);
  const room = await getRoomItem(code);
  if (!room) return json(404, { error: "Room not found" });

  const { participantId, channel, text } = body;
  if (!participantId) return json(400, { error: "participantId is required" });

  let pairKey = "";
  let senderRole = "santa";
  if (channel === "toReceiver") {
    const recId = room.assignments?.[participantId];
    if (recId) pairKey = `${participantId}->${recId}`;
  } else {
    const santaId = Object.keys(room.assignments || {}).find(
      (g) => room.assignments[g] === participantId
    );
    if (santaId) pairKey = `${santaId}->${participantId}`;
    senderRole = "receiver";
  }

  if (pairKey && typeof text === "string" && text.trim()) {
    room.whispersByPair = room.whispersByPair || {};
    room.whispersByPair[pairKey] = room.whispersByPair[pairKey] || [];
    room.whispersByPair[pairKey].push({
      id: uid("msg"),
      senderRole,
      text: text.trim(),
      createdAt: new Date().toISOString(),
    });
    await putRoomItem(room);
  }
  const self = projectParticipantSelfView(room, participantId);
  return self ? json(200, self) : json(404, { error: "Participant not found" });
});
