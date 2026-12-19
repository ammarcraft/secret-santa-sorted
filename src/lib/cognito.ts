import {
  CognitoIdentityProviderClient,
  ConfirmSignUpCommand,
  GlobalSignOutCommand,
  InitiateAuthCommand,
  ResendConfirmationCodeCommand,
  SignUpCommand,
} from "@aws-sdk/client-cognito-identity-provider";

const USER_POOL_ID = process.env.NEXT_PUBLIC_COGNITO_USER_POOL_ID?.trim() || "";
const CLIENT_ID = process.env.NEXT_PUBLIC_COGNITO_CLIENT_ID?.trim() || "";
const REGION = process.env.NEXT_PUBLIC_AWS_REGION?.trim() || "ap-south-1";

const SESSION_STORAGE_KEY = "sss_cognito_session_v1";

export interface CognitoSession {
  email: string;
  sub: string;
  idToken: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // unix epoch ms
}

export function isCognitoConfigured(): boolean {
  return Boolean(USER_POOL_ID && CLIENT_ID);
}

let cachedClient: CognitoIdentityProviderClient | null = null;
function getClient(): CognitoIdentityProviderClient {
  if (!isCognitoConfigured()) {
    throw new Error("Cognito authentication is not configured.");
  }
  if (!cachedClient) {
    cachedClient = new CognitoIdentityProviderClient({ region: REGION });
  }
  return cachedClient;
}

const listeners = new Set<() => void>();
function emitAuthChange() {
  for (const l of listeners) l();
}

export function subscribeCognitoAuth(cb: () => void): () => void {
  listeners.add(cb);
  if (typeof window === "undefined") {
    return () => {
      listeners.delete(cb);
    };
  }
  const onStorage = (e: StorageEvent) => {
    if (e.key === SESSION_STORAGE_KEY) cb();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

function decodeJwtPayload(token: string): {
  sub?: string;
  email?: string;
  exp?: number;
} {
  try {
    const parts = token.split(".");
    if (parts.length < 2) return {};
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const jsonStr =
      typeof atob === "function"
        ? atob(padded)
        : Buffer.from(padded, "base64").toString("utf8");
    return JSON.parse(jsonStr) as { sub?: string; email?: string; exp?: number };
  } catch {
    return {};
  }
}

export function getStoredSession(): CognitoSession | null {
  if (typeof window === "undefined" || !isCognitoConfigured()) return null;
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CognitoSession;
    if (!parsed?.idToken || !parsed?.sub) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveSession(session: CognitoSession | null): void {
  if (typeof window === "undefined") return;
  try {
    if (session) {
      window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    } else {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
  emitAuthChange();
}

export async function signUp(
  email: string,
  password: string
): Promise<{ userConfirmed: boolean }> {
  const client = getClient();
  const cleanEmail = email.trim().toLowerCase();
  const res = await client.send(
    new SignUpCommand({
      ClientId: CLIENT_ID,
      Username: cleanEmail,
      Password: password,
      UserAttributes: [{ Name: "email", Value: cleanEmail }],
    })
  );
  return { userConfirmed: Boolean(res.UserConfirmed) };
}

export async function confirmSignUp(email: string, code: string): Promise<void> {
  const client = getClient();
  await client.send(
    new ConfirmSignUpCommand({
      ClientId: CLIENT_ID,
      Username: email.trim().toLowerCase(),
      ConfirmationCode: code.trim(),
    })
  );
}

export async function resendConfirmationCode(email: string): Promise<void> {
  const client = getClient();
  await client.send(
    new ResendConfirmationCodeCommand({
      ClientId: CLIENT_ID,
      Username: email.trim().toLowerCase(),
    })
  );
}

export async function signIn(
  email: string,
  password: string
): Promise<CognitoSession> {
  const client = getClient();
  const cleanEmail = email.trim().toLowerCase();
  const res = await client.send(
    new InitiateAuthCommand({
      ClientId: CLIENT_ID,
      AuthFlow: "USER_PASSWORD_AUTH",
      AuthParameters: {
        USERNAME: cleanEmail,
        PASSWORD: password,
      },
    })
  );

  const auth = res.AuthenticationResult;
  if (!auth?.IdToken || !auth?.AccessToken) {
    throw new Error("Sign-in did not return valid Cognito tokens.");
  }

  const payload = decodeJwtPayload(auth.IdToken);
  const expiresAt = payload.exp
    ? payload.exp * 1000
    : Date.now() + (auth.ExpiresIn ?? 3600) * 1000;

  const session: CognitoSession = {
    email: payload.email || cleanEmail,
    sub: payload.sub || "",
    idToken: auth.IdToken,
    accessToken: auth.AccessToken,
    refreshToken: auth.RefreshToken || "",
    expiresAt,
  };
  saveSession(session);
  return session;
}

export async function refreshSession(): Promise<CognitoSession | null> {
  const current = getStoredSession();
  if (!current?.refreshToken || !isCognitoConfigured()) {
    saveSession(null);
    return null;
  }

  try {
    const client = getClient();
    const res = await client.send(
      new InitiateAuthCommand({
        ClientId: CLIENT_ID,
        AuthFlow: "REFRESH_TOKEN_AUTH",
        AuthParameters: {
          REFRESH_TOKEN: current.refreshToken,
        },
      })
    );
    const auth = res.AuthenticationResult;
    if (!auth?.IdToken || !auth?.AccessToken) {
      saveSession(null);
      return null;
    }

    const payload = decodeJwtPayload(auth.IdToken);
    const next: CognitoSession = {
      email: payload.email || current.email,
      sub: payload.sub || current.sub,
      idToken: auth.IdToken,
      accessToken: auth.AccessToken,
      refreshToken: auth.RefreshToken || current.refreshToken,
      expiresAt: payload.exp
        ? payload.exp * 1000
        : Date.now() + (auth.ExpiresIn ?? 3600) * 1000,
    };
    saveSession(next);
    return next;
  } catch {
    saveSession(null);
    return null;
  }
}

export async function signOut(): Promise<void> {
  const current = getStoredSession();
  if (current?.accessToken && isCognitoConfigured()) {
    try {
      const client = getClient();
      await client.send(
        new GlobalSignOutCommand({
          AccessToken: current.accessToken,
        })
      );
    } catch {
      // Ignore network/expired errors when clearing local session
    }
  }
  saveSession(null);
}

export async function getValidIdToken(): Promise<string | null> {
  if (!isCognitoConfigured()) return null;
  const session = getStoredSession();
  if (!session) return null;

  // Refresh proactively if within 90s of expiry
  if (Date.now() >= session.expiresAt - 90_000) {
    const refreshed = await refreshSession();
    return refreshed?.idToken ?? null;
  }
  return session.idToken;
}

export async function getAuthHeader(): Promise<Record<string, string>> {
  const token = await getValidIdToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}
