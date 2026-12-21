import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  CSRF_COOKIE_NAME,
  getServerSession,
  type AuthenticatedSession,
} from "@/lib/auth/session";
import { verifyMutatingRequestSecurity } from "@/lib/auth/security";
import {
  ConsentRequiredError,
  DatabaseNotConfiguredError,
  UnauthorizedOwnershipError,
  isDynamoUnavailableError,
} from "@/lib/db/errors";

export async function requireAuthenticatedApiSession(): Promise<
  | { ok: true; session: AuthenticatedSession }
  | { ok: false; response: NextResponse }
> {
  const session = await getServerSession();
  if (!session) {
    return {
      ok: false,
      response: NextResponse.json(
        { code: "UNAUTHENTICATED", message: "Sign in required." },
        { status: 401 }
      ),
    };
  }
  return { ok: true, session };
}

export async function requireMutatingAccountApiGuard(
  request: Request
): Promise<
  | { ok: true; session: AuthenticatedSession }
  | { ok: false; response: NextResponse }
> {
  const auth = await requireAuthenticatedApiSession();
  if (!auth.ok) return auth;

  const cookieStore = await cookies();
  const security = verifyMutatingRequestSecurity({
    request,
    csrfCookieValue: cookieStore.get(CSRF_COOKIE_NAME)?.value,
    csrfHeaderValue: request.headers.get("x-csrf-token"),
  });

  if (!security.ok) {
    return {
      ok: false,
      response: NextResponse.json(
        { code: "CSRF_REJECTED", message: security.reason },
        { status: 403 }
      ),
    };
  }

  return { ok: true, session: auth.session };
}

export function mapAccountRepositoryError(
  err: unknown,
  fallbackMessage = "Could not complete account operation right now."
): NextResponse {
  if (err instanceof ConsentRequiredError) {
    return NextResponse.json(
      { code: err.code, message: err.message },
      { status: 400 }
    );
  }
  if (err instanceof UnauthorizedOwnershipError) {
    return NextResponse.json(
      { code: err.code, message: err.message },
      { status: 403 }
    );
  }
  if (err instanceof DatabaseNotConfiguredError || isDynamoUnavailableError(err)) {
    return NextResponse.json(
      {
        code: "DATABASE_NOT_CONFIGURED",
        message:
          "Amazon DynamoDB is not configured in this environment yet. Private account records are never saved to demonstration storage.",
      },
      { status: 503 }
    );
  }
  return NextResponse.json(
    { code: "ACCOUNT_STORAGE_ERROR", message: fallbackMessage },
    { status: 500 }
  );
}
