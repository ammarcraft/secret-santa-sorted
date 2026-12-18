import {
  json,
  parseBody,
  projectBlindRoomView,
  putRoomItem,
  uid,
  withErrorHandling,
} from "./lib/dynamo.mjs";

export const handler = withErrorHandling("CreateRoom", async (event) => {
  const body = parseBody(event);
  const code = (body.code || `SANTA-${Math.floor(10 + Math.random() * 89)}`)
    .trim()
    .toUpperCase();
  const hostId = uid("p");
  const hostParticipant = {
    id: hostId,
    name: (body.hostName || "Host").trim(),
    isHost: true,
    status: "READY",
    wishlist: [],
  };
  if (typeof body.hostHandle === "string" && body.hostHandle.trim()) {
    hostParticipant.handle = body.hostHandle.trim();
  }

  const room = {
    code,
    title: (body.title || "Secret Santa Circle").trim(),
    exchangeDate: "DEC 25",
    seatCapacity: Number(body.seatCapacity) || 6,
    budget: body.budget || {
      preset: "campus",
      amountInr: 500,
      includeShippingBuffer: false,
    },
    participants: [hostParticipant],
    exclusions: [],
    assignments: {},
    isHamiltonianCycle: false,
    maskedAliasById: {},
    repairedEdgeKeys: {},
    unwrappedByGiver: {},
    giftStatusByGiver: {},
    cluesByGiver: {},
    whispersByPair: {},
    guessByReceiver: {},
    auditTimeline: [
      {
        id: uid("evt"),
        timestamp: new Date().toISOString(),
        type: "ROOM_CREATED",
        message: `Room ${code} initialized.`,
      },
    ],
  };

  await putRoomItem(room);
  return json(201, { room: projectBlindRoomView(room), hostId });
});
