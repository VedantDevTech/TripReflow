import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  completeCognitoPasswordReset,
  mapCognitoErrorToSafeMessage,
  startCognitoForgotPassword,
} from "@/lib/auth/cognito";
import { CSRF_COOKIE_NAME } from "@/lib/auth/session";
import { verifyMutatingRequestSecurity } from "@/lib/auth/security";
import {
  forgotPasswordSchema,
  resetPasswordConfirmSchema,
} from "@/lib/validation/schemas";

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

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { code: "INVALID_JSON", message: "Invalid request payload." },
      { status: 400 }
    );
  }

  if (body.action === "confirm_reset") {
    const parsedReset = resetPasswordConfirmSchema.safeParse(body);
    if (!parsedReset.success) {
      return NextResponse.json(
        {
          code: "VALIDATION_ERROR",
          message:
            parsedReset.error.issues[0]?.message ?? "Check your reset details.",
        },
        { status: 400 }
      );
    }

    try {
      await completeCognitoPasswordReset({
        email: parsedReset.data.email,
        code: parsedReset.data.code,
        newPassword: parsedReset.data.newPassword,
      });
      return NextResponse.json({
        ok: true,
        message: "Your password has been updated. You can sign in now.",
      });
    } catch (err) {
      const mapped = mapCognitoErrorToSafeMessage(err);
      return NextResponse.json(
        { code: mapped.code, message: mapped.message },
        { status: mapped.status }
      );
    }
  }

  const parsedRequest = forgotPasswordSchema.safeParse(body);
  if (!parsedRequest.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message:
          parsedRequest.error.issues[0]?.message ?? "Enter a valid email address.",
      },
      { status: 400 }
    );
  }

  try {
    const res = await startCognitoForgotPassword({
      email: parsedRequest.data.email,
    });
    return NextResponse.json({
      ok: true,
      destination: res.destination,
      message: "If an account exists for that email, a 6-digit reset code has been sent.",
    });
  } catch (err) {
    const mapped = mapCognitoErrorToSafeMessage(err);
    return NextResponse.json(
      { code: mapped.code, message: mapped.message },
      { status: mapped.status }
    );
  }
}
