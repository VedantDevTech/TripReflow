/**
 * Validates that a redirect target is a safe internal application path
 * (blocks open-redirect attacks such as `//evil.com`, `https://evil.com`, `/\evil.com`).
 * Pure runtime-agnostic helper safe for Client, Server, and Edge Middleware.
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
