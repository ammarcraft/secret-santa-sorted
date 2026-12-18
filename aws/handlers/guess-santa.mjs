import {
  getRoomItem,
  json,
  projectBlindRoomView,
  projectParticipantSelfView,
  putRoomItem,
  uid,
} from "./lib/dynamo.mjs";

export const handler = async (event) => {
  const code = event.pathParameters?.code;
  const body = JSON.parse(event.body || "{}");
  const room = await getRoomItem(code);
  if (!room) return json(404, { error: "Room not found" });

  const { receiverId, action, guessedGiverId } = body;
  const santaId = Object.keys(room.assignments || {}).find(
    (g) => room.assignments[g] === receiverId
  );
  room.guessByReceiver = room.guessByReceiver || {};
  const state = room.guessByReceiver[receiverId] || {
    unlockedCount: 0,
    heartsLeft: 3,
    guesses: [],
    solved: false,
    failed: false,
    score: 0,
  };

  let correct;
  if (action === "unlock" && !state.solved && !state.failed) {
    state.unlockedCount = Math.min(3, state.unlockedCount + 1);
  } else if (action === "guess" && guessedGiverId && !state.solved && !state.failed && santaId) {
    if (!state.guesses.includes(guessedGiverId)) state.guesses.push(guessedGiverId);
    if (guessedGiverId === santaId) {
      correct = true;
      state.solved = true;
      state.score = Math.max(100, 400 - state.unlockedCount * 60 + state.heartsLeft * 50);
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

  room.guessByReceiver[receiverId] = state;
  await putRoomItem(room);
  return json(200, {
    self: projectParticipantSelfView(room, receiverId),
    correct,
    room: projectBlindRoomView(room),
  });
};
