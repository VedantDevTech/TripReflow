import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { refreshCognitoTokens } from "@/lib/auth/cognito";
import { logAuthDiagnostic } from "@/lib/auth/diagnostics";
import {
  CSRF_COOKIE_NAME,
  applySessionCookieToResponse,
  clearSessionCookiesOnResponse,
  createServerSession,
  getServerSession,
  toPublicUserSession,
  verifyCognitoIdToken,
} from "@/lib/auth/session";
import { revokeSessionTokens } from "@/lib/auth/token-vault";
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
 * POST /api/auth/session — refreshes the compact encrypted HTTP-only session cookie
 * using the server-vaulted Cognito refresh token (never exposed to browser JS or cookies).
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

    const createdSession = await createServerSession({
      sid: session.sid,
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

    const response = NextResponse.json({
      ok: true,
      user: {
        sub: verified.sub,
        email: verified.email || session.email,
        name: session.name || verified.name,
        emailVerified: verified.emailVerified,
        onboardingCompleted: session.onboardingCompleted,
      },
    });
    applySessionCookieToResponse(response, createdSession);

    logAuthDiagnostic({
      event: "session_refreshed",
      runtime: "node",
      cookieName: "tripreflow_session",
      cookiePresent: true,
      cookieValueBytes: createdSession.cookieValueBytes,
      headerEstimateBytes: createdSession.headerEstimateBytes,
      storageBackend: createdSession.storageBackend,
      tokenVaultStored: createdSession.tokenVaultStored,
    });

    return response;
  } catch {
    if (session.sid) {
      await revokeSessionTokens({
        sid: session.sid,
        ownerSub: session.sub,
        expiresAtEpochSeconds: session.expiresAtEpochSeconds,
      });
    }
    const response = NextResponse.json(
      {
        code: "SESSION_EXPIRED",
        message: "Your session has expired. Please sign in again.",
      },
      { status: 401 }
    );
    clearSessionCookiesOnResponse(response);
    return response;
  }
}
