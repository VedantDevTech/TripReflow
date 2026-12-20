import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { revokeCognitoAccessToken } from "@/lib/auth/cognito";
import {
  CSRF_COOKIE_NAME,
  clearServerSessionCookie,
  getServerSession,
} from "@/lib/auth/session";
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

  await clearServerSessionCookie();
  return NextResponse.json({ ok: true, redirectTo: "/login" });
}
