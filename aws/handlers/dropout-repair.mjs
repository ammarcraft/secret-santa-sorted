import { assertOrganizerAuthorized } from "./auth.mjs";
import {
  getRoomItem,
  json,
  parseBody,
  projectBlindRoomView,
  putRoomItem,
  requireCode,
  uid,
  withErrorHandling,
} from "./lib/dynamo.mjs";
import { isSingleHamiltonianCycle, repairDropout } from "./lib/solver.mjs";

export const handler = withErrorHandling("DropoutRepair", async (event) => {
  const code = requireCode(event);
  const body = parseBody(event);
  const room = await getRoomItem(code);
  if (!room) return json(404, { error: "Room not found" });

  const user = await assertOrganizerAuthorized(event, room);
  const viewerSub = user?.sub ?? null;

  room.participants = room.participants || [];
  room.exclusions = room.exclusions || [];
  room.auditTimeline = room.auditTimeline || [];

  const dropped = room.participants.find((p) => p.id === body.droppedId);
  if (!dropped) return json(404, { error: "Participant not found" });

  const repair = repairDropout(
    room.assignments || {},
    body.droppedId,
    room.participants,
    room.exclusions
  );
  if (!repair.ok) {
    if (repair.conflict) {
      room.lastConflict = repair.conflict;
    }
    await putRoomItem(room);
    return json(200, {
      room: projectBlindRoomView(room, viewerSub),
      ok: false,
      summary: repair.auditSummary,
    });
  }

  dropped.status = "DROPPED";
  room.assignments = repair.nextAssignments;
  room.isHamiltonianCycle = isSingleHamiltonianCycle(repair.nextAssignments);
  if (room.maskedAliasById) {
    delete room.maskedAliasById[body.droppedId];
  }
  room.repairedEdgeKeys = {};
  for (const edge of repair.repairedEdges) {
    room.repairedEdgeKeys[`${edge.giverId}->${edge.newReceiverId}`] = edge.kind;
  }
  room.lastRepairStats = {
    changedCount: repair.changedCount,
    unaffectedCount: repair.unaffectedCount,
    method: repair.method || "splice",
    summary: repair.auditSummary,
  };
  delete room.lastConflict;
  room.auditTimeline.unshift({
    id: uid("evt"),
    timestamp: new Date().toISOString(),
    type: "DROPOUT_REPAIRED",
    message: repair.auditSummary,
  });
  await putRoomItem(room);
  return json(200, {
    room: projectBlindRoomView(room, viewerSub),
    ok: true,
    summary: repair.auditSummary,
  });
});
