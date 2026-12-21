export const SESSION_COOKIE_NAME = "tripreflow_session";
export const OAUTH_PKCE_COOKIE_NAME = "tripreflow_oauth_pkce";
export const CSRF_COOKIE_NAME = "tripreflow_csrf";
export const TEMP_PROFILE_COOKIE_NAME = "tripreflow_temp_profile";

export const REMEMBER_ME_SECONDS = 30 * 24 * 60 * 60; // 30 days
export const STANDARD_SESSION_SECONDS = 12 * 60 * 60; // 12 hours

export interface AuthenticatedSession {
  sub: string;
  cognitoUsername?: string;
  email: string;
  name: string;
  emailVerified: boolean;
  onboardingCompleted: boolean;
  rememberMe: boolean;
  accessToken?: string;
  refreshToken?: string;
  expiresAtEpochSeconds: number;
}

function bytesToBase64Url(bytes: Uint8Array): string {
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
 * Encrypts an arbitrary JSON payload with WebCrypto AES-256-GCM (96-bit random IV + 128-bit auth tag)
 * and binds `iat` + `exp` claims inside the authenticated ciphertext.
 */
export async function encryptWebCryptoPayload(
  claims: Record<string, unknown>,
  secret: string,
  ttlSeconds: number
): Promise<{ token: string; expiresAtEpochSeconds: number }> {
  if (!secret || secret.length < 32) {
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
  const key = await deriveAesGcmKey(secret, ["encrypt"]);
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
 * Decrypts and verifies an AES-256-GCM token produced by `encryptWebCryptoPayload`,
 * enforcing cryptographic tag integrity and `exp` expiration in both Edge and Node runtimes.
 */
export async function decryptWebCryptoPayload(
  token: string | undefined,
  secret: string
): Promise<Record<string, unknown> | null> {
  if (!token || !secret || secret.length < 32) return null;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "tr1" || !parts[1] || !parts[2]) {
    return null;
  }

  try {
    const iv = base64UrlToBytes(parts[1]);
    const ciphertext = base64UrlToBytes(parts[2]);
    if (iv.byteLength !== 12 || ciphertext.byteLength < 17) return null;

    const key = await deriveAesGcmKey(secret, ["decrypt"]);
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
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

/**
 * Decrypts and validates an authenticated TripReflow session cookie in Edge Middleware or Node Server.
 */
export async function unsealSessionTokenEdge(
  token: string | undefined,
  secretOverride?: string
): Promise<AuthenticatedSession | null> {
  const secret = secretOverride ?? process.env.AUTH_SESSION_SECRET?.trim() ?? "";
  const payload = await decryptWebCryptoPayload(token, secret);
  if (!payload || typeof payload.sub !== "string" || !payload.sub) return null;

  return {
    sub: payload.sub,
    cognitoUsername:
      typeof payload.cognitoUsername === "string"
        ? payload.cognitoUsername
        : undefined,
    email: typeof payload.email === "string" ? payload.email : "",
    name: typeof payload.name === "string" ? payload.name : "Traveller",
    emailVerified: Boolean(payload.emailVerified),
    onboardingCompleted: Boolean(payload.onboardingCompleted),
    rememberMe: Boolean(payload.rememberMe),
    accessToken:
      typeof payload.accessToken === "string" ? payload.accessToken : undefined,
    refreshToken:
      typeof payload.refreshToken === "string" ? payload.refreshToken : undefined,
    expiresAtEpochSeconds: typeof payload.exp === "number" ? payload.exp : 0,
  };
}
