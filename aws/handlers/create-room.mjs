import {
  clampMaxPlayers,
  json,
  parseBody,
  projectBlindRoomView,
  putRoomItem,
  uid,
  withErrorHandling,
} from "./lib/dynamo.mjs";
import { hydrateParticipantEconomy } from "./lib/economy.mjs";

export const handler = withErrorHandling("CreateRoom", async (event) => {
  const body = parseBody(event);
  const code = (body.code || `SANTA-${Math.floor(10 + Math.random() * 89)}`)
    .trim()
    .toUpperCase();

  const rawMax = body.maxPlayers ?? body.seatCapacity;
  if (rawMax !== undefined) {
    const n = Number(rawMax);
    if (!Number.isFinite(n) || n < 3 || n > 24) {
      return json(400, { error: "maxPlayers must be between 3 and 24." });
    }
  }
  const maxPlayers = clampMaxPlayers(rawMax, 6);

  const hostId = uid("p");
  const hostParticipant = hydrateParticipantEconomy({
    id: hostId,
    name: (body.hostName || "Host").trim(),
    isHost: true,
    status: "READY",
    wishlist: [],
  });
  if (typeof body.hostHandle === "string" && body.hostHandle.trim()) {
    hostParticipant.handle = body.hostHandle.trim();
  }

  const room = {
    code,
    title: (body.title || "Secret Santa Circle").trim(),
    exchangeDate: "DEC 25",
    maxPlayers,
    seatCapacity: maxPlayers,
    version: 0,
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
