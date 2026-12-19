import { CognitoJwtVerifier } from "aws-jwt-verify";
import { HttpError } from "./lib/dynamo.mjs";

let cachedVerifier = null;
let cachedKey = "";

function getVerifier(customVerifier) {
  if (customVerifier) return customVerifier;
  const userPoolId = process.env.COGNITO_USER_POOL_ID;
  const clientId = process.env.COGNITO_CLIENT_ID;
  if (!userPoolId || !clientId) {
    throw new HttpError(
      500,
      "Cognito environment variables are not configured on the server."
    );
  }
  const key = `${userPoolId}:${clientId}`;
  if (!cachedVerifier || cachedKey !== key) {
    cachedVerifier = CognitoJwtVerifier.create({
      userPoolId,
      tokenUse: "id",
      clientId,
    });
    cachedKey = key;
  }
  return cachedVerifier;
}

export function extractBearerToken(event) {
  const headers = event?.headers || {};
  const raw = headers.authorization ?? headers.Authorization;
  if (raw === undefined || raw === null || String(raw).trim() === "") {
    return null;
  }
  const str = String(raw).trim();
  const match = /^Bearer\s+(.+)$/i.exec(str);
  if (!match || !match[1]?.trim()) {
    throw new HttpError(401, "Malformed Authorization header. Expected Bearer token.");
  }
  return match[1].trim();
}

/**
 * Returns { sub, email } if a valid Cognito ID token is provided,
 * null when no Authorization header is present, or throws 401 on invalid/malformed token.
 */
export async function getOptionalCognitoUser(event, customVerifier) {
  const token = extractBearerToken(event);
  if (!token) return null;

  try {
    const verifier = getVerifier(customVerifier);
    const payload = await verifier.verify(token);
    if (!payload?.sub) {
      throw new HttpError(401, "Invalid Cognito token payload.");
    }
    return {
      sub: String(payload.sub),
      email: payload.email ? String(payload.email) : undefined,
    };
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(401, "Invalid or expired Cognito session.");
  }
}

export async function requireCognitoUser(event, customVerifier) {
  const user = await getOptionalCognitoUser(event, customVerifier);
  if (!user) {
    throw new HttpError(401, "Sign in with Cognito to perform this action.");
  }
  return user;
}

export async function assertOrganizerAuthorized(event, room, customVerifier) {
  if (!room?.organizerProtected) {
    return getOptionalCognitoUser(event, customVerifier).catch(() => null);
  }
  const user = await requireCognitoUser(event, customVerifier);
  if (user.sub !== room.ownerSub) {
    throw new HttpError(
      403,
      "Only the room organizer (Cognito owner) can perform this action."
    );
  }
  return user;
}
