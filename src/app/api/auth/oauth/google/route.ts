import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { getServerAuthConfig } from "@/lib/aws/config";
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

  const cookieStore = await cookies();
  cookieStore.set(OAUTH_PKCE_COOKIE_NAME, sealedState, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 600,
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

  return NextResponse.redirect(authorizeUrl.toString());
}
