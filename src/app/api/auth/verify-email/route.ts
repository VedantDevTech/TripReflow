import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  confirmCognitoEmailCode,
  mapCognitoErrorToSafeMessage,
  resendCognitoVerificationCode,
} from "@/lib/auth/cognito";
import { CSRF_COOKIE_NAME } from "@/lib/auth/session";
import { verifyMutatingRequestSecurity } from "@/lib/auth/security";
import { verifyEmailCodeSchema } from "@/lib/validation/schemas";
import { z } from "zod";

const resendSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  action: z.literal("resend"),
});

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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { code: "INVALID_JSON", message: "Invalid request payload." },
      { status: 400 }
    );
  }

  const resendCheck = resendSchema.safeParse(body);
  if (resendCheck.success) {
    try {
      const res = await resendCognitoVerificationCode({
        email: resendCheck.data.email,
      });
      return NextResponse.json({
        ok: true,
        destination: res.destination,
        message: "A fresh verification code has been sent.",
      });
    } catch (err) {
      const mapped = mapCognitoErrorToSafeMessage(err);
      return NextResponse.json(
        { code: mapped.code, message: mapped.message },
        { status: mapped.status }
      );
    }
  }

  const parsed = verifyEmailCodeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "Enter a valid 6-digit code.",
      },
      { status: 400 }
    );
  }

  try {
    await confirmCognitoEmailCode({
      email: parsed.data.email,
      code: parsed.data.code,
    });
    return NextResponse.json({
      ok: true,
      message: "Email verified! You can now sign in.",
    });
  } catch (err) {
    const mapped = mapCognitoErrorToSafeMessage(err);
    return NextResponse.json(
      { code: mapped.code, message: mapped.message },
      { status: mapped.status }
    );
  }
}
