import { getRoomItem, json, projectBlindRoomView, putRoomItem, uid } from "./lib/dynamo.mjs";
import { repairDropout } from "./lib/solver.mjs";

export const handler = async (event) => {
  const code = event.pathParameters?.code;
  const body = JSON.parse(event.body || "{}");
  const room = await getRoomItem(code);
  if (!room) return json(404, { error: "Room not found" });

  const dropped = room.participants.find((p) => p.id === body.droppedId);
  if (!dropped) return json(404, { error: "Participant not found" });

  const repair = repairDropout(
    room.assignments || {},
    body.droppedId,
    room.participants,
    room.exclusions
  );
  if (!repair.ok) {
    room.lastConflict = repair.conflict;
    await putRoomItem(room);
    return json(200, { room: projectBlindRoomView(room), ok: false, summary: repair.auditSummary });
  }

  dropped.status = "DROPPED";
  room.assignments = repair.nextAssignments;
  delete room.maskedAliasById?.[body.droppedId];
  room.repairedEdgeKeys = {};
  for (const edge of repair.repairedEdges) {
    room.repairedEdgeKeys[`${edge.giverId}->${edge.newReceiverId}`] = edge.kind;
  }
  room.lastRepairStats = {
    changedCount: repair.changedCount,
    unaffectedCount: repair.unaffectedCount,
    method: repair.method,
    summary: repair.auditSummary,
  };
  room.auditTimeline.unshift({
    id: uid("evt"),
    timestamp: new Date().toISOString(),
    type: "DROPOUT_REPAIRED",
    message: repair.auditSummary,
  });
  await putRoomItem(room);
  return json(200, { room: projectBlindRoomView(room), ok: true, summary: repair.auditSummary });
};
