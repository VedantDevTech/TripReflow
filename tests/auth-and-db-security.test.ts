import crypto from "crypto";
import { describe, expect, it, afterEach } from "vitest";
import {
  generateCsrfToken,
  generateOAuthPkceParameters,
  validateSafeRedirectPath,
  verifyMutatingRequestSecurity,
} from "@/lib/auth/security";
import { sealSessionToken, unsealSessionToken } from "@/lib/auth/session";
import {
  DatabaseNotConfiguredError,
  UnauthorizedOwnershipError,
  assertAccountOwnership,
} from "@/lib/db/errors";
import {
  GUEST_DEMO_SUB,
  assertGuestDemoContext,
  getGuestDemoSnapshot,
} from "@/lib/db/demo-provider";
import { DynamoTravelRepository } from "@/lib/db/dynamodb-repository";
import {
  evaluatePasswordStrength,
  resetPasswordConfirmSchema,
  signupFormSchema,
  verifyEmailCodeSchema,
} from "@/lib/validation/schemas";

describe("Phase 2B Auth Security, Session Encryption & Ownership Isolation", () => {
  const originalSessionSecret = process.env.AUTH_SESSION_SECRET;
  const originalMainTable = process.env.DYNAMODB_MAIN_TABLE;

  afterEach(() => {
    if (originalSessionSecret === undefined) {
      delete process.env.AUTH_SESSION_SECRET;
    } else {
      process.env.AUTH_SESSION_SECRET = originalSessionSecret;
    }
    if (originalMainTable === undefined) {
      delete process.env.DYNAMODB_MAIN_TABLE;
    } else {
      process.env.DYNAMODB_MAIN_TABLE = originalMainTable;
    }
  });

  it("blocks open-redirect payloads while preserving safe internal routes", () => {
    expect(validateSafeRedirectPath("/dashboard")).toBe("/dashboard");
    expect(validateSafeRedirectPath("/journeys?tab=upcoming")).toBe(
      "/journeys?tab=upcoming"
    );
    expect(validateSafeRedirectPath("//evil.example.com")).toBe("/dashboard");
    expect(validateSafeRedirectPath("/\\evil.example.com")).toBe("/dashboard");
    expect(validateSafeRedirectPath("https://evil.example.com/login")).toBe(
      "/dashboard"
    );
    expect(validateSafeRedirectPath("javascript:alert(1)")).toBe("/dashboard");
    expect(validateSafeRedirectPath(null, "/onboarding")).toBe("/onboarding");
  });

  it("generates valid RFC 7636 S256 OAuth PKCE parameters", () => {
    const pkce = generateOAuthPkceParameters();
    expect(pkce.state.length).toBeGreaterThanOrEqual(32);
    expect(pkce.codeVerifier.length).toBeGreaterThanOrEqual(43);

    const expectedChallenge = crypto
      .createHash("sha256")
      .update(pkce.codeVerifier)
      .digest("base64url");
    expect(pkce.codeChallenge).toBe(expectedChallenge);
  });

  it("seals and unseals AES-256-GCM session cookies and rejects tampered or wrong-key tokens", async () => {
    const testSecret = "test-secret-key-with-at-least-32-chars-alpha-99";
    process.env.AUTH_SESSION_SECRET = testSecret;

    const { token, maxAgeSeconds } = await sealSessionToken({
      sub: "cognito-user-sub-12345",
      email: "traveller@example.com",
      name: "Aarav Kulkarni",
      emailVerified: true,
      onboardingCompleted: true,
      rememberMe: true,
      accessToken: "mock-access-token",
    });

    expect(maxAgeSeconds).toBe(30 * 24 * 60 * 60);

    const unsealed = await unsealSessionToken(token, testSecret);
    expect(unsealed).not.toBeNull();
    expect(unsealed?.sub).toBe("cognito-user-sub-12345");
    expect(unsealed?.email).toBe("traveller@example.com");
    expect(unsealed?.rememberMe).toBe(true);

    // Wrong secret must fail decryption
    const wrongKeyAttempt = await unsealSessionToken(
      token,
      "different-secret-key-with-32-characters-minimum!!"
    );
    expect(wrongKeyAttempt).toBeNull();

    // Tampered JWE ciphertext must fail authentication tag verification
    const tampered = `${token.slice(0, -4)}AAAA`;
    expect(await unsealSessionToken(tampered, testSecret)).toBeNull();
  });

  it("enforces CSRF double-submit token and Origin header validation", () => {
    const token = generateCsrfToken();

    const validRequest = new Request("http://localhost:3001/api/auth/login", {
      method: "POST",
      headers: {
        host: "localhost:3001",
        origin: "http://localhost:3001",
      },
    });

    expect(
      verifyMutatingRequestSecurity({
        request: validRequest,
        csrfCookieValue: token,
        csrfHeaderValue: token,
      }).ok
    ).toBe(true);

    expect(
      verifyMutatingRequestSecurity({
        request: validRequest,
        csrfCookieValue: token,
        csrfHeaderValue: "mismatched-csrf-token",
      }).ok
    ).toBe(false);

    const crossOriginRequest = new Request(
      "http://localhost:3001/api/auth/login",
      {
        method: "POST",
        headers: {
          host: "localhost:3001",
          origin: "https://attacker.example.com",
        },
      }
    );

    expect(
      verifyMutatingRequestSecurity({
        request: crossOriginRequest,
        csrfCookieValue: token,
        csrfHeaderValue: token,
      }).ok
    ).toBe(false);
  });

  it("validates registration, verification code, reset password, and password strength rules", () => {
    const mismatchedSignup = signupFormSchema.safeParse({
      fullName: "Aarav Kulkarni",
      email: "aarav@example.com",
      password: "StrongPassword1",
      confirmPassword: "DifferentPassword1",
      acceptTerms: true,
    });
    expect(mismatchedSignup.success).toBe(false);

    const unacceptedTerms = signupFormSchema.safeParse({
      fullName: "Aarav Kulkarni",
      email: "aarav@example.com",
      password: "StrongPassword1",
      confirmPassword: "StrongPassword1",
      acceptTerms: false,
    });
    expect(unacceptedTerms.success).toBe(false);

    const validSignup = signupFormSchema.safeParse({
      fullName: "Aarav Kulkarni",
      email: "aarav@example.com",
      password: "StrongPassword1",
      confirmPassword: "StrongPassword1",
      acceptTerms: true,
    });
    expect(validSignup.success).toBe(true);

    expect(
      verifyEmailCodeSchema.safeParse({
        email: "aarav@example.com",
        code: "482910",
      }).success
    ).toBe(true);
    expect(
      verifyEmailCodeSchema.safeParse({
        email: "aarav@example.com",
        code: "12ab",
      }).success
    ).toBe(false);

    expect(
      resetPasswordConfirmSchema.safeParse({
        email: "aarav@example.com",
        code: "193847",
        newPassword: "UpdatedPassword9",
        confirmNewPassword: "UpdatedPassword9",
      }).success
    ).toBe(true);

    expect(evaluatePasswordStrength("short").score).toBe(0);
    expect(evaluatePasswordStrength("StrongPass99!").score).toBe(4);
  });

  it("prevents cross-account access, blocks guest sentinel on private operations, and never saves real users to demo store", async () => {
    // Valid owner passes
    expect(assertAccountOwnership("user-sub-alpha", "user-sub-alpha")).toBe(
      "user-sub-alpha"
    );

    // Cross-account access throws UnauthorizedOwnershipError
    expect(() =>
      assertAccountOwnership("user-sub-alpha", "user-sub-bravo")
    ).toThrow(UnauthorizedOwnershipError);

    // Guest demo sentinel cannot access private account operations
    expect(() => assertAccountOwnership(GUEST_DEMO_SUB)).toThrow(
      UnauthorizedOwnershipError
    );

    // Real Cognito user sub cannot read or write GuestDemoDataProvider
    expect(() => assertGuestDemoContext("user-sub-alpha")).toThrow(
      UnauthorizedOwnershipError
    );
    expect(() => getGuestDemoSnapshot("user-sub-alpha")).toThrow(
      UnauthorizedOwnershipError
    );

    // Guest demo works strictly for GUEST_DEMO_SUB
    const guestSnapshot = getGuestDemoSnapshot(GUEST_DEMO_SUB);
    expect(guestSnapshot.journeys.length).toBeGreaterThan(0);

    // When DynamoDB is unconfigured, writing a real user profile throws DatabaseNotConfiguredError (never silently saved to demo store)
    delete process.env.DYNAMODB_MAIN_TABLE;
    const repo = new DynamoTravelRepository();
    expect(repo.isConfigured).toBe(false);

    await expect(
      repo.upsertUserProfile("user-sub-alpha", {
        email: "realuser@example.com",
        fullName: "Real User",
        preferredName: "Real",
        homeCity: "Pune",
        preferredLanguage: "en-IN",
        timeZone: "Asia/Kolkata",
        theme: "light",
        onboardingCompleted: true,
      })
    ).rejects.toThrow(DatabaseNotConfiguredError);
  });
});
