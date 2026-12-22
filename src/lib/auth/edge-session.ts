import {
  MAX_SAFE_SESSION_COOKIE_BYTES,
  classifySecretLength,
  utf8ByteLength,
  type AuthFailureCategory,
  type SecretLengthBucket,
} from "@/lib/auth/diagnostics";

export const SESSION_COOKIE_NAME = "tripreflow_session";
export const OAUTH_PKCE_COOKIE_NAME = "tripreflow_oauth_pkce";
export const CSRF_COOKIE_NAME = "tripreflow_csrf";
export const TEMP_PROFILE_COOKIE_NAME = "tripreflow_temp_profile";

export const REMEMBER_ME_SECONDS = 30 * 24 * 60 * 60; // 30 days
export const STANDARD_SESSION_SECONDS = 12 * 60 * 60; // 12 hours

const MAX_COOKIE_NAME_LEN = 64;
const MAX_COOKIE_EMAIL_LEN = 128;

export interface AuthenticatedSession {
  /** Opaque cryptographically random server-side session identifier */
  sid?: string;
  sub: string;
  cognitoUsername?: string;
  email: string;
  name: string;
  emailVerified: boolean;
  onboardingCompleted: boolean;
  rememberMe: boolean;
  /** Hydrated strictly server-side from the encrypted token vault; NEVER placed in cookies */
  accessToken?: string;
  /** Hydrated strictly server-side from the encrypted token vault; NEVER placed in cookies */
  refreshToken?: string;
  expiresAtEpochSeconds: number;
}

export type UnsealPayloadResult =
  | {
      ok: true;
      payload: Record<string, unknown>;
      cookieValueBytes: number;
    }
  | {
      ok: false;
      reason: AuthFailureCategory;
      cookieValueBytes: number;
      secretConfigured: boolean;
      secretLengthBucket: SecretLengthBucket;
    };

export type UnsealSessionResult =
  | {
      ok: true;
      session: AuthenticatedSession;
      cookieValueBytes: number;
    }
  | {
      ok: false;
      reason: AuthFailureCategory;
      cookieValueBytes: number;
      secretConfigured: boolean;
      secretLengthBucket: SecretLengthBucket;
    };

