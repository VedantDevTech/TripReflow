import { NextResponse, type NextRequest } from "next/server";
import { logAuthDiagnostic } from "@/lib/auth/diagnostics";
import {
  SESSION_COOKIE_NAME,
  unsealSessionTokenEdgeDetailed,
} from "@/lib/auth/edge-session";
import {
  buildPublicAppUrl,
  validateSafeRedirectPath,
} from "@/lib/auth/redirect";

const PROTECTED_WORKSPACE_PREFIXES = [
  "/dashboard",
  "/onboarding",
  "/plan",
  "/mission-planner",
  "/routes",
  "/live-journey",
  "/recovery",
  "/simulator",
  "/weather",
  "/assistant",
  "/journeys",
  "/documents",
  "/expenses",
  "/groups",
  "/community",
  "/notifications",
  "/settings",
  "/help",
];

function isProtectedWorkspacePath(pathname: string): boolean {
  return PROTECTED_WORKSPACE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (!isProtectedWorkspacePath(pathname)) {
    return NextResponse.next();
  }

  const rawSession = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const result = await unsealSessionTokenEdgeDetailed(rawSession);

  if (!result.ok) {
    // Emit safe diagnostics when a cookie was supplied OR secret config is missing/short
    if (
      result.reason !== "missing_cookie" ||
      !result.secretConfigured ||
      result.secretLengthBucket === "<32"
    ) {
      logAuthDiagnostic({
        event: "middleware_session_rejected",
        runtime: "edge",
        level: "warn",
        cookieName: SESSION_COOKIE_NAME,
        cookiePresent: Boolean(rawSession),
        cookieValueBytes: result.cookieValueBytes,
        failureCategory: result.reason,
        secretConfigured: result.secretConfigured,
        secretLengthBucket: result.secretLengthBucket,
        destination: pathname,
      });
    }

    const safeTarget = validateSafeRedirectPath(
      `${pathname}${search}`,
      "/dashboard"
    );
    const loginUrl = buildPublicAppUrl(request, "/login");
    loginUrl.searchParams.set("next", safeTarget);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/onboarding/:path*",
    "/plan/:path*",
    "/mission-planner/:path*",
    "/routes/:path*",
    "/live-journey/:path*",
    "/recovery/:path*",
    "/simulator/:path*",
    "/weather/:path*",
    "/assistant/:path*",
    "/journeys/:path*",
    "/documents/:path*",
    "/expenses/:path*",
    "/groups/:path*",
    "/community/:path*",
    "/notifications/:path*",
    "/settings/:path*",
    "/help/:path*",
  ],
};
