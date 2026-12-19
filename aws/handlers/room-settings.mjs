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

export const handler = withErrorHandling("RoomSettings", async (event) => {
  const code = requireCode(event);
  const method = event.requestContext?.http?.method;
  const routeKey = event.routeKey || event.requestContext?.http?.path || "";
  const room = await getRoomItem(code);
  if (!room) return json(404, { error: "Room not found" });

  const user = await assertOrganizerAuthorized(event, room);
  const viewerSub = user?.sub ?? null;

  room.exclusions = room.exclusions || [];
  room.auditTimeline = room.auditTimeline || [];

  if (method === "PUT" && routeKey.includes("/budget")) {
    const body = parseBody(event);
    if (body.budget && typeof body.budget === "object") {
      room.budget = {
        preset: body.budget.preset || "custom",
        amountInr: Number(body.budget.amountInr) || 500,
        includeShippingBuffer: Boolean(body.budget.includeShippingBuffer),
      };
    }
    if (typeof body.title === "string" && body.title.trim()) {
      room.title = body.title.trim();
    }
    await putRoomItem(room);
    return json(200, projectBlindRoomView(room, viewerSub));
  }

  if (method === "POST" && routeKey.includes("/exclusions")) {
    const rule = parseBody(event);
    if (!rule.fromId || !rule.toId || rule.fromId === rule.toId) {
      return json(400, { error: "Valid distinct fromId and toId are required" });
    }
    const direction = rule.direction === "directed" ? "directed" : "mutual";
    const exists = room.exclusions.some(
      (e) =>
        (e.fromId === rule.fromId && e.toId === rule.toId) ||
        (direction === "mutual" && e.fromId === rule.toId && e.toId === rule.fromId)
    );
    if (!exists) {
      const nextRule = {
        id: uid("ex"),
        fromId: rule.fromId,
        toId: rule.toId,
        direction,
      };
      if (typeof rule.label === "string" && rule.label.trim()) {
        nextRule.label = rule.label.trim();
      }
      room.exclusions.push(nextRule);
      delete room.lastConflict;
      room.auditTimeline.unshift({
        id: uid("evt"),
        timestamp: new Date().toISOString(),
        type: "EXCLUSION_UPDATED",
        message: `Exclusion rule added (${nextRule.label || direction}).`,
      });
      await putRoomItem(room);
    }
    return json(200, projectBlindRoomView(room));
  }

  if (method === "DELETE" && routeKey.includes("/exclusions")) {
    const ruleId = event.pathParameters?.ruleId;
    if (!ruleId) return json(400, { error: "ruleId is required" });
    room.exclusions = room.exclusions.filter((e) => e.id !== ruleId);
    delete room.lastConflict;
    room.auditTimeline.unshift({
      id: uid("evt"),
      timestamp: new Date().toISOString(),
      type: "EXCLUSION_UPDATED",
      message: "Exclusion rule removed.",
    });
    await putRoomItem(room);
    return json(200, projectBlindRoomView(room, viewerSub));
  }

  return json(404, { error: "Route not supported" });
});
