import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { refreshCognitoTokens } from "@/lib/auth/cognito";
import {
  CSRF_COOKIE_NAME,
  clearServerSessionCookie,
  getServerSession,
  setServerSessionCookie,
  toPublicUserSession,
  verifyCognitoIdToken,
} from "@/lib/auth/session";
import { verifyMutatingRequestSecurity } from "@/lib/auth/security";

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json(
      { authenticated: false, user: null },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json(
    {
      authenticated: true,
      user: toPublicUserSession(session),
      expiresAtEpochSeconds: session.expiresAtEpochSeconds,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

/**
 * POST /api/auth/session — refreshes the encrypted HTTP-only session cookie
 * using the server-held Cognito refresh token (never exposed to browser JS).
 */
export async function POST(request: Request) {
  const cookieStore = await cookies();
  const security = verifyMutatingRequestSecurity({
    request,
    csrfCookieValue: cookieStore.get(CSRF_COOKIE_NAME)?.value,
    csrfHeaderValue: request.headers.get("x-csrf-token"),
  });

  if (!security.ok) {
    return NextResponse.json(
      { code: "CSRF_REJECTED", message: security.reason },
      { status: 403 }
    );
  }

  const session = await getServerSession();
  if (!session || !session.refreshToken) {
    return NextResponse.json(
      { code: "UNAUTHORIZED", message: "No refreshable session found." },
      { status: 401 }
    );
  }

  try {
    const refreshed = await refreshCognitoTokens({
      refreshToken: session.refreshToken,
      usernameForSecretHash: session.cognitoUsername || session.sub,
    });
    const verified = await verifyCognitoIdToken(refreshed.idToken);

    await setServerSessionCookie({
      sub: verified.sub,
      cognitoUsername: verified.cognitoUsername || session.cognitoUsername,
      email: verified.email || session.email,
      name: session.name || verified.name,
      emailVerified: verified.emailVerified,
      onboardingCompleted: session.onboardingCompleted,
      rememberMe: session.rememberMe,
      accessToken: refreshed.accessToken,
      refreshToken: session.refreshToken,
    });

    return NextResponse.json({
      ok: true,
      user: {
        sub: verified.sub,
        email: verified.email || session.email,
        name: verified.name || session.name,
        emailVerified: verified.emailVerified,
        onboardingCompleted: session.onboardingCompleted,
      },
    });
  } catch {
    await clearServerSessionCookie();
    return NextResponse.json(
      { code: "SESSION_EXPIRED", message: "Your session has expired. Please sign in again." },
      { status: 401 }
    );
  }
}
