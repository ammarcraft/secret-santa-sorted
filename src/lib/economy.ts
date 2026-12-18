import type {
  Participant,
  RewardFlags,
  RewardKey,
  SecretRoomRecord,
  SupportCircleMember,
  VibeTags,
  WishlistItem,
} from "./types";

export const STARTING_CANDY_COINS = 60;
export const HEART_GIFT_COST = 50;
export const MAX_HEARTS = 3;
export const MIN_HEARTS = 0;
export const MAX_GIFTS_SENT_PER_PLAYER = 2;
export const MAX_GIFTS_RECEIVED_PER_PLAYER = 2;
export const MAX_GIFTS_PER_PAIR = 1;

export const REWARD_AMOUNTS: Record<RewardKey, number> = {
  wishlist_saved: 25,
  vibe_saved: 15,
  clues_saved: 30,
  whisper_sent: 10,
};

export const MAX_EARNABLE_CANDY_COINS =
  STARTING_CANDY_COINS +
  REWARD_AMOUNTS.wishlist_saved +
  REWARD_AMOUNTS.vibe_saved +
  REWARD_AMOUNTS.clues_saved +
  REWARD_AMOUNTS.whisper_sent; // 140

export function clampInt(
  value: unknown,
  min: number,
  max: number,
  fallback: number
): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

export function nonNegInt(value: unknown, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.trunc(n));
}

export function hydrateParticipantEconomy(
  p: Participant,
  guessHearts?: number
): Participant {
  const hearts = clampInt(
    guessHearts ?? p.hearts,
    MIN_HEARTS,
    MAX_HEARTS,
    MAX_HEARTS
  );
  const unseenLifelines = nonNegInt(p.unseenLifelines, 0);
  const flags: RewardFlags = p.rewardFlags
    ? {
        wishlist_saved: Boolean(p.rewardFlags.wishlist_saved),
        vibe_saved: Boolean(p.rewardFlags.vibe_saved),
        clues_saved: Boolean(p.rewardFlags.clues_saved),
        whisper_sent: Boolean(p.rewardFlags.whisper_sent),
      }
    : {};

  return {
    ...p,
    candyCoins: nonNegInt(p.candyCoins, STARTING_CANDY_COINS),
    hearts,
    rewardFlags: flags,
    heartGiftsSent: nonNegInt(p.heartGiftsSent, 0),
    heartGiftsReceived: nonNegInt(p.heartGiftsReceived, 0),
    giftedToIds: Array.isArray(p.giftedToIds)
      ? Array.from(new Set(p.giftedToIds.map(String)))
      : [],
    unseenLifelines,
    pendingLifelineNotice: Boolean(p.pendingLifelineNotice || unseenLifelines > 0),
  };
}

export function hydrateRoomEconomy(room: SecretRoomRecord): SecretRoomRecord {
  room.version = nonNegInt(room.version, 0);
  room.guessByReceiver = room.guessByReceiver ?? {};
  room.participants = (room.participants ?? []).map((p) => {
    const gs = room.guessByReceiver[p.id];
    const hydrated = hydrateParticipantEconomy(p, gs?.heartsLeft);
    if (gs) {
      gs.heartsLeft = hydrated.hearts ?? MAX_HEARTS;
      gs.failed = gs.heartsLeft <= 0 && !gs.solved;
    }
    return hydrated;
  });
  return room;
}

export function grantOneTimeReward(
  participant: Participant,
  key: RewardKey,
  qualifies: boolean
): { rewardGranted?: RewardKey; rewardAmount: number } {
  const hydrated = hydrateParticipantEconomy(participant);
  participant.candyCoins = hydrated.candyCoins;
  participant.rewardFlags = hydrated.rewardFlags;

  if (!qualifies || participant.rewardFlags?.[key]) {
    return { rewardAmount: 0 };
  }

  const amount = REWARD_AMOUNTS[key];
  participant.rewardFlags = {
    ...(participant.rewardFlags ?? {}),
    [key]: true,
  };
  participant.candyCoins = nonNegInt(participant.candyCoins, STARTING_CANDY_COINS) + amount;
  return { rewardGranted: key, rewardAmount: amount };
}

export function qualifiesForWishlistReward(wishlist: WishlistItem[]): boolean {
  return (
    Array.isArray(wishlist) &&
    wishlist.some((item) => typeof item?.title === "string" && item.title.trim().length > 0)
  );
}

export function qualifiesForVibeReward(vibeTags?: Partial<VibeTags> | null): boolean {
  if (!vibeTags || typeof vibeTags !== "object") return false;
  return Boolean(
    vibeTags.cozyVsTech || vibeTags.funnyVsUseful || vibeTags.sweetVsPractical
  );
}

