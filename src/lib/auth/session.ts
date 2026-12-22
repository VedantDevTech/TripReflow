import { createRemoteJWKSet, jwtVerify } from "jose";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { getServerAuthConfig } from "@/lib/aws/config";
import {
  MAX_SAFE_COOKIE_VALUE_BYTES,
  estimateSetCookieHeaderBytes,
  logAuthDiagnostic,
  utf8ByteLength,
} from "@/lib/auth/diagnostics";
import {
  CSRF_COOKIE_NAME,
  OAUTH_PKCE_COOKIE_NAME,
  REMEMBER_ME_SECONDS,
  SESSION_COOKIE_NAME,
  STANDARD_SESSION_SECONDS,
  TEMP_PROFILE_COOKIE_NAME,
  decryptWebCryptoPayload,
  encryptWebCryptoPayload,
  generateOpaqueSessionId,
  getAuthCookieAttributes,
  sealCompactSessionCookieValue,
  unsealSessionTokenEdge,
  unsealSessionTokenEdgeDetailed,
  type AuthenticatedSession,
} from "@/lib/auth/edge-session";
import {
  getSessionTokens,
  revokeSessionTokens,
  storeSessionTokens,
  type SessionVaultBackend,
} from "@/lib/auth/token-vault";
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

export interface CreatedServerSession {
  sid: string;
  token: string;
  maxAgeSeconds: number;
  cookieValueBytes: number;
  headerEstimateBytes: number;
  expiresAtEpochSeconds: number;
  storageBackend: SessionVaultBackend | "cookie_only";
  tokenVaultStored: boolean;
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
 * Creates a compact encrypted browser cookie (`tripreflow_session`, ~300–450 bytes)
 * containing an opaque `sid` and minimal identity claims ONLY.
 * Large Cognito access/refresh tokens are encrypted and stored strictly server-side
 * in `token-vault.ts` (DynamoDB when configured, encrypted local vault otherwise).
 */
export async function createServerSession(
  session: Omit<AuthenticatedSession, "expiresAtEpochSeconds">
): Promise<CreatedServerSession> {
  const config = getServerAuthConfig();
  if (!config.sessionSecret || config.sessionSecret.length < 32) {
    throw new Error("AUTH_SESSION_SECRET must be at least 32 characters.");
  }

  const sid = session.sid?.trim() || generateOpaqueSessionId();
  const maxAgeSeconds = session.rememberMe
    ? REMEMBER_ME_SECONDS
    : STANDARD_SESSION_SECONDS;

  let storageBackend: SessionVaultBackend | "cookie_only" = "cookie_only";
  let tokenVaultStored = false;

  if (session.accessToken || session.refreshToken) {
    const stored = await storeSessionTokens({
      sid,
      ownerSub: session.sub,
      cognitoUsername: session.cognitoUsername,
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
      ttlSeconds: maxAgeSeconds,
    });
    storageBackend = stored.backend;
    tokenVaultStored = stored.stored;
  }

  const { token, cookieValueBytes, expiresAtEpochSeconds } =
    await sealCompactSessionCookieValue({
      sid,
      sub: session.sub,
      cognitoUsername: session.cognitoUsername,
      email: session.email,
      name: session.name,
      emailVerified: session.emailVerified,
      onboardingCompleted: session.onboardingCompleted,
      rememberMe: session.rememberMe,
      secret: config.sessionSecret,
      ttlSeconds: maxAgeSeconds,
    });

  const secure = process.env.NODE_ENV === "production";
  const headerEstimateBytes = estimateSetCookieHeaderBytes(
    SESSION_COOKIE_NAME,
    token,
    { secure, maxAgeSeconds }
  );

  return {
    sid,
    token,
    maxAgeSeconds,
    cookieValueBytes,
    headerEstimateBytes,
    expiresAtEpochSeconds,
    storageBackend,
    tokenVaultStored,
  };
}

/**
 * Seals a compact session cookie (ZERO Cognito access/refresh tokens inside cookie value).
 * Preserved for direct unit testing & backwards compatibility.
 */
export async function sealSessionToken(
  session: Omit<AuthenticatedSession, "expiresAtEpochSeconds">
): Promise<{ token: string; maxAgeSeconds: number }> {
  const created = await createServerSession(session);
  return { token: created.token, maxAgeSeconds: created.maxAgeSeconds };
}

/**
 * Decrypts and validates a session cookie token (claims only; no vault hydration).
 */
export async function unsealSessionToken(
  token: string | undefined,
  secretOverride?: string
): Promise<AuthenticatedSession | null> {
  return unsealSessionTokenEdge(token, secretOverride);
}

/**
 * Attaches the compact HTTP-only session cookie directly to a `NextResponse`
 * (preferred over `cookies().set()` for OAuth `307` redirects behind Nginx).
 */
export function applySessionCookieToResponse(
  response: NextResponse,
  created: Pick<CreatedServerSession, "token" | "maxAgeSeconds">
): void {
  response.cookies.set(
    SESSION_COOKIE_NAME,
    created.token,
    getAuthCookieAttributes(created.maxAgeSeconds)
  );
}

/**
 * Clears session & temporary profile cookies directly on a `NextResponse`
 * using matching attributes (`Path=/`, `HttpOnly`, `SameSite=Lax`, `Secure`).
 */
export function clearSessionCookiesOnResponse(response: NextResponse): void {
  const clearAttrs = getAuthCookieAttributes(0);
  response.cookies.set(SESSION_COOKIE_NAME, "", clearAttrs);
  response.cookies.set(TEMP_PROFILE_COOKIE_NAME, "", clearAttrs);
}

/**
 * Sets the compact encrypted HTTP-only session cookie on the Next.js cookie store.
 */
export async function setServerSessionCookie(
  session: Omit<AuthenticatedSession, "expiresAtEpochSeconds">
): Promise<CreatedServerSession> {
  const created = await createServerSession(session);
  const cookieStore = await cookies();
  cookieStore.set(
    SESSION_COOKIE_NAME,
    created.token,
    getAuthCookieAttributes(created.maxAgeSeconds)
  );
  return created;
}

/**
 * Clears the session cookie and revokes server-side vault tokens on logout.
 */
export async function clearServerSessionCookie(
  session?: Pick<AuthenticatedSession, "sid" | "sub" | "expiresAtEpochSeconds"> | null
): Promise<void> {
  if (session?.sid && session.sub) {
    await revokeSessionTokens({
      sid: session.sid,
      ownerSub: session.sub,
      expiresAtEpochSeconds: session.expiresAtEpochSeconds,
    });
  }
  const cookieStore = await cookies();
  const clearAttrs = getAuthCookieAttributes(0);
  cookieStore.set(SESSION_COOKIE_NAME, "", clearAttrs);
  cookieStore.set(TEMP_PROFILE_COOKIE_NAME, "", clearAttrs);
}

/**
 * Reads & validates the current authenticated server session and hydrates
 * Cognito tokens strictly server-side from the encrypted token vault.
 * Returns `null` if missing, invalid, expired, or explicitly revoked via logout.
 */
export async function getServerSession(): Promise<AuthenticatedSession | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const result = await unsealSessionTokenEdgeDetailed(raw);

