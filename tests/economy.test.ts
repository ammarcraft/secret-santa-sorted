import { describe, expect, it, vi } from "vitest";
import {
  HEART_GIFT_COST,
  MAX_EARNABLE_CANDY_COINS,
  STARTING_CANDY_COINS,
  grantOneTimeReward,
  hydrateRoomEconomy,
  qualifiesForCluesReward,
  qualifiesForVibeReward,
  qualifiesForWishlistReward,
  validateAndApplyHeartGift,
} from "../src/lib/economy";
import {
  projectBlindRoomView,
  projectParticipantSelfView,
  santaApi,
} from "../src/lib/api";
import type { SecretRoomRecord } from "../src/lib/types";

function makeRoom(count: number, code = "ECON-1"): SecretRoomRecord {
  const participants = Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Player_${i + 1}`,
    isHost: i === 0,
    status: "READY" as const,
    wishlist: [],
    candyCoins: STARTING_CANDY_COINS,
    hearts: 3,
    rewardFlags: {},
    heartGiftsSent: 0,
    heartGiftsReceived: 0,
    giftedToIds: [],
    unseenLifelines: 0,
    pendingLifelineNotice: false,
  }));

  const assignments: Record<string, string> = {};
  for (let i = 0; i < count; i++) {
    assignments[`p${i + 1}`] = `p${((i + 1) % count) + 1}`;
  }

  return {
    code,
    title: "Economy Test Circle",
    exchangeDate: "DEC 25",
    maxPlayers: Math.max(3, Math.min(24, count)),
    seatCapacity: Math.max(3, Math.min(24, count)),
    version: 0,
    budget: { preset: "campus", amountInr: 500, includeShippingBuffer: false },
    participants,
    exclusions: [],
    assignments,
    isHamiltonianCycle: true,
    maskedAliasById: {},
    repairedEdgeKeys: {},
    unwrappedByGiver: {},
    giftStatusByGiver: {},
    cluesByGiver: {},
    whispersByPair: {},
    guessByReceiver: {},
    auditTimeline: [],
  };
}

describe("Candy Coins & Mystery Lifeline Economy", () => {
  it("enforces one-time idempotent rewards up to max 140 Candy Coins", async () => {
    const { room, hostId } = await santaApi.createRoom({
      code: "REWARD-1",
      title: "Reward Circle",
      hostName: "Aarav",
      maxPlayers: 4,
    });
    const j1 = await santaApi.joinRoom(room.code, { name: "Diya" });
    await santaApi.joinRoom(room.code, { name: "Kabir" });
    await santaApi.runDraw(room.code);

    const startSelf = await santaApi.getParticipantSelfView(room.code, hostId);
    expect(startSelf!.wallet.candyCoins).toBe(STARTING_CANDY_COINS);

    // Blank clues grant 0
    const blankClues = await santaApi.saveClues(room.code, hostId, ["  ", "", "hint"]);
    expect(blankClues!.rewardAmount).toBe(0);
    expect(blankClues!.wallet.candyCoins).toBe(60);

    // Save wishlist twice -> +25 once
    const w1 = await santaApi.saveWishlist(room.code, hostId, [
      { id: "w1", title: "Coffee Beans", url: "https://shop.in", priceInr: 450, priority: true },
    ]);
    expect(w1!.rewardGranted).toBe("wishlist_saved");
    expect(w1!.candyCoins).toBe(85);
    const w2 = await santaApi.saveWishlist(room.code, hostId, [
      { id: "w1", title: "Coffee Beans", url: "https://shop.in", priceInr: 450, priority: true },
      { id: "w2", title: "Mug", url: "https://shop.in", priceInr: 300, priority: false },
    ]);
    expect(w2!.rewardAmount).toBe(0);
    expect(w2!.wallet.candyCoins).toBe(85);

    // Save vibe twice -> +15 once
    const v1 = await santaApi.saveVibe(room.code, hostId, {
      cozyVsTech: "Cozy",
      funnyVsUseful: "Useful",
      sweetVsPractical: "Sweet",
    });
    expect(v1!.rewardGranted).toBe("vibe_saved");
    expect(v1!.candyCoins).toBe(100);
    const v2 = await santaApi.saveVibe(room.code, hostId, {
      cozyVsTech: "Tech",
      funnyVsUseful: "Useful",
      sweetVsPractical: "Sweet",
    });
    expect(v2!.rewardAmount).toBe(0);
    expect(v2!.wallet.candyCoins).toBe(100);

    // Save 3 non-empty clues twice -> +30 once
    const c1 = await santaApi.saveClues(room.code, hostId, ["c1", "c2", "c3"]);
    expect(c1!.rewardGranted).toBe("clues_saved");
    expect(c1!.candyCoins).toBe(130);
    const c2 = await santaApi.saveClues(room.code, hostId, ["d1", "d2", "d3"]);
    expect(c2!.rewardAmount).toBe(0);
    expect(c2!.wallet.candyCoins).toBe(130);

    // Send whisper twice -> +10 once -> max 140
    const m1 = await santaApi.sendWhisper(room.code, hostId, "toReceiver", "Coffee roast?");
    expect(m1!.rewardGranted).toBe("whisper_sent");
    expect(m1!.candyCoins).toBe(MAX_EARNABLE_CANDY_COINS);
    const m2 = await santaApi.sendWhisper(room.code, hostId, "toReceiver", "Dark or medium?");
    expect(m2!.rewardAmount).toBe(0);
    expect(m2!.wallet.candyCoins).toBe(140);

    // Verify helper checks
    expect(qualifiesForWishlistReward([])).toBe(false);
    expect(qualifiesForVibeReward(null)).toBe(false);
    expect(qualifiesForCluesReward(["a", "b", ""])).toBe(false);
    const pDummy = makeRoom(3).participants[0];
    expect(grantOneTimeReward(pDummy, "vibe_saved", true).rewardAmount).toBe(15);
    expect(grantOneTimeReward(pDummy, "vibe_saved", true).rewardAmount).toBe(0);
    expect(j1.participantId).toBeTruthy();
  });

  it("validates all heart gifting rules and rejections across N=3 and N=24 rooms", () => {
    const room3 = makeRoom(3);
    // Full 3/3 rejection
    expect(validateAndApplyHeartGift(room3, "p1", "p2")).toEqual({
      ok: false,
      status: 400,
      error: "Already at full hearts (3/3).",
    });

    // Self-gift rejection
    expect(validateAndApplyHeartGift(room3, "p1", "p1")).toEqual({
      ok: false,
      status: 400,
      error: "You can't gift a heart to yourself.",
    });

    // Lower p2 and p3 hearts to 1
    room3.participants[1].hearts = 1;
    room3.participants[2].hearts = 1;
    room3.participants[0].candyCoins = 140;

    // Valid gift p1 -> p2
    expect(validateAndApplyHeartGift(room3, "p1", "p2")).toEqual({ ok: true });
    expect(room3.participants[0].candyCoins).toBe(140 - HEART_GIFT_COST);
    expect(room3.participants[0].heartGiftsSent).toBe(1);
    expect(room3.participants[1].hearts).toBe(2);
    expect(room3.participants[1].heartGiftsReceived).toBe(1);
    expect(room3.participants[1].unseenLifelines).toBe(1);
    expect(room3.participants[1].pendingLifelineNotice).toBe(true);

    // Duplicate pair p1 -> p2 rejected
    expect(validateAndApplyHeartGift(room3, "p1", "p2")).toEqual({
      ok: false,
      status: 400,
      error: "You already gifted a heart to this friend.",
    });

    // Valid second gift p1 -> p3
    expect(validateAndApplyHeartGift(room3, "p1", "p3")).toEqual({ ok: true });
    expect(room3.participants[0].candyCoins).toBe(40);
    expect(room3.participants[0].heartGiftsSent).toBe(2);

    // Max 2 sent rejection (even if we give p1 coins and add p4)
    const room24 = makeRoom(24);
    room24.participants[0].candyCoins = 140;
    room24.participants[1].hearts = 0;
    room24.participants[2].hearts = 0;
    room24.participants[3].hearts = 0;
    expect(validateAndApplyHeartGift(room24, "p1", "p2").ok).toBe(true);
    expect(validateAndApplyHeartGift(room24, "p1", "p3").ok).toBe(true);
    room24.participants[0].candyCoins = 100;
    expect(validateAndApplyHeartGift(room24, "p1", "p4")).toEqual({
      ok: false,
      status: 400,
      error: "You've used both of your heart gifts for this room.",
    });

    // Max 2 received rejection (p12 starts at 0 hearts, receives from p5 & p6 -> 2/3 hearts -> 3rd from p7 rejected)
    room24.participants[11].hearts = 0;
    room24.participants[11].heartGiftsReceived = 0;
    expect(validateAndApplyHeartGift(room24, "p5", "p12").ok).toBe(true);
    expect(validateAndApplyHeartGift(room24, "p6", "p12").ok).toBe(true);
    expect(validateAndApplyHeartGift(room24, "p7", "p12")).toEqual({
      ok: false,
      status: 400,
      error: "This player already received the max 2 rescue hearts.",
    });

    // Coins < 50 rejection
    room24.participants[7].candyCoins = 49;
    room24.participants[8].hearts = 1;
    expect(validateAndApplyHeartGift(room24, "p8", "p9")).toEqual({
      ok: false,
      status: 400,
      error: "Need 50 Candy Coins to gift +1 Heart.",
    });

    // Dropped out rejection
    room24.participants[9].status = "DROPPED";
    expect(validateAndApplyHeartGift(room24, "p10", "p9")).toEqual({
      ok: false,
      status: 400,
      error: "Dropped participants cannot send or receive hearts.",
    });

    // Already solved rejection
    room24.guessByReceiver["p9"] = {
      unlockedCount: 1,
      heartsLeft: 2,
      guesses: ["p8"],
      solved: true,
      failed: false,
      score: 300,
    };
    expect(validateAndApplyHeartGift(room24, "p11", "p9")).toEqual({
      ok: false,
      status: 400,
      error: "This friend has already guessed their Santa.",
    });
  });

  it("hydrates legacy rooms safely without NaN or undefined errors", () => {
    const legacy = {
      code: "OLD-1",
      title: "Legacy",
      exchangeDate: "DEC 25",
      maxPlayers: 4,
      seatCapacity: 4,
      budget: { preset: "campus" as const, amountInr: 500, includeShippingBuffer: false },
      participants: [
        { id: "a", name: "Alice", status: "READY" as const, wishlist: [] },
        { id: "b", name: "Bob", status: "READY" as const, wishlist: [] },
        { id: "c", name: "Cara", status: "READY" as const, wishlist: [] },
      ],
      exclusions: [],
      assignments: { a: "b", b: "c", c: "a" },
      isHamiltonianCycle: true,
      maskedAliasById: { a: "P1", b: "P2", c: "P3" },
      repairedEdgeKeys: {},
      unwrappedByGiver: {},
      giftStatusByGiver: {},
      cluesByGiver: {},
      whispersByPair: {},
      guessByReceiver: {},
      auditTimeline: [],
    } as SecretRoomRecord;

    const hydrated = hydrateRoomEconomy(legacy);
    expect(hydrated.version).toBe(0);
    for (const p of hydrated.participants) {
      expect(p.candyCoins).toBe(60);
      expect(p.hearts).toBe(3);
      expect(p.rewardFlags).toEqual({});
      expect(p.heartGiftsSent).toBe(0);
      expect(p.heartGiftsReceived).toBe(0);
      expect(p.giftedToIds).toEqual([]);
      expect(p.unseenLifelines).toBe(0);
      expect(p.pendingLifelineNotice).toBe(false);
    }
  });

  it("sanitizes BlindRoomView and ParticipantSelfView with zero sender or wallet leaks", async () => {
    const demo = await santaApi.launchDemoRoom();
    // BlindRoomView must never expose candyCoins, rewardFlags, giftedToIds, or pairings
    const blindSerialized = JSON.stringify(demo);
    expect(blindSerialized).not.toContain("candyCoins");
    expect(blindSerialized).not.toContain("rewardFlags");
    expect(blindSerialized).not.toContain("giftedToIds");
    expect(blindSerialized).not.toContain("heartGiftsSent");

    // Aarav gifts Kabir +1 heart
    const giftRes = await santaApi.giftHeart("DEMO-26", "p_aarav", "p_kabir");
    expect(giftRes.ok).toBe(true);

    // Blind audit must be strictly anonymous (no Aarav, no Kabir)
    const auditMsg = giftRes.room.auditTimeline[0].message;
    expect(auditMsg).not.toContain("Aarav");
    expect(auditMsg).not.toContain("Kabir");

    // Receiver self view must show lifeline notice without any sender identity or Aarav's wallet
    const kabirSelf = await santaApi.getParticipantSelfView("DEMO-26", "p_kabir");
    expect(kabirSelf!.wallet.pendingLifelineNotice).toBe(true);
    expect(kabirSelf!.wallet.unseenLifelines).toBe(1);
    expect(kabirSelf!.incomingSantaClues.guessState.heartsLeft).toBe(2);
    expect(Object.keys(kabirSelf!.wallet)).not.toContain("senderId");
    for (const member of kabirSelf!.supportCircle) {
      expect(Object.keys(member).sort()).toEqual([
        "droppedOut",
        "guessedCorrectly",
        "heartGiftsReceived",
        "hearts",
        "id",
        "name",
      ]);
    }
  });

  it("retries GiftHeart on ConditionalCheckFailedException and returns 409 when exhausted", async () => {
    vi.resetModules();
    let storedRoom = makeRoom(3, "LOCK-1");
    storedRoom.participants[1].hearts = 1;
    let attempts = 0;
    let mode: "retry-then-succeed" | "always-fail" = "retry-then-succeed";

    vi.doMock("../aws/handlers/lib/dynamo.mjs", () => ({
      getRoomItem: async () => structuredClone(storedRoom),
      putRoomItemWithVersion: async (nextRoom: SecretRoomRecord, expectedVersion: number) => {
        attempts++;
        if (mode === "always-fail" || (mode === "retry-then-succeed" && attempts === 1)) {
          const err = new Error("Version mismatch") as Error & { name: string };
          err.name = "ConditionalCheckFailedException";
          throw err;
        }
        nextRoom.version = expectedVersion + 1;
        storedRoom = structuredClone(nextRoom);
      },
      json: (statusCode: number, body: unknown) => ({
        statusCode,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
      parseBody: (e: { body?: string }) => JSON.parse(e.body || "{}"),
      requireCode: (e: { pathParameters?: { code?: string } }) =>
        String(e.pathParameters?.code || "").toUpperCase(),
      uid: (p: string) => `${p}_1`,
      withErrorHandling: (_name: string, fn: (e: unknown) => unknown) => fn,
      projectBlindRoomView,
      projectParticipantSelfView,
    }));

    const { handler } = await import("../aws/handlers/gift-heart.mjs");

    // Attempt 1 fails with ConditionalCheckFailedException, Attempt 2 succeeds without double-spend
    const res1 = await handler({
      pathParameters: { code: "LOCK-1" },
      body: JSON.stringify({ senderId: "p1", receiverId: "p2" }),
    });
    expect(res1.statusCode).toBe(200);
    expect(attempts).toBe(2);
    expect(storedRoom.participants[0].candyCoins).toBe(10); // 60 - 50 once
    expect(storedRoom.participants[1].hearts).toBe(2);

    // Always-fail exhausts 3 retries and returns 409 without deducting coins
    mode = "always-fail";
    attempts = 0;
    storedRoom.participants[0].candyCoins = 60;
    storedRoom.participants[2].hearts = 1;
    const res2 = await handler({
      pathParameters: { code: "LOCK-1" },
      body: JSON.stringify({ senderId: "p1", receiverId: "p3" }),
    });
    expect(res2.statusCode).toBe(409);
    expect(attempts).toBe(3);
    expect(storedRoom.participants[0].candyCoins).toBe(60);

    vi.doUnmock("../aws/handlers/lib/dynamo.mjs");
  });
});
