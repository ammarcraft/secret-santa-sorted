import { json, projectBlindRoomView, putRoomItem, uid } from "./lib/dynamo.mjs";

export const handler = async (event) => {
  const body = JSON.parse(event.body || "{}");
  const code = (body.code || `SANTA-${Math.floor(10 + Math.random() * 89)}`)
    .trim()
    .toUpperCase();
  const hostId = uid("p");
  const room = {
    code,
    title: (body.title || "Secret Santa Circle").trim(),
    exchangeDate: "DEC 25",
    seatCapacity: body.seatCapacity || 6,
    budget: body.budget || { preset: "campus", amountInr: 500, includeShippingBuffer: false },
    participants: [
      {
        id: hostId,
        name: (body.hostName || "Host").trim(),
        handle: body.hostHandle?.trim(),
        isHost: true,
        status: "READY",
        wishlist: [],
      },
    ],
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
};
