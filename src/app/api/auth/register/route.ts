import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  mapCognitoErrorToSafeMessage,
  registerUserInCognito,
} from "@/lib/auth/cognito";
import { CSRF_COOKIE_NAME } from "@/lib/auth/session";
import { verifyMutatingRequestSecurity } from "@/lib/auth/security";
import { signupFormSchema } from "@/lib/validation/schemas";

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

  const parsed = signupFormSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "Check your registration details.",
      },
      { status: 400 }
    );
  }

  try {
    const result = await registerUserInCognito({
      email: parsed.data.email,
      password: parsed.data.password,
      fullName: parsed.data.fullName,
    });

    return NextResponse.json({
      ok: true,
      requiresVerification: !result.userConfirmed,
      destination: result.codeDeliveryDestination,
    });
  } catch (err) {
    const mapped = mapCognitoErrorToSafeMessage(err);
    return NextResponse.json(
      { code: mapped.code, message: mapped.message },
      { status: mapped.status }
    );
  }
}
