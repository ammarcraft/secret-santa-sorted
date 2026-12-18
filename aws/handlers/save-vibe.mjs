import {
  getRoomItem,
  json,
  parseBody,
  projectParticipantSelfView,
  putRoomItem,
  requireCode,
  withErrorHandling,
} from "./lib/dynamo.mjs";
import { grantOneTimeReward, qualifiesForVibeReward } from "./lib/economy.mjs";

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

  const reward = grantOneTimeReward(
    participant,
    "vibe_saved",
    qualifiesForVibeReward(participant.vibeTags)
  );

  await putRoomItem(room);
  const self = projectParticipantSelfView(room, body.participantId);
  return json(200, {
    ...self,
    candyCoins: self.wallet.candyCoins,
    rewardGranted: reward.rewardGranted,
    rewardAmount: reward.rewardAmount,
    rewardFlags: self.wallet.rewardFlags,
  });
});
