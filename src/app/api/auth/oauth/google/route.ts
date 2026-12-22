import { NextResponse, type NextRequest } from "next/server";
import { getServerAuthConfig } from "@/lib/aws/config";
import {
  estimateSetCookieHeaderBytes,
  logAuthDiagnostic,
  utf8ByteLength,
} from "@/lib/auth/diagnostics";
import { getAuthCookieAttributes } from "@/lib/auth/edge-session";
import {
  OAUTH_PKCE_COOKIE_NAME,
  sealOAuthStateCookie,
} from "@/lib/auth/session";
import {
  buildPublicAppUrl,
  generateOAuthPkceParameters,
  validateSafeRedirectPath,
} from "@/lib/auth/security";

export async function GET(request: NextRequest) {
  const config = getServerAuthConfig();

  if (!config.isGoogleOAuthReady || !config.cognitoDomain) {
    logAuthDiagnostic({
      event: "oauth_google_not_configured",
      runtime: "node",
      level: "warn",
      failureCategory: "oauth_not_configured",
    });
    const loginUrl = buildPublicAppUrl(request, "/login");
    loginUrl.searchParams.set("error", "oauth_not_configured");
    return NextResponse.redirect(loginUrl);
  }

  const nextPath = validateSafeRedirectPath(
    request.nextUrl.searchParams.get("next"),
    "/dashboard"
  );
  const rememberMe = request.nextUrl.searchParams.get("remember") === "1";

  const { state, codeVerifier, codeChallenge } = generateOAuthPkceParameters();
  const sealedState = await sealOAuthStateCookie({
    state,
    codeVerifier,
    nextPath,
    rememberMe,
  });

  const authorizeUrl = new URL(`${config.cognitoDomain}/oauth2/authorize`);
  authorizeUrl.searchParams.set("response_type", "code");
  authorizeUrl.searchParams.set("client_id", config.clientId);
  authorizeUrl.searchParams.set("redirect_uri", config.redirectUri);
  authorizeUrl.searchParams.set("identity_provider", "Google");
  authorizeUrl.searchParams.set("scope", "openid email profile");
  authorizeUrl.searchParams.set("state", state);
  authorizeUrl.searchParams.set("code_challenge", codeChallenge);
  authorizeUrl.searchParams.set("code_challenge_method", "S256");

  // Set PKCE cookie DIRECTLY on the 307 redirect response
  const response = NextResponse.redirect(authorizeUrl.toString());
  const pkceAttrs = getAuthCookieAttributes(600);
  response.cookies.set(OAUTH_PKCE_COOKIE_NAME, sealedState, pkceAttrs);

  logAuthDiagnostic({
    event: "oauth_google_redirect_started",
    runtime: "node",
    cookieName: OAUTH_PKCE_COOKIE_NAME,
    cookiePresent: true,
    cookieValueBytes: utf8ByteLength(sealedState),
    headerEstimateBytes: estimateSetCookieHeaderBytes(
      OAUTH_PKCE_COOKIE_NAME,
      sealedState,
      { secure: pkceAttrs.secure, maxAgeSeconds: 600 }
    ),
  });

  return response;
}
