import {
  getRoomItem,
  json,
  parseBody,
  projectBlindRoomView,
  projectParticipantSelfView,
  putRoomItem,
  requireCode,
  uid,
  withErrorHandling,
} from "./lib/dynamo.mjs";

export const handler = withErrorHandling("GuessSanta", async (event) => {
  const code = requireCode(event);
  const body = parseBody(event);
  const room = await getRoomItem(code);
  if (!room) return json(404, { error: "Room not found" });

  const { receiverId, action, guessedGiverId } = body;
  if (!receiverId) return json(400, { error: "receiverId is required" });

  const santaId = Object.keys(room.assignments || {}).find(
    (g) => room.assignments[g] === receiverId
  );
  room.guessByReceiver = room.guessByReceiver || {};
  room.auditTimeline = room.auditTimeline || [];
  const state = room.guessByReceiver[receiverId] || {
    unlockedCount: 0,
    heartsLeft: 3,
    guesses: [],
    solved: false,
    failed: false,
    score: 0,
  };

  const incomingCluesRaw = santaId ? room.cluesByGiver?.[santaId] || [] : [];
  const totalClues = incomingCluesRaw.filter(
    (c) => String(c ?? "").trim().length > 0
  ).length;

  let correct;
  if (
    action === "unlock" &&
    !state.solved &&
    !state.failed &&
    state.heartsLeft > 0 &&
    totalClues > 0
  ) {
    state.unlockedCount = Math.min(totalClues, state.unlockedCount + 1);
  } else if (
    action === "guess" &&
    guessedGiverId &&
    !state.solved &&
    !state.failed &&
    state.heartsLeft > 0 &&
    santaId
  ) {
    if (!state.guesses.includes(guessedGiverId)) state.guesses.push(guessedGiverId);
    if (guessedGiverId === santaId) {
      correct = true;
      state.solved = true;
      state.score = Math.max(
        100,
        400 - state.unlockedCount * 60 + state.heartsLeft * 50
      );
      room.auditTimeline.unshift({
        id: uid("evt"),
        timestamp: new Date().toISOString(),
        type: "SANTA_GUESSED",
        message: `A participant guessed their Santa correctly (+${state.score} pts).`,
      });
    } else {
      correct = false;
      state.heartsLeft = Math.max(0, state.heartsLeft - 1);
      if (state.heartsLeft === 0) state.failed = true;
    }
  }

  const receiverParticipant = (room.participants || []).find(
    (p) => p.id === receiverId
  );
  if (receiverParticipant) {
    receiverParticipant.hearts = state.heartsLeft;
  }

  room.guessByReceiver[receiverId] = state;
  await putRoomItem(room);

  const payload = {
    self: projectParticipantSelfView(room, receiverId),
    room: projectBlindRoomView(room),
  };
  if (correct !== undefined) payload.correct = correct;
  return json(200, payload);
});
