import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { CSRF_COOKIE_NAME } from "@/lib/auth/session";
import { generateCsrfToken } from "@/lib/auth/security";
import { getServerIntegrationReadiness } from "@/lib/aws/config";

export async function GET() {
  const cookieStore = await cookies();
  let token = cookieStore.get(CSRF_COOKIE_NAME)?.value;

  if (!token) {
    token = generateCsrfToken();
    cookieStore.set(CSRF_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 6,
    });
  }

  return NextResponse.json(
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
}
