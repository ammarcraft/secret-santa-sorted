import { getRoomItem, json, projectParticipantSelfView, putRoomItem, uid } from "./lib/dynamo.mjs";

export const handler = async (event) => {
  const code = event.pathParameters?.code;
  const body = JSON.parse(event.body || "{}");
  const room = await getRoomItem(code);
  if (!room) return json(404, { error: "Room not found" });

  const { participantId, channel, text } = body;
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

  if (pairKey && text?.trim()) {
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
  return json(200, projectParticipantSelfView(room, participantId));
};