export function getAuthCookieAttributes(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

export function generateOpaqueSessionId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return bytesToBase64Url(bytes);
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(input: string): Uint8Array {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLength = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + "=".repeat(padLength);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function deriveAesGcmKey(
  secret: string,
  usages: KeyUsage[]
): Promise<CryptoKey> {
  const encoded = new TextEncoder().encode(secret);
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  return crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, usages);
}

/**
 * Computes a hex-encoded SHA-256 digest (Edge + Node safe) for indexing opaque session IDs.
 */
export async function sha256HexEdge(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  const view = new Uint8Array(digest);
  let hex = "";
  for (let i = 0; i < view.length; i++) {
    hex += (view[i] ?? 0).toString(16).padStart(2, "0");
  }
  return hex;
}

/**
 * Encrypts an arbitrary JSON payload with WebCrypto AES-256-GCM (96-bit random IV + 128-bit auth tag)
 * and binds `iat` + `exp` claims inside the authenticated ciphertext.
 */
export async function encryptWebCryptoPayload(
  claims: Record<string, unknown>,
  secret: string,
  ttlSeconds: number
): Promise<{ token: string; expiresAtEpochSeconds: number }> {
  const trimmedSecret = secret.trim();
  if (!trimmedSecret || trimmedSecret.length < 32) {
    throw new Error("AUTH_SESSION_SECRET must be at least 32 characters.");
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  const expSeconds = nowSeconds + ttlSeconds;
  const envelope = {
    ...claims,
    iat: nowSeconds,
    exp: expSeconds,
  };

  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesGcmKey(trimmedSecret, ["encrypt"]);
  const plaintext = new TextEncoder().encode(JSON.stringify(envelope));
  const ciphertextBuffer = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    plaintext
  );

  const token = `tr1.${bytesToBase64Url(iv)}.${bytesToBase64Url(
    new Uint8Array(ciphertextBuffer)
  )}`;

  return { token, expiresAtEpochSeconds: expSeconds };
}

/**
 * Detailed WebCrypto AES-256-GCM decryption reporting structured failure categories
 * without exposing secret values or ciphertext contents.
 */
export async function decryptWebCryptoPayloadDetailed(
  token: string | undefined,
  secret: string
): Promise<UnsealPayloadResult> {
  const trimmedSecret = secret.trim();
  const secretConfigured = trimmedSecret.length > 0;
  const secretLengthBucket = classifySecretLength(trimmedSecret);

  if (!token) {
    return {
      ok: false,
      reason: "missing_cookie",
      cookieValueBytes: 0,
      secretConfigured,
      secretLengthBucket,
    };
  }

  const cookieValueBytes = utf8ByteLength(token);

  if (!trimmedSecret) {
    return {
      ok: false,
      reason: "missing_secret",
      cookieValueBytes,
      secretConfigured: false,
      secretLengthBucket: "0",
    };
  }

  if (trimmedSecret.length < 32) {
    return {
      ok: false,
      reason: "secret_too_short",
      cookieValueBytes,
      secretConfigured: true,
      secretLengthBucket,
    };
  }

  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "tr1" || !parts[1] || !parts[2]) {
    return {
      ok: false,
      reason: "malformed_format",
      cookieValueBytes,
      secretConfigured,
      secretLengthBucket,
    };
  }

  try {
    const iv = base64UrlToBytes(parts[1]);
    const ciphertext = base64UrlToBytes(parts[2]);
    if (iv.byteLength !== 12 || ciphertext.byteLength < 17) {
      return {
        ok: false,
        reason: "malformed_format",
        cookieValueBytes,
        secretConfigured,
        secretLengthBucket,
      };
    }

    const key = await deriveAesGcmKey(trimmedSecret, ["decrypt"]);
    const decryptedBuffer = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: iv as BufferSource },
      key,
      ciphertext as BufferSource
    );

    const parsed = JSON.parse(
      new TextDecoder().decode(decryptedBuffer)
    ) as Record<string, unknown>;

    const nowSeconds = Math.floor(Date.now() / 1000);
    if (typeof parsed.exp !== "number" || parsed.exp <= nowSeconds) {
      return {
        ok: false,
        reason: "expired",
        cookieValueBytes,
        secretConfigured,
        secretLengthBucket,
      };
    }

    return { ok: true, payload: parsed, cookieValueBytes };
  } catch {
    return {
      ok: false,
      reason: "decrypt_failed",
      cookieValueBytes,
      secretConfigured,
      secretLengthBucket,
    };
  }
}

/**
 * Decrypts and verifies an AES-256-GCM token produced by `encryptWebCryptoPayload`,
 * enforcing cryptographic tag integrity and `exp` expiration in both Edge and Node runtimes.
 */
export async function decryptWebCryptoPayload(
  token: string | undefined,
  secret: string
): Promise<Record<string, unknown> | null> {
  const result = await decryptWebCryptoPayloadDetailed(token, secret);
  return result.ok ? result.payload : null;
}

/**
 * Builds the strictly compact cookie claim payload (ZERO Cognito access/refresh/ID tokens).
 * Guarantees typical cookie value size stays ~300–450 bytes — far under the 4096-byte browser ceiling.
 */
export function buildCompactSessionClaims(params: {
  sid: string;
  sub: string;
  cognitoUsername?: string;
  email: string;
  name: string;
  emailVerified: boolean;
  onboardingCompleted: boolean;
  rememberMe: boolean;
}): Record<string, unknown> {
  const safeName = (params.name || "Traveller").trim().slice(0, MAX_COOKIE_NAME_LEN);
  const safeEmail = (params.email || "").trim().slice(0, MAX_COOKIE_EMAIL_LEN);
  const claims: Record<string, unknown> = {
    v: 2,
    sid: params.sid,
    sub: params.sub,
    em: safeEmail,
    nm: safeName,
    ev: params.emailVerified ? 1 : 0,
    ob: params.onboardingCompleted ? 1 : 0,
    rm: params.rememberMe ? 1 : 0,
  };
  if (params.cognitoUsername && params.cognitoUsername !== params.sub) {
    claims.un = params.cognitoUsername.trim().slice(0, 96);
  }
  return claims;
}

