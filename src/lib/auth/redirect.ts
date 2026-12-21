/**
 * Pure runtime-agnostic redirect & public origin validation helpers.
 * Safe for Client, Node.js Route Handlers, and Edge Middleware.
 */

const PRODUCTION_FALLBACK_ORIGIN = "https://tripreflow.vedantai.me";

/**
 * Validates that a redirect target is a safe internal application path
 * (blocks open-redirect attacks such as `//evil.com`, `https://evil.com`, `/\evil.com`).
 */
export function validateSafeRedirectPath(
  rawPath: string | null | undefined,
  fallback = "/dashboard"
): string {
  if (!rawPath || typeof rawPath !== "string") return fallback;
  const trimmed = rawPath.trim();
  if (!trimmed.startsWith("/")) return fallback;
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return fallback;
  if (/[\r\n\0]/.test(trimmed)) return fallback;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) return fallback;
  return trimmed;
}

/**
 * Returns true when a host or hostname points to loopback or internal PM2 binding (`:3001`).
 */
export function isLoopbackOrInternalHost(
  rawHost: string,
  options?: { treatPort3001AsInternal?: boolean }
): boolean {
  const cleaned = rawHost.trim().toLowerCase();
  if (!cleaned) return true;

  let hostname = cleaned;
  let port = "";

  if (cleaned.startsWith("[")) {
    const closeBracket = cleaned.indexOf("]");
    if (closeBracket === -1) return true;
    hostname = cleaned.slice(0, closeBracket + 1);
    port = cleaned.slice(closeBracket + 1).replace(/^:/, "");
  } else {
    const colonIdx = cleaned.indexOf(":");
    if (colonIdx !== -1) {
      hostname = cleaned.slice(0, colonIdx);
      port = cleaned.slice(colonIdx + 1);
    }
  }

  if (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "0.0.0.0" ||
    hostname === "[::1]" ||
    hostname === "::1" ||
    hostname.endsWith(".localhost")
  ) {
    return true;
  }

  if (options?.treatPort3001AsInternal && port === "3001") {
    return true;
  }

  return false;
}

function tryParsePublicOrigin(
  rawUrl: string | undefined,
  isProduction: boolean
): string | null {
  if (!rawUrl || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    if (
      isProduction &&
      isLoopbackOrInternalHost(parsed.host, { treatPort3001AsInternal: true })
    ) {
      return null;
    }
    if (isProduction && parsed.protocol !== "https:") {
      return `https://${parsed.host}`;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

function sanitizeHeaderToken(rawHeader: string | null): string {
  if (!rawHeader) return "";
  return (rawHeader.split(",")[0] ?? "").trim();
}

/**
 * Resolves the public-facing origin for redirects behind Nginx + PM2 (`127.0.0.1:3001`).
 *
 * Security & Proxy Guarantees:
 * - In `production`, NEVER returns `localhost`, `127.0.0.1`, `[::1]`, `0.0.0.0`, or `:3001`,
 *   even when PM2 listens on `http://127.0.0.1:3001` and `request.url` contains `127.0.0.1:3001`.
 * - Prevents arbitrary `Host` / `X-Forwarded-Host` header poisoning in production by only
 *   trusting the configured `NEXT_PUBLIC_APP_URL` host or the canonical `tripreflow.vedantai.me` host.
 */
export function resolveValidatedAppOrigin(
  request: Pick<Request, "url" | "headers">,
  options?: {
    nodeEnv?: string;
    configuredAppUrl?: string;
  }
): string {
  const env = options?.nodeEnv ?? process.env.NODE_ENV ?? "development";
  const isProduction = env === "production";

  const configuredOrigin = tryParsePublicOrigin(
    options?.configuredAppUrl ?? process.env.NEXT_PUBLIC_APP_URL,
    isProduction
  );

  if (isProduction) {
    if (configuredOrigin) {
      return configuredOrigin;
    }

    const forwardedHost = sanitizeHeaderToken(
      request.headers.get("x-forwarded-host")
    ).toLowerCase();
    const directHost = sanitizeHeaderToken(
      request.headers.get("host")
    ).toLowerCase();
    const candidateHost = forwardedHost || directHost;

    const allowedProdHosts = new Set<string>(["tripreflow.vedantai.me"]);
    if (
      candidateHost &&
      allowedProdHosts.has(candidateHost) &&
      !isLoopbackOrInternalHost(candidateHost, { treatPort3001AsInternal: true })
    ) {
      return `https://${candidateHost}`;
    }

    return PRODUCTION_FALLBACK_ORIGIN;
  }

  // Non-production (local development on :3001 or automated tests)
  if (configuredOrigin) {
    return configuredOrigin;
  }

  const forwardedProto = sanitizeHeaderToken(
    request.headers.get("x-forwarded-proto")
  ).toLowerCase();
  const forwardedHost = sanitizeHeaderToken(
    request.headers.get("x-forwarded-host")
  );
  if (
    forwardedHost &&
    /^[a-zA-Z0-9.-]+(?::[0-9]{1,5})?$/.test(forwardedHost)
  ) {
    const proto = forwardedProto === "https" ? "https" : "http";
    return `${proto}://${forwardedHost}`;
  }

  try {
    return new URL(request.url).origin;
  } catch {
    return "http://localhost:3001";
  }
}

/**
 * Builds an absolute URL guaranteed to use the validated public application origin
 * and a validated internal path.
 */
export function buildPublicAppUrl(
  request: Pick<Request, "url" | "headers">,
  internalPath: string,
  options?: {
    nodeEnv?: string;
    configuredAppUrl?: string;
  }
): URL {
  const safePath = validateSafeRedirectPath(internalPath, "/");
  const origin = resolveValidatedAppOrigin(request, options);
  return new URL(safePath, origin);
}
