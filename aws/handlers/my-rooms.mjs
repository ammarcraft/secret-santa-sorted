import { requireCognitoUser } from "./auth.mjs";
import { json, queryUserRooms, withErrorHandling } from "./lib/dynamo.mjs";

export const handler = withErrorHandling("MyRooms", async (event) => {
  const user = await requireCognitoUser(event);
  const rooms = await queryUserRooms(user.sub);
  return json(200, { rooms });
});