/**
 * Validates and encrypts compact session claims, enforcing `MAX_SAFE_SESSION_COOKIE_BYTES` (2048 bytes combined `name=value`).
 */
export async function sealCompactSessionCookieValue(params: {
  sid: string;
  sub: string;
  cognitoUsername?: string;
  email: string;
  name: string;
  emailVerified: boolean;
  onboardingCompleted: boolean;
  rememberMe: boolean;
  secret: string;
  ttlSeconds: number;
}): Promise<{ token: string; cookieValueBytes: number; nameValueBytes: number; expiresAtEpochSeconds: number }> {
  const claims = buildCompactSessionClaims(params);
  const { token, expiresAtEpochSeconds } = await encryptWebCryptoPayload(
    claims,
    params.secret,
    params.ttlSeconds
  );
  const cookieValueBytes = utf8ByteLength(token);
  const nameValueBytes = utf8ByteLength(`${SESSION_COOKIE_NAME}=${token}`);
  if (nameValueBytes > MAX_SAFE_SESSION_COOKIE_BYTES) {
    throw new Error(
      `Session cookie name+value (${nameValueBytes} bytes) exceeded safe 2KB ceiling (${MAX_SAFE_SESSION_COOKIE_BYTES} bytes).`
    );
  }
  return { token, cookieValueBytes, nameValueBytes, expiresAtEpochSeconds };
}

/**
 * Decrypts and validates a compact TripReflow session cookie in Edge Middleware or Node Server,
 * returning structured diagnostics on failure. Supports both v2 compact keys and legacy v1 keys.
 */
export async function unsealSessionTokenEdgeDetailed(
  token: string | undefined,
  secretOverride?: string
): Promise<UnsealSessionResult> {
  const secret = (secretOverride ?? process.env.AUTH_SESSION_SECRET ?? "").trim();
  const result = await decryptWebCryptoPayloadDetailed(token, secret);

  if (!result.ok) {
    return result;
  }

  const p = result.payload;
  const sub = typeof p.sub === "string" ? p.sub : "";
  if (!sub) {
    return {
      ok: false,
      reason: "missing_sub",
      cookieValueBytes: result.cookieValueBytes,
      secretConfigured: true,
      secretLengthBucket: classifySecretLength(secret),
    };
  }

  const isV2 = p.v === 2;
  const email =
    typeof p.em === "string"
      ? p.em
      : typeof p.email === "string"
        ? p.email
        : "";
  const name =
    typeof p.nm === "string"
      ? p.nm
      : typeof p.name === "string"
        ? p.name
        : "Traveller";
  const cognitoUsername =
    typeof p.un === "string"
      ? p.un
      : typeof p.cognitoUsername === "string"
        ? p.cognitoUsername
        : undefined;
  const emailVerified = isV2 ? p.ev === 1 : Boolean(p.emailVerified);
  const onboardingCompleted = isV2 ? p.ob === 1 : Boolean(p.onboardingCompleted);
  const rememberMe = isV2 ? p.rm === 1 : Boolean(p.rememberMe);
  const sid = typeof p.sid === "string" && p.sid ? p.sid : undefined;

  return {
    ok: true,
    cookieValueBytes: result.cookieValueBytes,
    session: {
      sid,
      sub,
      cognitoUsername,
      email,
      name,
      emailVerified,
      onboardingCompleted,
      rememberMe,
      // Explicitly never hydrate raw tokens from cookie payload
      expiresAtEpochSeconds: typeof p.exp === "number" ? p.exp : 0,
    },
  };
}

/**
 * Decrypts and validates an authenticated TripReflow session cookie in Edge Middleware or Node Server.
 */
export async function unsealSessionTokenEdge(
  token: string | undefined,
  secretOverride?: string
): Promise<AuthenticatedSession | null> {
  const result = await unsealSessionTokenEdgeDetailed(token, secretOverride);
  return result.ok ? result.session : null;
}
