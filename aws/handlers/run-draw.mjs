import { assertOrganizerAuthorized } from "./auth.mjs";
import {
  getRoomItem,
  json,
  projectBlindRoomView,
  putRoomItem,
  requireCode,
  uid,
  withErrorHandling,
} from "./lib/dynamo.mjs";
import { generateConstrainedDraw } from "./lib/solver.mjs";

export const handler = withErrorHandling("RunDraw", async (event) => {
  const code = requireCode(event);
  const room = await getRoomItem(code);
  if (!room) return json(404, { error: "Room not found" });

  const user = await assertOrganizerAuthorized(event, room);
  const viewerSub = user?.sub ?? null;

  room.participants = room.participants || [];
  room.exclusions = room.exclusions || [];
  room.auditTimeline = room.auditTimeline || [];

  const res = generateConstrainedDraw(room.participants, room.exclusions);
  if (!res.ok) {
    room.lastConflict = res.conflict;
    room.auditTimeline.unshift({
      id: uid("evt"),
      timestamp: new Date().toISOString(),
      type: "DRAW_RUN",
      message: `Draw blocked: ${res.conflict.summary}`,
    });
    await putRoomItem(room);
    return json(200, {
      room: projectBlindRoomView(room, viewerSub),
      ok: false,
      conflict: res.conflict,
    });
  }

  const active = room.participants.filter((p) => p.status !== "DROPPED");
  const indices = active.map((_, i) => i + 1).sort(() => Math.random() - 0.5);
  const maskedAliasById = {};
  active.forEach((p, i) => {
    maskedAliasById[p.id] = `P${indices[i]}`;
  });

  const isInitialDemo26 = code === "DEMO-26" && !room.drawnAt;

  room.assignments = res.assignments;
  room.isHamiltonianCycle = Boolean(res.isHamiltonianCycle);
  room.drawnAt = new Date().toISOString();
  room.maskedAliasById = maskedAliasById;
  room.repairedEdgeKeys = {};
  delete room.lastRepairStats;
  delete room.lastConflict;
  room.unwrappedByGiver = {};
  room.guessByReceiver = {};

  for (const p of room.participants) {
    p.hearts = 3;
  }

  if (isInitialDemo26) {
    const kabir = room.participants.find((p) => p.name === "Kabir");
    const meera = room.participants.find((p) => p.name === "Meera");
    if (kabir) {
      kabir.hearts = 1;
      room.guessByReceiver[kabir.id] = {
        unlockedCount: 1,
        heartsLeft: 1,
        guesses: [],
        solved: false,
        failed: false,
        score: 0,
      };
    }
    if (meera) {
      meera.hearts = 2;
      room.guessByReceiver[meera.id] = {
        unlockedCount: 1,
        heartsLeft: 2,
        guesses: [],
        solved: false,
        failed: false,
        score: 0,
      };
    }
  }
  room.auditTimeline.unshift({
    id: uid("evt"),
    timestamp: new Date().toISOString(),
    type: "DRAW_RUN",
    message: `Blind draw locked for ${active.length} participants.`,
  });
  await putRoomItem(room);
  return json(200, { room: projectBlindRoomView(room, viewerSub), ok: true });
});
