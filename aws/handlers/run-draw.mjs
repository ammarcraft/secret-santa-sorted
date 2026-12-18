import { getRoomItem, json, projectBlindRoomView, putRoomItem, uid } from "./lib/dynamo.mjs";
import { generateConstrainedDraw } from "./lib/solver.mjs";

export const handler = async (event) => {
  const code = event.pathParameters?.code;
  const room = await getRoomItem(code);
  if (!room) return json(404, { error: "Room not found" });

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
    return json(200, { room: projectBlindRoomView(room), ok: false, conflict: res.conflict });
  }

  const active = room.participants.filter((p) => p.status !== "DROPPED");
  const indices = active.map((_, i) => i + 1).sort(() => Math.random() - 0.5);
  const maskedAliasById = {};
  active.forEach((p, i) => {
    maskedAliasById[p.id] = `P${indices[i]}`;
  });

  room.assignments = res.assignments;
  room.isHamiltonianCycle = res.isHamiltonianCycle;
  room.drawnAt = new Date().toISOString();
  room.maskedAliasById = maskedAliasById;
  room.repairedEdgeKeys = {};
  room.lastRepairStats = undefined;
  room.lastConflict = undefined;
  room.auditTimeline.unshift({
    id: uid("evt"),
    timestamp: new Date().toISOString(),
    type: "DRAW_RUN",
    message: `Blind draw locked for ${active.length} participants.`,
  });
  await putRoomItem(room);
  return json(200, { room: projectBlindRoomView(room), ok: true });
};
