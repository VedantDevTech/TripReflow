import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getAuthCookieAttributes } from "@/lib/auth/edge-session";
import { CSRF_COOKIE_NAME } from "@/lib/auth/session";
import { generateCsrfToken } from "@/lib/auth/security";
import { getServerIntegrationReadiness } from "@/lib/aws/config";

export async function GET() {
  const cookieStore = await cookies();
  let token = cookieStore.get(CSRF_COOKIE_NAME)?.value;
  let needsSetCookie = false;

  if (!token) {
    token = generateCsrfToken();
    needsSetCookie = true;
  }

  const response = NextResponse.json(
    {
      csrfToken: token,
      readiness: getServerIntegrationReadiness(),
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );

  if (needsSetCookie) {
    response.cookies.set(
      CSRF_COOKIE_NAME,
      token,
      getAuthCookieAttributes(60 * 60 * 6)
    );
  }

  return response;
}
