/**
 * Safe, Edge-compatible authentication diagnostics & cookie-size guardrails.
 *
 * SECURITY INVARIANT:
 * - Never logs secrets (`AUTH_SESSION_SECRET`, `COGNITO_CLIENT_SECRET`)
 * - Never logs raw cookies, session IDs, access/refresh/ID tokens, or user emails/names
 * - Reports ONLY non-sensitive metadata: byte lengths, runtime, boolean flags, and failure categories
 */

/** Strict ceiling for the primary `tripreflow_session` cookie (`name=value` bytes) */
export const MAX_SAFE_SESSION_COOKIE_BYTES = 2048;
/** Hard conservative ceiling well below browsers' 4096-byte RFC 6265 per-cookie limit (`name=value` bytes) */
export const MAX_SAFE_COOKIE_VALUE_BYTES = 3500;
/** RFC 6265 minimum guaranteed total cookie size (`name + value`) in modern browsers */
export const BROWSER_HARD_COOKIE_LIMIT_BYTES = 4096;

export type AuthFailureCategory =
  | "missing_cookie"
  | "missing_secret"
  | "secret_too_short"
  | "malformed_format"
  | "decrypt_failed"
  | "expired"
  | "missing_sub"
  | "cookie_oversized"
  | "vault_revoked"
  | "oauth_provider_denied"
  | "oauth_missing_params"
  | "oauth_state_mismatch"
  | "oauth_exchange_failed"
  | "oauth_not_configured"
  | "temp_profile_oversized";

export type SecretLengthBucket = "0" | "<32" | ">=32";

export interface AuthDiagnosticEvent {
  event: string;
  runtime: "edge" | "node";
  level?: "info" | "warn";
  cookieName?: string;
  cookiePresent?: boolean;
  cookieValueBytes?: number;
  headerEstimateBytes?: number;
  failureCategory?: AuthFailureCategory;
  secretConfigured?: boolean;
  secretLengthBucket?: SecretLengthBucket;
  storageBackend?: "dynamodb" | "encrypted_local_vault" | "cookie_only";
  onboardingCompleted?: boolean;
  tokenVaultStored?: boolean;
  destination?: string;
}

export function utf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).byteLength;
}

export function classifySecretLength(secret: string): SecretLengthBucket {
  if (!secret) return "0";
  return secret.length < 32 ? "<32" : ">=32";
}

export function estimateSetCookieHeaderBytes(
  cookieName: string,
  cookieValue: string,
  options?: { secure?: boolean; maxAgeSeconds?: number }
): number {
  const attrs = [
    `${cookieName}=${cookieValue}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    ...(options?.secure ? ["Secure"] : []),
    ...(typeof options?.maxAgeSeconds === "number"
      ? [`Max-Age=${options.maxAgeSeconds}`]
      : []),
  ].join("; ");
  return utf8ByteLength(`Set-Cookie: ${attrs}`);
}

export function logAuthDiagnostic(payload: AuthDiagnosticEvent): void {
  const level = payload.level ?? "info";
  const record = {
    scope: "tripreflow.auth",
    ts: new Date().toISOString(),
    ...payload,
  };
  // Single-line structured JSON for clean PM2 / CloudWatch inspection
  const line = JSON.stringify(record);
  if (level === "warn") {
    console.warn(line);
  } else {
    console.info(line);
  }
}
