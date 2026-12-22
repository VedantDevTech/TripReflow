import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  authenticateWithCognitoPassword,
  mapCognitoErrorToSafeMessage,
} from "@/lib/auth/cognito";
import { logAuthDiagnostic } from "@/lib/auth/diagnostics";
import {
  CSRF_COOKIE_NAME,
  applySessionCookieToResponse,
  createServerSession,
  getTemporarySessionAccountState,
  verifyCognitoIdToken,
} from "@/lib/auth/session";
import {
  validateSafeRedirectPath,
  verifyMutatingRequestSecurity,
} from "@/lib/auth/security";
import { dynamoTravelRepository } from "@/lib/db/dynamodb-repository";
import { isDynamoUnavailableError } from "@/lib/db/errors";
import { loginFormSchema } from "@/lib/validation/schemas";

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

  const parsed = loginFormSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "Check your login details.",
      },
      { status: 400 }
    );
  }

  const requestedNext = validateSafeRedirectPath(
    typeof body.nextPath === "string" ? body.nextPath : null,
    "/dashboard"
  );

  try {
    const tokens = await authenticateWithCognitoPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });

    const verified = await verifyCognitoIdToken(tokens.idToken);

    let onboardingCompleted = false;
    let resolvedDisplayName = verified.name;

    let usedDynamo = false;
    if (dynamoTravelRepository.isConfigured) {
      try {
        const existingProfile = await dynamoTravelRepository.getUserProfile(
          verified.sub
        );
        usedDynamo = true;
        onboardingCompleted = Boolean(existingProfile?.onboardingCompleted);
        if (existingProfile?.preferredName) {
          resolvedDisplayName = existingProfile.preferredName;
        }
      } catch (dbErr) {
        if (!isDynamoUnavailableError(dbErr)) {
          throw dbErr;
        }
      }
    }

    if (!usedDynamo) {
      const tempState = await getTemporarySessionAccountState(verified.sub);
      if (tempState?.profile) {
        onboardingCompleted = Boolean(tempState.profile.onboardingCompleted);
        if (tempState.profile.preferredName) {
          resolvedDisplayName = tempState.profile.preferredName;
        }
      }
    }

    const createdSession = await createServerSession({
      sub: verified.sub,
      cognitoUsername: verified.cognitoUsername,
      email: verified.email,
      name: resolvedDisplayName,
      emailVerified: verified.emailVerified,
      onboardingCompleted,
      rememberMe: Boolean(parsed.data.rememberMe),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    });

    const redirectTo = onboardingCompleted ? requestedNext : "/onboarding";
    const response = NextResponse.json({
      ok: true,
      redirectTo,
    });
    applySessionCookieToResponse(response, createdSession);

    logAuthDiagnostic({
      event: "password_login_session_issued",
      runtime: "node",
      cookieName: "tripreflow_session",
      cookiePresent: true,
      cookieValueBytes: createdSession.cookieValueBytes,
      headerEstimateBytes: createdSession.headerEstimateBytes,
      storageBackend: createdSession.storageBackend,
      tokenVaultStored: createdSession.tokenVaultStored,
      onboardingCompleted,
      destination: redirectTo,
    });

    return response;
  } catch (err) {
    const mapped = mapCognitoErrorToSafeMessage(err);
    return NextResponse.json(
      { code: mapped.code, message: mapped.message },
      { status: mapped.status }
    );
  }
}
