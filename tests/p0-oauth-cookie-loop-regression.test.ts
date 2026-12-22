import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const cookieJar = new Map<string, string>();

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const val = cookieJar.get(name);
      return val !== undefined ? { name, value: val } : undefined;
    },
    set: (name: string, value: string) => {
      if (value === "") {
        cookieJar.delete(name);
      } else {
        cookieJar.set(name, value);
      }
    },
    delete: (name: string) => {
      cookieJar.delete(name);
    },
  }),
}));

vi.mock("@/lib/auth/cognito", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/cognito")>();
  return {
    ...actual,
    exchangeCognitoOAuthCode: vi.fn(),
    refreshCognitoTokens: vi.fn(),
    revokeCognitoAccessToken: vi.fn(),
  };
});

import * as cognitoModule from "@/lib/auth/cognito";
import * as sessionModule from "@/lib/auth/session";
import {
  BROWSER_HARD_COOKIE_LIMIT_BYTES,
  MAX_SAFE_COOKIE_VALUE_BYTES,
  MAX_SAFE_SESSION_COOKIE_BYTES,
  utf8ByteLength,
} from "@/lib/auth/diagnostics";
import {
  decryptWebCryptoPayload,
  encryptWebCryptoPayload,
  unsealSessionTokenEdgeDetailed,
} from "@/lib/auth/edge-session";
import { generateCsrfToken } from "@/lib/auth/security";
import { clearLocalTokenVaultForTests } from "@/lib/auth/token-vault";
import { GET as oauthGoogleGet } from "@/app/api/auth/oauth/google/route";
import { GET as oauthCallbackGet } from "@/app/api/auth/callback/cognito/route";
import { POST as postProfileRoute } from "@/app/api/account/profile/route";
import { POST as postPreferencesRoute } from "@/app/api/account/preferences/route";
import {
  GET as getSessionRoute,
  POST as refreshSessionRoute,
} from "@/app/api/auth/session/route";
import { POST as logoutRoute } from "@/app/api/auth/logout/route";
import { middleware } from "@/middleware";
import { DEFAULT_TRAVEL_PREFERENCES } from "@/config/preferences-options";

function makeRealisticCognitoJwt(byteTarget: number, label: string): string {
  const header = Buffer.from(
    JSON.stringify({ kid: "cognito-prod-key-2026", alg: "RS256" })
  ).toString("base64url");
  const padding = "x".repeat(Math.max(100, byteTarget));
  const payload = Buffer.from(
    JSON.stringify({
      sub: "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
      "cognito:groups": ["ap-south-1_ProdPool_Google"],
      iss: "https://cognito-idp.ap-south-1.amazonaws.com/ap-south-1_ProdPool",
      client_id: "7a8b9c0d1e2f3g4h5i6j7k8l9m",
      token_use: label,
      scope: "openid email profile aws.cognito.signin.user.admin",
      username: "Google_109827364556473829102",
      pad: padding,
    })
  ).toString("base64url");
  const sig = Buffer.alloc(256, 0xab).toString("base64url");
  return `${header}.${payload}.${sig}`;
}

function syncResponseCookies(res: Response) {
  const nextRes = res as unknown as {
    cookies?: { getAll: () => { name: string; value: string; maxAge?: number }[] };
  };
  if (nextRes.cookies) {
    for (const c of nextRes.cookies.getAll()) {
      if (c.maxAge === 0 || c.value === "") {
        cookieJar.delete(c.name);
      } else {
        cookieJar.set(c.name, c.value);
      }
    }
  }
}

