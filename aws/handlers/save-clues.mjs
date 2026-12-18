import {
  getRoomItem,
  json,
  parseBody,
  projectParticipantSelfView,
  putRoomItem,
  requireCode,
  withErrorHandling,
} from "./lib/dynamo.mjs";
import { grantOneTimeReward, qualifiesForCluesReward } from "./lib/economy.mjs";

export const handler = withErrorHandling("SaveClues", async (event) => {
  const code = requireCode(event);
  const body = parseBody(event);
  const room = await getRoomItem(code);
  if (!room) return json(404, { error: "Room not found" });
  if (!body.giverId) return json(400, { error: "giverId is required" });

  const participant = (room.participants || []).find(
    (p) => p.id === body.giverId
  );
  if (!participant) return json(404, { error: "Participant not found" });

  const nextClues = Array.isArray(body.clues)
    ? body.clues.slice(0, 3).map((c) => String(c ?? ""))
    : ["", "", ""];
  room.cluesByGiver = room.cluesByGiver || {};
  room.cluesByGiver[body.giverId] = nextClues;

  const reward = grantOneTimeReward(
    participant,
    "clues_saved",
    qualifiesForCluesReward(nextClues)
  );

  await putRoomItem(room);
  const self = projectParticipantSelfView(room, body.giverId);
  return json(200, {
    ...self,
    candyCoins: self.wallet.candyCoins,
    rewardGranted: reward.rewardGranted,
    rewardAmount: reward.rewardAmount,
    rewardFlags: self.wallet.rewardFlags,
  });
});
