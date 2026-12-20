import crypto from "crypto";
import { validateSafeRedirectPath } from "@/lib/auth/redirect";

export { validateSafeRedirectPath };

/**
 * Generates OAuth 2.0 PKCE (`S256`) verifier, challenge, and state parameters.
 */
export function generateOAuthPkceParameters(): {
  state: string;
  codeVerifier: string;
  codeChallenge: string;
} {
  const state = crypto.randomBytes(24).toString("base64url");
  const codeVerifier = crypto.randomBytes(32).toString("base64url");
  const codeChallenge = crypto
    .createHash("sha256")
    .update(codeVerifier)
    .digest("base64url");

  return { state, codeVerifier, codeChallenge };
}

/**
 * Constant-time string comparison to prevent timing side-channels on state/CSRF checks.
 */
export function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Computes Amazon Cognito SECRET_HASH when an App Client Secret is configured.
 */
export function computeCognitoSecretHash(
  username: string,
  clientId: string,
  clientSecret?: string
): string | undefined {
  if (!clientSecret) return undefined;
  return crypto
    .createHmac("sha256", clientSecret)
    .update(`${username}${clientId}`)
    .digest("base64");
}

/**
 * Generates a cryptographic CSRF token for double-submit cookie verification.
 */
export function generateCsrfToken(): string {
  return crypto.randomBytes(24).toString("base64url");
}

/**
 * Verifies same-origin `Origin` header AND double-submit CSRF token on mutating auth requests.
 */
export function verifyMutatingRequestSecurity(params: {
  request: Request;
  csrfCookieValue: string | undefined;
  csrfHeaderValue: string | null;
}): { ok: boolean; reason?: string } {
  const { request, csrfCookieValue, csrfHeaderValue } = params;

  const origin = request.headers.get("origin");
  const host = request.headers.get("host");

  if (origin && host) {
    try {
      const originUrl = new URL(origin);
      if (originUrl.host.toLowerCase() !== host.toLowerCase()) {
        return { ok: false, reason: "Cross-origin auth request rejected." };
      }
    } catch {
      return { ok: false, reason: "Malformed Origin header." };
    }
  }

  if (
    !csrfCookieValue ||
    !csrfHeaderValue ||
    !safeEqualStrings(csrfCookieValue, csrfHeaderValue)
  ) {
    return { ok: false, reason: "Invalid or missing security token (CSRF)." };
  }

  return { ok: true };
}
