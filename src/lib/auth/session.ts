import { createRemoteJWKSet, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { getServerAuthConfig } from "@/lib/aws/config";
import {
  CSRF_COOKIE_NAME,
  OAUTH_PKCE_COOKIE_NAME,
  REMEMBER_ME_SECONDS,
  SESSION_COOKIE_NAME,
  STANDARD_SESSION_SECONDS,
  TEMP_PROFILE_COOKIE_NAME,
  decryptWebCryptoPayload,
  encryptWebCryptoPayload,
  unsealSessionTokenEdge,
  type AuthenticatedSession,
} from "@/lib/auth/edge-session";
import type {
  TravelPreferencesRecord,
  UserProfileRecord,
} from "@/types/account";

export {
  CSRF_COOKIE_NAME,
  OAUTH_PKCE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  TEMP_PROFILE_COOKIE_NAME,
  type AuthenticatedSession,
};

export interface PublicUserSession {
  sub: string;
  email: string;
  name: string;
  emailVerified: boolean;
  onboardingCompleted: boolean;
}

export interface TemporarySessionAccountState {
  ownerSub: string;
  profile?: UserProfileRecord;
  preferences?: TravelPreferencesRecord;
}

/**
 * Verifies a Cognito ID token against the pool's official JWKS endpoint.
 * Extracts `cognito:username` alongside `sub` so `REFRESH_TOKEN_AUTH` `SECRET_HASH`
 * works for both native email accounts and federated Google accounts.
 */
export async function verifyCognitoIdToken(idToken: string): Promise<{
  sub: string;
  cognitoUsername: string;
  email: string;
  name: string;
  emailVerified: boolean;
}> {
  const config = getServerAuthConfig();
  if (!config.isEmailAuthReady || !config.issuer) {
    throw new Error("Cognito User Pool is not configured.");
  }

  const jwks = createRemoteJWKSet(
    new URL(`${config.issuer}/.well-known/jwks.json`)
  );

  const { payload } = await jwtVerify(idToken, jwks, {
    issuer: config.issuer,
    audience: config.clientId,
  });

  if (payload.token_use && payload.token_use !== "id") {
    throw new Error("Expected a Cognito ID token.");
  }

  const sub = typeof payload.sub === "string" ? payload.sub : "";
  if (!sub) {
    throw new Error("Cognito token missing subject identifier (sub).");
  }

  const rawCognitoUsername = payload["cognito:username"];
  const cognitoUsername =
    typeof rawCognitoUsername === "string" && rawCognitoUsername.trim()
      ? rawCognitoUsername.trim()
      : sub;

  const email = typeof payload.email === "string" ? payload.email : "";
  const givenName =
    typeof payload.given_name === "string" ? payload.given_name.trim() : "";
  const familyName =
    typeof payload.family_name === "string" ? payload.family_name.trim() : "";
  const combinedGoogleName = [givenName, familyName].filter(Boolean).join(" ");

  const name =
    typeof payload.name === "string" && payload.name.trim()
      ? payload.name.trim()
      : combinedGoogleName || email.split("@")[0] || "Traveller";

  const emailVerified = Boolean(payload.email_verified);

  return { sub, cognitoUsername, email, name, emailVerified };
}

/**
 * Encrypts session claims + Cognito tokens into an AES-256-GCM authenticated token.
 */
export async function sealSessionToken(
  session: Omit<AuthenticatedSession, "expiresAtEpochSeconds">
): Promise<{ token: string; maxAgeSeconds: number }> {
  const config = getServerAuthConfig();
  if (!config.sessionSecret || config.sessionSecret.length < 32) {
    throw new Error("AUTH_SESSION_SECRET must be at least 32 characters.");
  }

  const maxAgeSeconds = session.rememberMe
    ? REMEMBER_ME_SECONDS
    : STANDARD_SESSION_SECONDS;

  const { token } = await encryptWebCryptoPayload(
    {
      sub: session.sub,
      cognitoUsername: session.cognitoUsername,
      email: session.email,
      name: session.name,
      emailVerified: session.emailVerified,
      onboardingCompleted: session.onboardingCompleted,
      rememberMe: session.rememberMe,
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
    },
    config.sessionSecret,
    maxAgeSeconds
  );

  return { token, maxAgeSeconds };
}

/**
 * Decrypts and validates an AES-256-GCM session token.
 */
export async function unsealSessionToken(
  token: string | undefined,
  secretOverride?: string
): Promise<AuthenticatedSession | null> {
  return unsealSessionTokenEdge(token, secretOverride);
}

/**
 * Sets the encrypted HTTP-only session cookie on the Next.js response cookie store.
 */
export async function setServerSessionCookie(
  session: Omit<AuthenticatedSession, "expiresAtEpochSeconds">
): Promise<void> {
  const { token, maxAgeSeconds } = await sealSessionToken(session);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: maxAgeSeconds,
  });
}

