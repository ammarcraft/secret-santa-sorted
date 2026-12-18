import { getRoomItem, json, projectBlindRoomView } from "./lib/dynamo.mjs";

export const handler = async (event) => {
  const code = event.pathParameters?.code;
  const room = await getRoomItem(code);
  if (!room) return json(404, { error: "Room not found" });
  return json(200, projectBlindRoomView(room));
};