  if (!result.ok) {
    if (
      result.reason !== "missing_cookie" ||
      !result.secretConfigured ||
      result.secretLengthBucket === "<32"
    ) {
      logAuthDiagnostic({
        event: "node_session_rejected",
        runtime: "node",
        level: "warn",
        cookieName: SESSION_COOKIE_NAME,
        cookiePresent: Boolean(raw),
        cookieValueBytes: result.cookieValueBytes,
        failureCategory: result.reason,
        secretConfigured: result.secretConfigured,
        secretLengthBucket: result.secretLengthBucket,
      });
    }
    return null;
  }

  const session = result.session;
  if (session.sid) {
    const vaultLookup = await getSessionTokens({
      sid: session.sid,
      ownerSub: session.sub,
    });

    if (vaultLookup.status === "revoked") {
      logAuthDiagnostic({
        event: "node_session_rejected",
        runtime: "node",
        level: "warn",
        cookieName: SESSION_COOKIE_NAME,
        cookiePresent: true,
        cookieValueBytes: result.cookieValueBytes,
        failureCategory: "vault_revoked",
        storageBackend: vaultLookup.backend,
      });
      return null;
    }

    if (vaultLookup.status === "found") {
      return {
        ...session,
        cognitoUsername:
          vaultLookup.tokens.cognitoUsername || session.cognitoUsername,
        accessToken: vaultLookup.tokens.accessToken,
        refreshToken: vaultLookup.tokens.refreshToken,
      };
    }
  }

