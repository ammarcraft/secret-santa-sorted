import {
  getRoomItem,
  json,
  projectBlindRoomView,
  requireCode,
  withErrorHandling,
} from "./lib/dynamo.mjs";

export const handler = withErrorHandling("BlindRoomView", async (event) => {
  const code = requireCode(event);
  const room = await getRoomItem(code);
  if (!room) return json(404, { error: "Room not found" });
  return json(200, projectBlindRoomView(room));
});
