import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { revokeCognitoAccessToken } from "@/lib/auth/cognito";
import { logAuthDiagnostic } from "@/lib/auth/diagnostics";
import {
  CSRF_COOKIE_NAME,
  clearSessionCookiesOnResponse,
  getServerSession,
} from "@/lib/auth/session";
import { revokeSessionTokens } from "@/lib/auth/token-vault";
import { verifyMutatingRequestSecurity } from "@/lib/auth/security";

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
  if (session?.accessToken) {
    await revokeCognitoAccessToken(session.accessToken);
  }

  if (session?.sid && session.sub) {
    await revokeSessionTokens({
      sid: session.sid,
      ownerSub: session.sub,
      expiresAtEpochSeconds: session.expiresAtEpochSeconds,
    });
  }

  const response = NextResponse.json({ ok: true, redirectTo: "/login" });
  clearSessionCookiesOnResponse(response);

  logAuthDiagnostic({
    event: "session_logged_out",
    runtime: "node",
    cookieName: "tripreflow_session",
    cookiePresent: false,
    destination: "/login",
  });

  return response;
}
