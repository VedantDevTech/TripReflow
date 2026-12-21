import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { exchangeCognitoOAuthCode } from "@/lib/auth/cognito";
import {
  OAUTH_PKCE_COOKIE_NAME,
  getTemporarySessionAccountState,
  setServerSessionCookie,
  unsealOAuthStateCookie,
  verifyCognitoIdToken,
} from "@/lib/auth/session";
import {
  buildPublicAppUrl,
  safeEqualStrings,
  validateSafeRedirectPath,
} from "@/lib/auth/security";
import { dynamoTravelRepository } from "@/lib/db/dynamodb-repository";
import { isDynamoUnavailableError } from "@/lib/db/errors";

/**
 * Confirmed Amazon Cognito OAuth 2.0 Authorization Code + PKCE callback handler:
 * - Local:      http://localhost:3001/api/auth/callback/cognito
 * - Production: https://tripreflow.vedantai.me/api/auth/callback/cognito
 */
export async function GET(request: NextRequest) {
  const loginErrorRedirect = (code: string) => {
    const target = buildPublicAppUrl(request, "/login");
    target.searchParams.set("error", code);
    return NextResponse.redirect(target);
  };

  const oauthError = request.nextUrl.searchParams.get("error");
  if (oauthError) {
    return loginErrorRedirect("oauth_provider_denied");
  }

  const code = request.nextUrl.searchParams.get("code");
  const returnedState = request.nextUrl.searchParams.get("state");

  if (!code || !returnedState) {
    return loginErrorRedirect("oauth_missing_params");
  }

  const cookieStore = await cookies();
  const rawPkceCookie = cookieStore.get(OAUTH_PKCE_COOKIE_NAME)?.value;
  cookieStore.delete(OAUTH_PKCE_COOKIE_NAME);

  const pkceData = await unsealOAuthStateCookie(rawPkceCookie);
  if (!pkceData || !safeEqualStrings(pkceData.state, returnedState)) {
    return loginErrorRedirect("oauth_state_mismatch");
  }

  try {
    const tokens = await exchangeCognitoOAuthCode({
      code,
      codeVerifier: pkceData.codeVerifier,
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

    await setServerSessionCookie({
      sub: verified.sub,
      cognitoUsername: verified.cognitoUsername,
      email: verified.email,
      name: resolvedDisplayName,
      emailVerified: verified.emailVerified,
      onboardingCompleted,
      rememberMe: pkceData.rememberMe,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    });

    const safeNext = validateSafeRedirectPath(pkceData.nextPath, "/dashboard");
    const destination = onboardingCompleted ? safeNext : "/onboarding";
    return NextResponse.redirect(buildPublicAppUrl(request, destination));
  } catch {
    return loginErrorRedirect("oauth_exchange_failed");
  }
}
