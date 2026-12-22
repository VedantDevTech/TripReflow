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
  buildPublicAppUrl,
  isLoopbackOrInternalHost,
  resolveValidatedAppOrigin,
} from "@/lib/auth/redirect";
import {
  generateCsrfToken,
  verifyMutatingRequestSecurity,
} from "@/lib/auth/security";
import { clearLocalTokenVaultForTests } from "@/lib/auth/token-vault";
import { getServerAuthConfig } from "@/lib/aws/config";
import { GET as oauthCallbackGet } from "@/app/api/auth/callback/cognito/route";
import {
  GET as getProfileRoute,
  POST as postProfileRoute,
} from "@/app/api/account/profile/route";
import { POST as postPreferencesRoute } from "@/app/api/account/preferences/route";
import { DEFAULT_TRAVEL_PREFERENCES } from "@/config/preferences-options";

function syncResponseCookiesToJar(res: Response) {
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

describe("P0 Authentication, Nginx Reverse-Proxy Redirects & Session-Fallback Onboarding", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    cookieJar.clear();
    clearLocalTokenVaultForTests();
    vi.restoreAllMocks();
    process.env.AUTH_SESSION_SECRET =
      "p0-test-session-secret-with-at-least-32-bytes!!";
    process.env.COGNITO_USER_POOL_ID = "ap-south-1_TestPool99";
    process.env.COGNITO_CLIENT_ID = "test-cognito-client-id-123";
    process.env.COGNITO_DOMAIN =
      "https://tripreflow-test.auth.ap-south-1.amazoncognito.com";
    delete process.env.DYNAMODB_MAIN_TABLE;
    delete process.env.DYNAMODB_JOURNEYS_TABLE;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    cookieJar.clear();
    clearLocalTokenVaultForTests();
  });

  it("never redirects production traffic to localhost, 127.0.0.1, or internal port 3001 behind Nginx/PM2", () => {
    expect(
      isLoopbackOrInternalHost("127.0.0.1:3001", {
        treatPort3001AsInternal: true,
      })
    ).toBe(true);
    expect(
      isLoopbackOrInternalHost("localhost:3001", {
        treatPort3001AsInternal: true,
      })
    ).toBe(true);
    expect(
      isLoopbackOrInternalHost("tripreflow.vedantai.me", {
        treatPort3001AsInternal: true,
      })
    ).toBe(false);

    const pm2InternalRequest = new Request(
      "http://127.0.0.1:3001/api/auth/callback/cognito?code=abc&state=xyz",
      {
        headers: {
          host: "127.0.0.1:3001",
          "x-forwarded-host": "tripreflow.vedantai.me",
          "x-forwarded-proto": "https",
        },
      }
    );

    const origin = resolveValidatedAppOrigin(pm2InternalRequest, {
      nodeEnv: "production",
      configuredAppUrl: "http://127.0.0.1:3001",
    });
    expect(origin).toBe("https://tripreflow.vedantai.me");

    const onboardingRedirect = buildPublicAppUrl(
      pm2InternalRequest,
      "/onboarding",
      {
        nodeEnv: "production",
        configuredAppUrl: "http://localhost:3001",
      }
    );
    expect(onboardingRedirect.toString()).toBe(
      "https://tripreflow.vedantai.me/onboarding"
    );

    const poisonedRequest = new Request("http://127.0.0.1:3001/dashboard", {
      headers: {
        host: "evil-phishing.example.com",
        "x-forwarded-host": "evil-phishing.example.com",
        "x-forwarded-proto": "https",
      },
    });
    expect(
      resolveValidatedAppOrigin(poisonedRequest, {
        nodeEnv: "production",
        configuredAppUrl: "",
      })
    ).toBe("https://tripreflow.vedantai.me");

    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3001";
    const prodConfig = getServerAuthConfig();
    expect(prodConfig.appUrl).toBe("https://tripreflow.vedantai.me");
    expect(prodConfig.redirectUri).toBe(
      "https://tripreflow.vedantai.me/api/auth/callback/cognito"
    );
  });

  it("accepts legitimate Nginx X-Forwarded-Host Origin headers while blocking cross-origin CSRF attacks", () => {
    const csrf = generateCsrfToken();

    const nginxProxiedPost = new Request(
      "http://127.0.0.1:3001/api/account/profile",
      {
        method: "POST",
        headers: {
          host: "127.0.0.1:3001",
          "x-forwarded-host": "tripreflow.vedantai.me",
          "x-forwarded-proto": "https",
          origin: "https://tripreflow.vedantai.me",
        },
      }
    );

    expect(
      verifyMutatingRequestSecurity({
        request: nginxProxiedPost,
        csrfCookieValue: csrf,
        csrfHeaderValue: csrf,
      }).ok
    ).toBe(true);

    const attackerOriginPost = new Request(
      "http://127.0.0.1:3001/api/account/profile",
      {
        method: "POST",
        headers: {
          host: "127.0.0.1:3001",
          "x-forwarded-host": "tripreflow.vedantai.me",
          origin: "https://malicious.example.org",
        },
      }
    );

    expect(
      verifyMutatingRequestSecurity({
        request: attackerOriginPost,
        csrfCookieValue: csrf,
        csrfHeaderValue: csrf,
      }).ok
    ).toBe(false);
  });

  it("handles Google OAuth PKCE callback behind Nginx and routes new vs returning users accurately", async () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    process.env.NEXT_PUBLIC_APP_URL = "https://tripreflow.vedantai.me";

    const sealedPkce = await sessionModule.sealOAuthStateCookie({
      state: "expected-oauth-state-token-123456",
      codeVerifier: "pkce-code-verifier-value-with-high-entropy-987654321",
      nextPath: "/plan",
      rememberMe: true,
    });
    cookieJar.set(sessionModule.OAUTH_PKCE_COOKIE_NAME, sealedPkce);

    const badStateReq = new NextRequest(
      "http://127.0.0.1:3001/api/auth/callback/cognito?code=oauth-code-1&state=wrong-state",
      {
        headers: {
          host: "127.0.0.1:3001",
          "x-forwarded-host": "tripreflow.vedantai.me",
          "x-forwarded-proto": "https",
        },
      }
    );
    const badRes = await oauthCallbackGet(badStateReq);
    expect(badRes.status).toBe(307);
    expect(badRes.headers.get("location")).toBe(
      "https://tripreflow.vedantai.me/login?error=oauth_state_mismatch"
    );

    cookieJar.set(sessionModule.OAUTH_PKCE_COOKIE_NAME, sealedPkce);
    vi.mocked(cognitoModule.exchangeCognitoOAuthCode).mockResolvedValueOnce({
      idToken: "mock-google-id-token",
      accessToken: "mock-google-access-token",
      refreshToken: "mock-google-refresh-token",
      expiresInSeconds: 3600,
    });
    vi.spyOn(sessionModule, "verifyCognitoIdToken").mockResolvedValueOnce({
      sub: "google-user-sub-001",
      cognitoUsername: "Google_10982736455",
      email: "traveller.google@example.com",
      name: "Meera Joshi",
      emailVerified: true,
    });

    const validCallbackReq = new NextRequest(
      "http://127.0.0.1:3001/api/auth/callback/cognito?code=valid-auth-code&state=expected-oauth-state-token-123456",
      {
        headers: {
          host: "127.0.0.1:3001",
          "x-forwarded-host": "tripreflow.vedantai.me",
          "x-forwarded-proto": "https",
        },
      }
    );

    const okRes = await oauthCallbackGet(validCallbackReq);
    syncResponseCookiesToJar(okRes);

    expect(okRes.status).toBe(307);
    expect(okRes.headers.get("location")).toBe(
      "https://tripreflow.vedantai.me/onboarding"
    );

    const savedSession = await sessionModule.unsealSessionToken(
      cookieJar.get(sessionModule.SESSION_COOKIE_NAME)
    );
    expect(savedSession?.sub).toBe("google-user-sub-001");
    expect(savedSession?.cognitoUsername).toBe("Google_10982736455");
    expect(savedSession?.onboardingCompleted).toBe(false);
    expect(savedSession?.sid).toBeTruthy();
    // Raw Cognito tokens must NEVER reside inside the cookie payload
    expect(savedSession?.accessToken).toBeUndefined();
    expect(savedSession?.refreshToken).toBeUndefined();
  });

  it("completes onboarding cleanly in temporary_session mode when DynamoDB is unconfigured and enforces sub isolation", async () => {
    delete process.env.DYNAMODB_MAIN_TABLE;
    const csrfToken = generateCsrfToken();
    cookieJar.set(sessionModule.CSRF_COOKIE_NAME, csrfToken);

    await sessionModule.setServerSessionCookie({
      sub: "google-user-sub-001",
      cognitoUsername: "Google_10982736455",
      email: "meera@example.com",
      name: "Meera Joshi",
      emailVerified: true,
      onboardingCompleted: false,
      rememberMe: true,
    });

    const profileReq = new Request("http://localhost:3001/api/account/profile", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        host: "localhost:3001",
        origin: "http://localhost:3001",
        "x-csrf-token": csrfToken,
      },
      body: JSON.stringify({
        preferredName: "Meera",
        fullName: "Meera Joshi",
        homeCity: "Mumbai",
        preferredLanguage: "en-IN",
        timeZone: "Asia/Kolkata",
        theme: "light",
        onboardingCompleted: true,
      }),
    });

    const profileRes = await postProfileRoute(profileReq);
    syncResponseCookiesToJar(profileRes);

    expect(profileRes.status).toBe(200);
    const profileJson = (await profileRes.json()) as {
      ok: boolean;
      persistedToDatabase: boolean;
      storageMode: string;
      profile: { preferredName: string; homeCity: string; onboardingCompleted: boolean };
    };
    expect(profileJson.ok).toBe(true);
    expect(profileJson.persistedToDatabase).toBe(false);
    expect(profileJson.storageMode).toBe("temporary_session");
    expect(profileJson.profile.preferredName).toBe("Meera");
    expect(profileJson.profile.onboardingCompleted).toBe(true);

    const updatedSession = await sessionModule.getServerSession();
    expect(updatedSession?.onboardingCompleted).toBe(true);
    expect(updatedSession?.name).toBe("Meera");

    const prefsReq = new Request(
      "http://localhost:3001/api/account/preferences",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          host: "localhost:3001",
          origin: "http://localhost:3001",
          "x-csrf-token": csrfToken,
        },
        body: JSON.stringify(DEFAULT_TRAVEL_PREFERENCES),
      }
    );
    const prefsRes = await postPreferencesRoute(prefsReq);
    syncResponseCookiesToJar(prefsRes);

    expect(prefsRes.status).toBe(200);
    const prefsJson = (await prefsRes.json()) as {
      ok: boolean;
      persistedToDatabase: boolean;
      storageMode: string;
    };
    expect(prefsJson.ok).toBe(true);
    expect(prefsJson.persistedToDatabase).toBe(false);
    expect(prefsJson.storageMode).toBe("temporary_session");

    await sessionModule.setServerSessionCookie({
      sub: "different-cognito-sub-002",
      email: "rohan@example.com",
      name: "Rohan",
      emailVerified: true,
      onboardingCompleted: false,
      rememberMe: false,
    });

    const user2ProfileRes = await getProfileRoute();
    const user2Json = (await user2ProfileRes.json()) as {
      profile: { ownerSub?: string; preferredName: string; homeCity: string; email: string };
    };
    // Internal ownership key (`ownerSub`) is intentionally stripped from API JSON responses
    expect(user2Json.profile.ownerSub).toBeUndefined();
    expect(user2Json.profile.email).toBe("rohan@example.com");
    expect(user2Json.profile.preferredName).toBe("Rohan");
    expect(user2Json.profile.homeCity).toBe("");
  });
});
