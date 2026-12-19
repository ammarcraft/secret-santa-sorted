import { getOptionalCognitoUser } from "./auth.mjs";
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
  const user = await getOptionalCognitoUser(event);
  return json(200, projectBlindRoomView(room, user?.sub ?? null));
});