/**
 * Clears the session cookie on logout.
 */
export async function clearServerSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

/**
 * Reads the current authenticated server session (never exposes raw tokens to client props).
 */
export async function getServerSession(): Promise<AuthenticatedSession | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return unsealSessionTokenEdge(raw);
}

export function toPublicUserSession(
  session: AuthenticatedSession
): PublicUserSession {
  return {
    sub: session.sub,
    email: session.email,
    name: session.name,
    emailVerified: session.emailVerified,
    onboardingCompleted: session.onboardingCompleted,
  };
}

/**
 * Reads temporary encrypted session-scoped onboarding/profile state when DynamoDB
 * is not configured yet. Enforces strict `ownerSub` matching to prevent cross-user leakage.
 */
export async function getTemporarySessionAccountState(
  ownerSub: string
): Promise<TemporarySessionAccountState | null> {
  if (!ownerSub) return null;
  const config = getServerAuthConfig();
  if (!config.sessionSecret || config.sessionSecret.length < 32) return null;

  const cookieStore = await cookies();
  const raw = cookieStore.get(TEMP_PROFILE_COOKIE_NAME)?.value;
  if (!raw) return null;

  const payload = await decryptWebCryptoPayload(raw, config.sessionSecret);
  if (!payload || payload.ownerSub !== ownerSub) {
    return null;
  }

  return {
    ownerSub,
    profile: payload.profile as UserProfileRecord | undefined,
    preferences: payload.preferences as TravelPreferencesRecord | undefined,
  };
}

/**
 * Stores temporary encrypted session-scoped onboarding/profile state in an HTTP-only cookie
 * when DynamoDB is unavailable. Never writes to demo storage and never exposes secrets.
 */
export async function setTemporarySessionAccountState(
  ownerSub: string,
  updates: {
    profile?: UserProfileRecord;
    preferences?: TravelPreferencesRecord;
  }
): Promise<TemporarySessionAccountState> {
  const config = getServerAuthConfig();
  if (!config.sessionSecret || config.sessionSecret.length < 32) {
    throw new Error("AUTH_SESSION_SECRET must be at least 32 characters.");
  }

  const existing = await getTemporarySessionAccountState(ownerSub);
  const merged: TemporarySessionAccountState = {
    ownerSub,
    profile: updates.profile ?? existing?.profile,
    preferences: updates.preferences ?? existing?.preferences,
  };

  const { token } = await encryptWebCryptoPayload(
    {
      ownerSub: merged.ownerSub,
      profile: merged.profile,
      preferences: merged.preferences,
    },
    config.sessionSecret,
    REMEMBER_ME_SECONDS
  );

  const cookieStore = await cookies();
  cookieStore.set(TEMP_PROFILE_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: REMEMBER_ME_SECONDS,
  });

  return merged;
}

/**
 * Encrypts short-lived OAuth PKCE & state cookie for `/api/auth/callback/cognito`.
 */
export async function sealOAuthStateCookie(payload: {
  state: string;
  codeVerifier: string;
  nextPath: string;
  rememberMe: boolean;
}): Promise<string> {
  const config = getServerAuthConfig();
  const { token } = await encryptWebCryptoPayload(
    payload,
    config.sessionSecret,
    600
  );
  return token;
}

export async function unsealOAuthStateCookie(
  rawCookie: string | undefined
): Promise<{
  state: string;
  codeVerifier: string;
  nextPath: string;
  rememberMe: boolean;
} | null> {
  if (!rawCookie) return null;
  const config = getServerAuthConfig();
  if (!config.sessionSecret || config.sessionSecret.length < 32) return null;

  const payload = await decryptWebCryptoPayload(rawCookie, config.sessionSecret);
  if (
    !payload ||
    typeof payload.state !== "string" ||
    typeof payload.codeVerifier !== "string"
  ) {
    return null;
  }

  return {
    state: payload.state,
    codeVerifier: payload.codeVerifier,
    nextPath:
      typeof payload.nextPath === "string" ? payload.nextPath : "/dashboard",
    rememberMe: Boolean(payload.rememberMe),
  };
}
