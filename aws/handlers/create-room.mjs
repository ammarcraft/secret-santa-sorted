import { requireCognitoUser } from "./auth.mjs";
import {
  clampMaxPlayers,
  json,
  parseBody,
  projectBlindRoomView,
  putRoomItem,
  putUserRoomIndex,
  uid,
  withErrorHandling,
} from "./lib/dynamo.mjs";
import { hydrateParticipantEconomy } from "./lib/economy.mjs";

export const handler = withErrorHandling("CreateRoom", async (event) => {
  const body = parseBody(event);
  const organizerProtected = body.organizerProtected === true;
  let ownerSub;
  if (organizerProtected) {
    const user = await requireCognitoUser(event);
    ownerSub = user.sub;
  }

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

  const createdAt = new Date().toISOString();
  const room = {
    code,
    title: (body.title || "Secret Santa Circle").trim(),
    exchangeDate: "DEC 25",
    maxPlayers,
    seatCapacity: maxPlayers,
    organizerProtected,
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
        timestamp: createdAt,
        type: "ROOM_CREATED",
        message: organizerProtected
          ? `Room ${code} initialized (Cognito organizer lock enabled).`
          : `Room ${code} initialized.`,
      },
    ],
  };

  if (organizerProtected && ownerSub) {
    room.ownerSub = ownerSub;
  }

  await putRoomItem(room);
  if (organizerProtected && ownerSub) {
    await putUserRoomIndex(ownerSub, {
      code,
      title: room.title,
      maxPlayers,
      createdAt,
    });
  }
  return json(201, {
    room: projectBlindRoomView(room, ownerSub ?? null),
    hostId,
  });
});
