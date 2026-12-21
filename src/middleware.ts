import { NextResponse, type NextRequest } from "next/server";
import {
  SESSION_COOKIE_NAME,
  unsealSessionTokenEdge,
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
  const session = await unsealSessionTokenEdge(rawSession);

  if (!session) {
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