describe("P0 Urgent Regression: Production Google OAuth Redirect Loop & Oversized Cookie Fix", () => {
  const originalEnv = { ...process.env };
  const testVaultDir = path.join(os.tmpdir(), "tripreflow-vault-test-suite");
  const TEST_SECRET = "prod-simulation-session-secret-minimum-32-chars-ok!!";

  beforeEach(() => {
    cookieJar.clear();
    process.env.SESSION_STORE_DIR = testVaultDir;
    clearLocalTokenVaultForTests();
    vi.restoreAllMocks();

    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    process.env.NEXT_PUBLIC_APP_URL = "https://tripreflow.vedantai.me";
    process.env.AUTH_SESSION_SECRET = TEST_SECRET;
    process.env.COGNITO_USER_POOL_ID = "ap-south-1_ProdPool";
    process.env.COGNITO_CLIENT_ID = "7a8b9c0d1e2f3g4h5i6j7k8l9m";
    process.env.COGNITO_DOMAIN =
      "https://tripreflow-prod.auth.ap-south-1.amazoncognito.com";
    delete process.env.DYNAMODB_MAIN_TABLE;
    delete process.env.DYNAMODB_JOURNEYS_TABLE;
  });

  afterEach(() => {
    clearLocalTokenVaultForTests();
    try {
      fs.rmSync(testVaultDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
    process.env = { ...originalEnv };
    cookieJar.clear();
  });

  it("keeps browser session cookie tiny (< 600 bytes) with realistic 4.5KB+ Cognito tokens and completes full Google OAuth -> Onboarding -> Dashboard -> Refresh -> Logout flow", async () => {
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    // Realistic oversized production Cognito Google-federated tokens (combined > 8,000 bytes!)
    const hugeAccessToken = makeRealisticCognitoJwt(2800, "access");
    const hugeRefreshToken = `eyJjdHkiOiJKV1QiLCJlbmMiOiJBMjU2R0NNIiwiYWxnIjoiUlNBLU9BRVAifQ.${"R".repeat(
      4600
    )}`;
    const hugeIdToken = makeRealisticCognitoJwt(2200, "id");

    expect(hugeAccessToken.length + hugeRefreshToken.length).toBeGreaterThan(
      8000
    );

    // -------------------------------------------------------------------------
    // STEP 1: GET /api/auth/oauth/google — sets compact PKCE cookie on 307
    // -------------------------------------------------------------------------
    const oauthStartReq = new NextRequest(
      "http://127.0.0.1:3001/api/auth/oauth/google?remember=1&next=%2Fdashboard",
      {
        headers: {
          host: "127.0.0.1:3001",
          "x-forwarded-host": "tripreflow.vedantai.me",
          "x-forwarded-proto": "https",
        },
      }
    );
    const oauthStartRes = await oauthGoogleGet(oauthStartReq);
    syncResponseCookies(oauthStartRes);

    expect(oauthStartRes.status).toBe(307);
    const authorizeUrl = new URL(oauthStartRes.headers.get("location")!);
    expect(authorizeUrl.origin).toBe(
      "https://tripreflow-prod.auth.ap-south-1.amazoncognito.com"
    );
    const state = authorizeUrl.searchParams.get("state")!;
    expect(state).toBeTruthy();

    const pkceCookieVal = cookieJar.get(sessionModule.OAUTH_PKCE_COOKIE_NAME)!;
    const pkceNameValBytes = utf8ByteLength(
      `${sessionModule.OAUTH_PKCE_COOKIE_NAME}=${pkceCookieVal}`
    );
    expect(pkceNameValBytes).toBeLessThan(MAX_SAFE_SESSION_COOKIE_BYTES);

    const pkceSetCookie = oauthStartRes.headers.get("set-cookie") ?? "";
    expect(pkceSetCookie).toContain("HttpOnly");
    expect(pkceSetCookie).toContain("Secure");
    expect(pkceSetCookie.toLowerCase()).toContain("samesite=lax");
    expect(pkceSetCookie).toContain("Path=/");

    // -------------------------------------------------------------------------
    // STEP 2: GET /api/auth/callback/cognito — stores 4.5KB+ tokens in vault,
    //         emits tiny cookie DIRECTLY on 307 -> /onboarding
    // -------------------------------------------------------------------------
    vi.mocked(cognitoModule.exchangeCognitoOAuthCode).mockResolvedValueOnce({
      idToken: hugeIdToken,
      accessToken: hugeAccessToken,
      refreshToken: hugeRefreshToken,
      expiresInSeconds: 3600,
    });
    vi.spyOn(sessionModule, "verifyCognitoIdToken").mockResolvedValueOnce({
      sub: "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
      cognitoUsername: "Google_109827364556473829102",
      email: "traveller.prod@example.com",
      name: "Aarav Deshmukh",
      emailVerified: true,
    });

    const callbackReq = new NextRequest(
      `http://127.0.0.1:3001/api/auth/callback/cognito?code=auth-code-prod&state=${encodeURIComponent(
        state
      )}`,
      {
        headers: {
          host: "127.0.0.1:3001",
          "x-forwarded-host": "tripreflow.vedantai.me",
          "x-forwarded-proto": "https",
        },
      }
    );
    const callbackRes = await oauthCallbackGet(callbackReq);
    syncResponseCookies(callbackRes);

    expect(callbackRes.status).toBe(307);
    expect(callbackRes.headers.get("location")).toBe(
      "https://tripreflow.vedantai.me/onboarding"
    );

    const sessionCookieValue = cookieJar.get(sessionModule.SESSION_COOKIE_NAME)!;
    expect(sessionCookieValue).toBeTruthy();

    const valueBytes = utf8ByteLength(sessionCookieValue);
    const nameValueBytes = utf8ByteLength(
      `${sessionModule.SESSION_COOKIE_NAME}=${sessionCookieValue}`
    );
    const fullHeaderBytes = utf8ByteLength(
      `Set-Cookie: ${callbackRes.headers.get("set-cookie") ?? ""}`
    );

    // MUST stay dramatically below 2KB, 3500B, and RFC 6265 4096B hard limit!
    expect(nameValueBytes).toBeLessThan(600);
    expect(nameValueBytes).toBeLessThan(MAX_SAFE_SESSION_COOKIE_BYTES);
    expect(nameValueBytes).toBeLessThan(MAX_SAFE_COOKIE_VALUE_BYTES);
    expect(nameValueBytes).toBeLessThan(BROWSER_HARD_COOKIE_LIMIT_BYTES);
    expect(valueBytes).toBeLessThan(500);
    // Print safe non-secret measurements for CI/audit visibility
    process.stdout.write(
      `[measured-cookies] pkce_name_val=${pkceNameValBytes}B session_val=${valueBytes}B session_name_val=${nameValueBytes}B set_cookie_header=${fullHeaderBytes}B raw_tokens=${
        hugeAccessToken.length + hugeRefreshToken.length
      }B\n`
    );

    // Check raw Set-Cookie security attributes & total header size
    const setCookieAll = callbackRes.headers.get("set-cookie") ?? "";
    expect(setCookieAll).toContain("tripreflow_session=");
    expect(setCookieAll).toContain("HttpOnly");
    expect(setCookieAll).toContain("Secure");
    expect(setCookieAll.toLowerCase()).toContain("samesite=lax");
    expect(setCookieAll).toContain("Path=/");

    // Verify encrypted cookie payload contains ZERO Cognito access/refresh/ID tokens
    const rawDecryptedCookie = await decryptWebCryptoPayload(
      sessionCookieValue,
      TEST_SECRET
    );
    expect(rawDecryptedCookie).not.toBeNull();
    expect(rawDecryptedCookie?.accessToken).toBeUndefined();
    expect(rawDecryptedCookie?.refreshToken).toBeUndefined();
    expect(rawDecryptedCookie?.idToken).toBeUndefined();
    expect(typeof rawDecryptedCookie?.sid).toBe("string");

    // Verify PKCE cookie was cleared after callback
    expect(cookieJar.get(sessionModule.OAUTH_PKCE_COOKIE_NAME)).toBeUndefined();

    // Verify safe diagnostics never leaked secrets, tokens, or emails
    const allLogs = [...infoSpy.mock.calls, ...warnSpy.mock.calls]
      .flat()
      .join("\n");
    expect(allLogs).toContain("oauth_callback_session_issued");
    expect(allLogs).toContain("cookieValueBytes");
    expect(allLogs).not.toContain(TEST_SECRET);
    expect(allLogs).not.toContain(hugeAccessToken.slice(0, 24));
    expect(allLogs).not.toContain(hugeRefreshToken.slice(0, 24));
    expect(allLogs).not.toContain("traveller.prod@example.com");

    // -------------------------------------------------------------------------
    // STEP 3: Edge Middleware allows GET /onboarding (NO redirect loop to /login!)
    // -------------------------------------------------------------------------
    const onboardingMwReq = new NextRequest(
      "http://127.0.0.1:3001/onboarding",
      {
        headers: {
          host: "127.0.0.1:3001",
          "x-forwarded-host": "tripreflow.vedantai.me",
          "x-forwarded-proto": "https",
          cookie: `tripreflow_session=${sessionCookieValue}`,
        },
      }
    );
    const onboardingMwRes = await middleware(onboardingMwReq);
    expect(onboardingMwRes.status).toBe(200);
    expect(onboardingMwRes.headers.get("location")).toBeNull();

    // Verify GET /api/auth/session returns public user profile ONLY (NO tokens!)
    const getSessionRes = await getSessionRoute();
    const getSessionJson = await getSessionRes.json();
    expect(getSessionJson.authenticated).toBe(true);
    expect(getSessionJson.user.sub).toBe(
      "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
    );
    expect(JSON.stringify(getSessionJson)).not.toContain(
      hugeAccessToken.slice(0, 24)
    );
    expect(JSON.stringify(getSessionJson)).not.toContain(
      hugeRefreshToken.slice(0, 24)
    );

    // -------------------------------------------------------------------------
    // STEP 4: Onboarding completion without DynamoDB (temporary_session mode)
    // -------------------------------------------------------------------------
    const csrfToken = generateCsrfToken();
    cookieJar.set(sessionModule.CSRF_COOKIE_NAME, csrfToken);

    const profileRes = await postProfileRoute(
      new Request("http://127.0.0.1:3001/api/account/profile", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          host: "127.0.0.1:3001",
          "x-forwarded-host": "tripreflow.vedantai.me",
          origin: "https://tripreflow.vedantai.me",
          "x-csrf-token": csrfToken,
        },
        body: JSON.stringify({
          preferredName: "Aarav",
          fullName: "Aarav Deshmukh",
          homeCity: "Pune",
          preferredLanguage: "en-IN",
          timeZone: "Asia/Kolkata",
          theme: "light",
          onboardingCompleted: true,
        }),
      })
    );
    syncResponseCookies(profileRes);
    expect(profileRes.status).toBe(200);

    const prefsRes = await postPreferencesRoute(
      new Request("http://127.0.0.1:3001/api/account/preferences", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          host: "127.0.0.1:3001",
          "x-forwarded-host": "tripreflow.vedantai.me",
          origin: "https://tripreflow.vedantai.me",
          "x-csrf-token": csrfToken,
        },
        body: JSON.stringify(DEFAULT_TRAVEL_PREFERENCES),
      })
    );
    syncResponseCookies(prefsRes);
    expect(prefsRes.status).toBe(200);

    // Temporary profile cookie must also remain well below 2KB combined name=value
    const tempProfileCookie = cookieJar.get(
      sessionModule.TEMP_PROFILE_COOKIE_NAME
    )!;
    const tempNameValBytes = utf8ByteLength(
      `${sessionModule.TEMP_PROFILE_COOKIE_NAME}=${tempProfileCookie}`
    );
    expect(tempNameValBytes).toBeLessThan(MAX_SAFE_SESSION_COOKIE_BYTES);
    process.stdout.write(
      `[measured-cookies] temp_profile_name_val=${tempNameValBytes}B\n`
    );

    // -------------------------------------------------------------------------
    // STEP 5: Dashboard access & page refresh pass Edge Middleware cleanly
    // -------------------------------------------------------------------------
    const updatedSessionCookie = cookieJar.get(
      sessionModule.SESSION_COOKIE_NAME
    )!;
    expect(utf8ByteLength(updatedSessionCookie)).toBeLessThan(600);

    const dashMwRes = await middleware(
      new NextRequest("http://127.0.0.1:3001/dashboard", {
        headers: {
          host: "127.0.0.1:3001",
          "x-forwarded-host": "tripreflow.vedantai.me",
          "x-forwarded-proto": "https",
          cookie: `tripreflow_session=${updatedSessionCookie}`,
        },
      })
    );
    expect(dashMwRes.status).toBe(200);

    // -------------------------------------------------------------------------
    // STEP 6: POST /api/auth/session refreshes using VAULTED refresh token
    // -------------------------------------------------------------------------
    const rotatedAccessToken = makeRealisticCognitoJwt(1500, "access");
    const rotatedIdToken = makeRealisticCognitoJwt(1250, "id");
    vi.mocked(cognitoModule.refreshCognitoTokens).mockResolvedValueOnce({
      idToken: rotatedIdToken,
      accessToken: rotatedAccessToken,
      expiresInSeconds: 3600,
    });
    vi.spyOn(sessionModule, "verifyCognitoIdToken").mockResolvedValueOnce({
      sub: "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
      cognitoUsername: "Google_109827364556473829102",
      email: "traveller.prod@example.com",
      name: "Aarav Deshmukh",
      emailVerified: true,
    });

    const refreshRes = await refreshSessionRoute(
      new Request("http://127.0.0.1:3001/api/auth/session", {
        method: "POST",
        headers: {
          host: "127.0.0.1:3001",
          "x-forwarded-host": "tripreflow.vedantai.me",
          origin: "https://tripreflow.vedantai.me",
          "x-csrf-token": csrfToken,
        },
      })
    );
    syncResponseCookies(refreshRes);
    expect(refreshRes.status).toBe(200);
    expect(cognitoModule.refreshCognitoTokens).toHaveBeenCalledWith({
      refreshToken: hugeRefreshToken,
      usernameForSecretHash: "Google_109827364556473829102",
    });

    // -------------------------------------------------------------------------
    // STEP 7: POST /api/auth/logout revokes Cognito token, marks vault revoked,
    //         clears cookies, and blocks replay of old captured session cookie!
    // -------------------------------------------------------------------------
    const capturedPreLogoutCookie = cookieJar.get(
      sessionModule.SESSION_COOKIE_NAME
    )!;
    const logoutRes = await logoutRoute(
      new Request("http://127.0.0.1:3001/api/auth/logout", {
        method: "POST",
        headers: {
          host: "127.0.0.1:3001",
          "x-forwarded-host": "tripreflow.vedantai.me",
          origin: "https://tripreflow.vedantai.me",
          "x-csrf-token": csrfToken,
        },
      })
    );
    syncResponseCookies(logoutRes);
    expect(logoutRes.status).toBe(200);
    expect(cognitoModule.revokeCognitoAccessToken).toHaveBeenCalledWith(
      rotatedAccessToken
    );
    expect(cookieJar.get(sessionModule.SESSION_COOKIE_NAME)).toBeUndefined();
    expect(cookieJar.get(sessionModule.TEMP_PROFILE_COOKIE_NAME)).toBeUndefined();

    // Replay attack using pre-logout cookie must be rejected by getServerSession()
    cookieJar.set(sessionModule.SESSION_COOKIE_NAME, capturedPreLogoutCookie);
    expect(await sessionModule.getServerSession()).toBeNull();
  });

  it("reports safe failure categories without secrets for missing/short AUTH_SESSION_SECRET, malformed, tampered, and missing cookies", async () => {
    const missingCookie = await unsealSessionTokenEdgeDetailed(undefined, TEST_SECRET);
    expect(missingCookie.ok).toBe(false);
    if (!missingCookie.ok) {
      expect(missingCookie.reason).toBe("missing_cookie");
    }

    const missingSecret = await unsealSessionTokenEdgeDetailed("tr1.abc.def", "");
    expect(missingSecret.ok).toBe(false);
    if (!missingSecret.ok) {
      expect(missingSecret.reason).toBe("missing_secret");
      expect(missingSecret.secretConfigured).toBe(false);
      expect(missingSecret.secretLengthBucket).toBe("0");
    }

    const shortSecret = await unsealSessionTokenEdgeDetailed(
      "tr1.abc.def",
      "too-short"
    );
    expect(shortSecret.ok).toBe(false);
    if (!shortSecret.ok) {
      expect(shortSecret.reason).toBe("secret_too_short");
      expect(shortSecret.secretLengthBucket).toBe("<32");
    }

    const malformed = await unsealSessionTokenEdgeDetailed(
      "not-a-valid-token",
      TEST_SECRET
    );
    expect(malformed.ok).toBe(false);
    if (!malformed.ok) {
      expect(malformed.reason).toBe("malformed_format");
    }

    const created = await sessionModule.createServerSession({
      sub: "user-sub-check",
      email: "check@example.com",
      name: "Check User",
      emailVerified: true,
      onboardingCompleted: false,
      rememberMe: false,
    });
    const wrongKey = await unsealSessionTokenEdgeDetailed(
      created.token,
      "completely-different-secret-with-32-chars-minimum"
    );
    expect(wrongKey.ok).toBe(false);
    if (!wrongKey.ok) {
      expect(wrongKey.reason).toBe("decrypt_failed");
      expect(wrongKey.cookieValueBytes).toBe(created.cookieValueBytes);
    }

    // Expired session cookie must be rejected by both Edge Middleware and Node helper
    const { token: expiredToken } = await encryptWebCryptoPayload(
      { v: 2, sid: "expired-sid", sub: "expired-sub", em: "e@example.com" },
      TEST_SECRET,
      -60
    );
    const expiredCheck = await unsealSessionTokenEdgeDetailed(
      expiredToken,
      TEST_SECRET
    );
    expect(expiredCheck.ok).toBe(false);
    if (!expiredCheck.ok) {
      expect(expiredCheck.reason).toBe("expired");
    }
    const expiredMwRes = await middleware(
      new NextRequest("http://127.0.0.1:3001/dashboard", {
        headers: {
          host: "127.0.0.1:3001",
          "x-forwarded-host": "tripreflow.vedantai.me",
          "x-forwarded-proto": "https",
          cookie: `tripreflow_session=${expiredToken}`,
        },
      })
    );
    expect(expiredMwRes.status).toBe(307);
    expect(expiredMwRes.headers.get("location")).toBe(
      "https://tripreflow.vedantai.me/login?next=%2Fdashboard"
    );

    // Oversized ?next= parameter must be clamped inside PKCE cookie so it stays compact
    const giantNextPkce = await sessionModule.sealOAuthStateCookie({
      state: "state-with-long-next-1234567890",
      codeVerifier: "pkce-verifier-with-high-entropy-1234567890",
      nextPath: `/dashboard?q=${"a".repeat(2500)}`,
      rememberMe: false,
    });
    expect(
      utf8ByteLength(`${sessionModule.OAUTH_PKCE_COOKIE_NAME}=${giantNextPkce}`)
    ).toBeLessThan(600);
  });
});
