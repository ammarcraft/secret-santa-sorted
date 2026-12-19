import { describe, expect, it, vi } from "vitest";
import {
  assertOrganizerAuthorized,
  getOptionalCognitoUser,
  requireCognitoUser,
} from "../aws/handlers/auth.mjs";
import {
  HttpError,
  projectBlindRoomView,
} from "../aws/handlers/lib/dynamo.mjs";
import {
  decodeJwtPayload,
  getDisplayName,
  getInitialCreateRoomName,
  validateDisplayName,
  type CognitoSession,
} from "../src/lib/cognito";

const mockVerifier = {
  verify: async (token: string) => {
    if (token === "valid-owner") {
      return { sub: "sub_owner_1", email: "owner@example.com" };
    }
    if (token === "valid-other") {
      return { sub: "sub_other_2", email: "other@example.com" };
    }
    throw new Error("jwt expired");
  },
};

describe("Optional Cognito Auth & Organizer Ownership", () => {
  it("getOptionalCognitoUser returns null with no header, 401 on malformed/expired, and parses valid Bearer case-insensitively", async () => {
    // Missing header -> null
    await expect(getOptionalCognitoUser({ headers: {} }, mockVerifier)).resolves.toBeNull();

    // Malformed header -> 401
    await expect(
      getOptionalCognitoUser({ headers: { Authorization: "Basic abc" } }, mockVerifier)
    ).rejects.toMatchObject({ statusCode: 401 });

    await expect(
      getOptionalCognitoUser({ headers: { authorization: "Bearer   " } }, mockVerifier)
    ).rejects.toMatchObject({ statusCode: 401 });

    // Expired/invalid token -> 401
    await expect(
      getOptionalCognitoUser({ headers: { authorization: "Bearer expired" } }, mockVerifier)
    ).rejects.toMatchObject({ statusCode: 401 });

    // Valid lowercase header -> { sub, email }
    await expect(
      getOptionalCognitoUser({ headers: { authorization: "Bearer valid-owner" } }, mockVerifier)
    ).resolves.toEqual({ sub: "sub_owner_1", email: "owner@example.com" });

    // requireCognitoUser throws 401 when missing
    await expect(requireCognitoUser({ headers: {} }, mockVerifier)).rejects.toBeInstanceOf(
      HttpError
    );
  });

  it("enforces organizerProtected ownership (401 missing, 403 wrong sub, allowed matching sub) while keeping legacy rooms open", async () => {
    const protectedRoom = {
      code: "LOCK-1",
      organizerProtected: true,
      ownerSub: "sub_owner_1",
    };

    // Missing token -> 401
    await expect(
      assertOrganizerAuthorized({ headers: {} }, protectedRoom, mockVerifier)
    ).rejects.toMatchObject({ statusCode: 401 });

    // Wrong sub -> 403
    await expect(
      assertOrganizerAuthorized(
        { headers: { Authorization: "Bearer valid-other" } },
        protectedRoom,
        mockVerifier
      )
    ).rejects.toMatchObject({
      statusCode: 403,
      message: "Only the room organizer (Cognito owner) can perform this action.",
    });

    // Matching sub -> allowed
    await expect(
      assertOrganizerAuthorized(
        { headers: { authorization: "Bearer valid-owner" } },
        protectedRoom,
        mockVerifier
      )
    ).resolves.toEqual({ sub: "sub_owner_1", email: "owner@example.com" });

    // Legacy unprotected room (organizerProtected undefined or false) -> allowed without token
    await expect(
      assertOrganizerAuthorized(
        { headers: {} },
        { code: "LEGACY-1" },
        mockVerifier
      )
    ).resolves.toBeNull();
    await expect(
      assertOrganizerAuthorized(
        { headers: {} },
        { code: "OPEN-1", organizerProtected: false },
        mockVerifier
      )
    ).resolves.toBeNull();
  });

  it("strips ownerSub and ownerEmail from BlindRoomView and sets isOwner accurately", () => {
    const room = {
      code: "PROT-1",
      title: "Protected Circle",
      exchangeDate: "DEC 25",
      maxPlayers: 6,
      seatCapacity: 6,
      organizerProtected: true,
      ownerSub: "sub_owner_1",
      ownerEmail: "secret@example.com",
      budget: { preset: "campus", amountInr: 500, includeShippingBuffer: false },
      participants: [
        { id: "p1", name: "Aarav", isHost: true, status: "READY", wishlist: [] },
      ],
      exclusions: [],
      assignments: {},
      auditTimeline: [],
      guessByReceiver: {},
    };

    const guestView = projectBlindRoomView(room, null);
    expect(guestView.organizerProtected).toBe(true);
    expect(guestView.isOwner).toBe(false);
    const guestJson = JSON.stringify(guestView);
    expect(guestJson).not.toContain("ownerSub");
    expect(guestJson).not.toContain("ownerEmail");
    expect(guestJson).not.toContain("sub_owner_1");
    expect(guestJson).not.toContain("secret@example.com");

    const ownerView = projectBlindRoomView(room, "sub_owner_1");
    expect(ownerView.organizerProtected).toBe(true);
    expect(ownerView.isOwner).toBe(true);
    expect(JSON.stringify(ownerView)).not.toContain("sub_owner_1");
  });

  it("gates MyRoomsFunction behind Cognito auth and returns user rooms cleanly", async () => {
    vi.resetModules();

    vi.doMock("../aws/handlers/auth.mjs", () => ({
      requireCognitoUser: async (event: { headers?: Record<string, string> }) => {
        if (!event.headers?.authorization) {
          throw new HttpError(401, "Sign in with Cognito to perform this action.");
        }
        return { sub: "sub_owner_1", email: "owner@example.com" };
      },
    }));

    vi.doMock("../aws/handlers/lib/dynamo.mjs", async () => {
      const actual = await vi.importActual<typeof import("../aws/handlers/lib/dynamo.mjs")>(
        "../aws/handlers/lib/dynamo.mjs"
      );
      return {
        ...actual,
        withErrorHandling: (_name: string, fn: (e: unknown) => Promise<unknown>) => async (e: unknown) => {
          try {
            return await fn(e);
          } catch (err: unknown) {
            const status = err instanceof HttpError ? err.statusCode : 500;
            return actual.json(status, {
              error: err instanceof Error ? err.message : "err",
            });
          }
        },
        queryUserRooms: async (sub: string) =>
          sub === "sub_owner_1"
            ? [
                {
                  code: "PROT-1",
                  title: "Protected Circle",
                  maxPlayers: 8,
                  createdAt: "2026-12-20T00:00:00.000Z",
                },
              ]
            : [],
      };
    });

    const { handler } = await import("../aws/handlers/my-rooms.mjs");

    const unauth = await handler({ headers: {} });
    expect(unauth.statusCode).toBe(401);

    const authed = await handler({
      headers: { authorization: "Bearer valid-owner" },
    });
    expect(authed.statusCode).toBe(200);
    const parsed = JSON.parse(authed.body);
    expect(parsed.rooms).toHaveLength(1);
    expect(parsed.rooms[0].code).toBe("PROT-1");

    // Empty rooms state returns 200 with []
    vi.doMock("../aws/handlers/auth.mjs", () => ({
      requireCognitoUser: async () => ({ sub: "sub_empty", email: "empty@example.com" }),
    }));
    vi.resetModules();
    const { handler: emptyHandler } = await import("../aws/handlers/my-rooms.mjs");
    const emptyRes = await emptyHandler({
      headers: { authorization: "Bearer valid-empty" },
    });
    expect(emptyRes.statusCode).toBe(200);
    expect(JSON.parse(emptyRes.body).rooms).toEqual([]);

    vi.doUnmock("../aws/handlers/auth.mjs");
    vi.doUnmock("../aws/handlers/lib/dynamo.mjs");
  });

  it("validates Display Name, decodes JWT name claim, and resolves Create Room default name cleanly", () => {
    expect(validateDisplayName("  Maya Sharma  ")).toBe("Maya Sharma");
    expect(() => validateDisplayName("A")).toThrow();
    expect(() => validateDisplayName("x".repeat(41))).toThrow();

    const payloadJson = Buffer.from(
      JSON.stringify({ sub: "u1", email: "maya@campus.in", name: "Maya S", exp: 2000000000 })
    ).toString("base64url");
    const fakeJwt = `eyJhbGciOiJIUzI1NiJ9.${payloadJson}.sig`;
    const decoded = decodeJwtPayload(fakeJwt);
    expect(decoded.name).toBe("Maya S");
    expect(decoded.email).toBe("maya@campus.in");

    const sessionWithName: CognitoSession = {
      email: "maya@campus.in",
      name: "Maya S",
      sub: "u1",
      idToken: fakeJwt,
      accessToken: "acc",
      refreshToken: "ref",
      expiresAt: 2000000000000,
    };
    const sessionWithoutName: CognitoSession = {
      ...sessionWithName,
      name: undefined,
    };

    expect(getDisplayName(sessionWithName)).toBe("Maya S");
    expect(getDisplayName(sessionWithoutName)).toBe("maya");
    expect(getDisplayName(null)).toBe("");

    // Create Room name defaults: Display Name when signed in with name, "" when logged out or unset
    expect(getInitialCreateRoomName(sessionWithName)).toBe("Maya S");
    expect(getInitialCreateRoomName(sessionWithoutName)).toBe("");
    expect(getInitialCreateRoomName(null)).toBe("");
  });
});
