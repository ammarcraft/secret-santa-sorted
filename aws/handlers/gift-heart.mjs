import {
  getRoomItem,
  json,
  parseBody,
  projectBlindRoomView,
  projectParticipantSelfView,
  putRoomItemWithVersion,
  requireCode,
  uid,
  withErrorHandling,
} from "./lib/dynamo.mjs";
import { validateAndApplyHeartGift } from "./lib/economy.mjs";

const MAX_RETRIES = 3;

export const handler = withErrorHandling("GiftHeart", async (event) => {
  const code = requireCode(event);
  const body = parseBody(event);
  const senderId = String(body.senderId || "").trim();
  const receiverId = String(body.receiverId || "").trim();

  if (!senderId || !receiverId) {
    return json(400, { error: "senderId and receiverId are required." });
  }

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    const room = await getRoomItem(code);
    if (!room) return json(404, { error: "Room not found" });

    const expectedVersion = room.version ?? 0;
    const res = validateAndApplyHeartGift(room, senderId, receiverId);
    if (!res.ok) {
      return json(res.status, { error: res.error });
    }

    room.auditTimeline = room.auditTimeline || [];
    room.auditTimeline.unshift({
      id: uid("evt"),
      timestamp: new Date().toISOString(),
      type: "HEART_GIFTED",
      message: "A mystery lifeline restored +1 heart in the circle.",
    });

    try {
      await putRoomItemWithVersion(room, expectedVersion);
      return json(200, {
        ok: true,
        self: projectParticipantSelfView(room, senderId),
        room: projectBlindRoomView(room),
      });
    } catch (err) {
      if (err?.name === "ConditionalCheckFailedException") {
        continue;
      }
      throw err;
    }
  }

  return json(409, {
    error: "Room state updated concurrently. Please try gifting again.",
  });
});