  return session;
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
 * Builds an encrypted HTTP-only temporary profile cookie token (strictly size-checked).
 */
export async function sealTemporarySessionAccountState(
  ownerSub: string,
  updates: {
    profile?: UserProfileRecord;
    preferences?: TravelPreferencesRecord;
  }
): Promise<{
  merged: TemporarySessionAccountState;
  token: string;
  cookieValueBytes: number;
  maxAgeSeconds: number;
}> {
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

  const nameValueBytes = utf8ByteLength(`${TEMP_PROFILE_COOKIE_NAME}=${token}`);
  const cookieValueBytes = utf8ByteLength(token);
  if (nameValueBytes > MAX_SAFE_COOKIE_VALUE_BYTES) {
    logAuthDiagnostic({
      event: "temp_profile_cookie_oversized",
      runtime: "node",
      level: "warn",
      cookieName: TEMP_PROFILE_COOKIE_NAME,
      cookiePresent: true,
      cookieValueBytes,
      failureCategory: "temp_profile_oversized",
    });
    throw new Error(
      `Temporary profile cookie name+value (${nameValueBytes} bytes) exceeded safe browser limit (${MAX_SAFE_COOKIE_VALUE_BYTES} bytes).`
    );
  }

  return {
    merged,
    token,
    cookieValueBytes,
    maxAgeSeconds: REMEMBER_ME_SECONDS,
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
  const sealed = await sealTemporarySessionAccountState(ownerSub, updates);
  const cookieStore = await cookies();
  cookieStore.set(
    TEMP_PROFILE_COOKIE_NAME,
    sealed.token,
    getAuthCookieAttributes(sealed.maxAgeSeconds)
  );
  return sealed.merged;
}

export function applyTempProfileCookieToResponse(
  response: NextResponse,
  sealed: { token: string; maxAgeSeconds: number }
): void {
  response.cookies.set(
    TEMP_PROFILE_COOKIE_NAME,
    sealed.token,
    getAuthCookieAttributes(sealed.maxAgeSeconds)
  );
}

/**
 * Encrypts short-lived OAuth PKCE & state cookie for `/api/auth/callback/cognito`,
 * clamping `nextPath` so oversized query strings can never bloat the cookie.
 */
export async function sealOAuthStateCookie(payload: {
  state: string;
  codeVerifier: string;
  nextPath: string;
  rememberMe: boolean;
}): Promise<string> {
  const config = getServerAuthConfig();
  const safeNextPath =
    payload.nextPath.length <= 256 ? payload.nextPath : "/dashboard";
  const { token } = await encryptWebCryptoPayload(
    {
      state: payload.state,
      codeVerifier: payload.codeVerifier,
      nextPath: safeNextPath,
      rememberMe: payload.rememberMe,
    },
    config.sessionSecret,
    600
  );
  const nameValueBytes = utf8ByteLength(`${OAUTH_PKCE_COOKIE_NAME}=${token}`);
  if (nameValueBytes > MAX_SAFE_COOKIE_VALUE_BYTES) {
    throw new Error(
      `OAuth PKCE cookie name+value (${nameValueBytes} bytes) exceeded safe browser limit.`
    );
  }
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