export function qualifiesForCluesReward(clues: string[]): boolean {
  return (
    Array.isArray(clues) &&
    clues.length >= 3 &&
    clues.slice(0, 3).every((c) => typeof c === "string" && c.trim().length > 0)
  );
}

export function buildSupportCircle(room: SecretRoomRecord): SupportCircleMember[] {
  return (room.participants ?? []).map((p) => {
    const gs = room.guessByReceiver?.[p.id];
    const hearts = clampInt(
      gs?.heartsLeft ?? p.hearts,
      MIN_HEARTS,
      MAX_HEARTS,
      MAX_HEARTS
    );
    return {
      id: p.id,
      name: p.name,
      hearts,
      droppedOut: p.status === "DROPPED",
      guessedCorrectly: Boolean(gs?.solved),
      heartGiftsReceived: nonNegInt(p.heartGiftsReceived, 0),
    };
  });
}

export function validateAndApplyHeartGift(
  room: SecretRoomRecord,
  senderId: string,
  receiverId: string
): { ok: true } | { ok: false; status: number; error: string } {
  hydrateRoomEconomy(room);

  if (!senderId || !receiverId) {
    return { ok: false, status: 400, error: "senderId and receiverId are required." };
  }
  if (senderId === receiverId) {
    return { ok: false, status: 400, error: "You can't gift a heart to yourself." };
  }

  const sender = room.participants.find((p) => p.id === senderId);
  const receiver = room.participants.find((p) => p.id === receiverId);
  if (!sender || !receiver) {
    return { ok: false, status: 404, error: "Participant not found." };
  }

  if (sender.status === "DROPPED" || receiver.status === "DROPPED") {
    return {
      ok: false,
      status: 400,
      error: "Dropped participants cannot send or receive hearts.",
    };
  }

  const receiverGuess = room.guessByReceiver?.[receiverId];
  if (receiverGuess?.solved) {
    return {
      ok: false,
      status: 400,
      error: "This friend has already guessed their Santa.",
    };
  }

  const receiverHearts = clampInt(
    receiverGuess?.heartsLeft ?? receiver.hearts,
    MIN_HEARTS,
    MAX_HEARTS,
    MAX_HEARTS
  );
  if (receiverHearts >= MAX_HEARTS) {
    return { ok: false, status: 400, error: "Already at full hearts (3/3)." };
  }

  const senderCoins = nonNegInt(sender.candyCoins, STARTING_CANDY_COINS);
  if (senderCoins < HEART_GIFT_COST) {
    return {
      ok: false,
      status: 400,
      error: "Need 50 Candy Coins to gift +1 Heart.",
    };
  }

  const sentCount = nonNegInt(sender.heartGiftsSent, 0);
  if (sentCount >= MAX_GIFTS_SENT_PER_PLAYER) {
    return {
      ok: false,
      status: 400,
      error: "You've used both of your heart gifts for this room.",
    };
  }

  const receivedCount = nonNegInt(receiver.heartGiftsReceived, 0);
  if (receivedCount >= MAX_GIFTS_RECEIVED_PER_PLAYER) {
    return {
      ok: false,
      status: 400,
      error: "This player already received the max 2 rescue hearts.",
    };
  }

  const giftedToIds = Array.isArray(sender.giftedToIds) ? sender.giftedToIds : [];
  if (giftedToIds.includes(receiverId)) {
    return {
      ok: false,
      status: 400,
      error: "You already gifted a heart to this friend.",
    };
  }

  // Apply atomic in-memory mutation
  sender.candyCoins = senderCoins - HEART_GIFT_COST;
  sender.heartGiftsSent = sentCount + 1;
  sender.giftedToIds = [...giftedToIds, receiverId];

  const nextHearts = Math.min(MAX_HEARTS, receiverHearts + 1);
  receiver.hearts = nextHearts;
  receiver.heartGiftsReceived = receivedCount + 1;
  receiver.unseenLifelines = nonNegInt(receiver.unseenLifelines, 0) + 1;
  receiver.pendingLifelineNotice = true;

  if (receiverGuess) {
    receiverGuess.heartsLeft = nextHearts;
    receiverGuess.failed = false;
  } else {
    room.guessByReceiver[receiverId] = {
      unlockedCount: 0,
      heartsLeft: nextHearts,
      guesses: [],
      solved: false,
      failed: false,
      score: 0,
    };
  }

  return { ok: true };
}
