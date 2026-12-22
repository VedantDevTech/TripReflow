import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import {
  CSRF_COOKIE_NAME,
  applySessionCookieToResponse,
  applyTempProfileCookieToResponse,
  createServerSession,
  getServerSession,
  getTemporarySessionAccountState,
  sealTemporarySessionAccountState,
} from "@/lib/auth/session";
import { verifyMutatingRequestSecurity } from "@/lib/auth/security";
import { dynamoTravelRepository } from "@/lib/db/dynamodb-repository";
import { stripInternalDbKeys } from "@/lib/db/sanitize";
import {
  DatabaseNotConfiguredError,
  UnauthorizedOwnershipError,
  isDynamoUnavailableError,
} from "@/lib/db/errors";
import type { UserProfileRecord } from "@/types/account";

const profilePayloadSchema = z.object({
  preferredName: z.string().trim().min(1, "Enter your preferred name").max(80),
  fullName: z.string().trim().min(1).max(120).optional(),
  homeCity: z.string().trim().min(2, "Enter your home city").max(80),
  preferredLanguage: z.enum(["en-IN", "hi-IN", "mr-IN"]),
  timeZone: z.string().trim().min(2).max(64),
  theme: z.enum(["light", "dark", "system"]),
  onboardingCompleted: z.boolean().default(true),
});

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json(
      { code: "UNAUTHENTICATED", message: "Sign in required." },
      { status: 401 }
    );
  }

  if (dynamoTravelRepository.isConfigured) {
    try {
      const profile = await dynamoTravelRepository.getUserProfile(session.sub);
      return NextResponse.json({
        configured: true,
        storageMode: "dynamodb",
        profile: profile ? stripInternalDbKeys(profile) : null,
      });
    } catch (err) {
      if (!isDynamoUnavailableError(err)) {
        return NextResponse.json(
          { code: "LOAD_FAILED", message: "Could not load profile right now." },
          { status: 500 }
        );
      }
    }
  }

  const tempState = await getTemporarySessionAccountState(session.sub);
  const nowISO = new Date().toISOString();
  return NextResponse.json({
    configured: false,
    storageMode: "temporary_session",
    profile: tempState?.profile
      ? stripInternalDbKeys(tempState.profile)
      : {
          email: session.email,
          fullName: session.name,
          preferredName: session.name,
          homeCity: "",
          preferredLanguage: "en-IN",
          timeZone: "Asia/Kolkata",
          theme: "light",
          onboardingCompleted: session.onboardingCompleted,
          createdAtISO: nowISO,
          updatedAtISO: nowISO,
        },
  });
}

export async function POST(request: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json(
      { code: "UNAUTHENTICATED", message: "Sign in required." },
      { status: 401 }
    );
  }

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
      { code: "INVALID_JSON", message: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const parsed = profilePayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "Invalid profile data.",
      },
      { status: 400 }
    );
  }

  const saveTemporarySessionFallback = async () => {
    const nowISO = new Date().toISOString();
    const existingTemp = await getTemporarySessionAccountState(session.sub);
    const tempProfile: UserProfileRecord = {
      ownerSub: session.sub,
      email: session.email,
      fullName: parsed.data.fullName ?? session.name,
      preferredName: parsed.data.preferredName,
      homeCity: parsed.data.homeCity,
      preferredLanguage: parsed.data.preferredLanguage,
      timeZone: parsed.data.timeZone,
      theme: parsed.data.theme,
      onboardingCompleted: parsed.data.onboardingCompleted,
      createdAtISO: existingTemp?.profile?.createdAtISO ?? nowISO,
      updatedAtISO: nowISO,
    };

    const sealedTemp = await sealTemporarySessionAccountState(session.sub, {
      profile: tempProfile,
    });

    const createdSession = await createServerSession({
      sid: session.sid,
      sub: session.sub,
      cognitoUsername: session.cognitoUsername,
      email: session.email,
      name: tempProfile.preferredName || session.name,
      emailVerified: session.emailVerified,
      onboardingCompleted: tempProfile.onboardingCompleted,
      rememberMe: session.rememberMe,
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
    });

    const response = NextResponse.json({
      ok: true,
      persistedToDatabase: false,
      storageMode: "temporary_session",
      message:
        "Saved for your current browser session only — permanent cloud storage requires Amazon DynamoDB configuration.",
      profile: stripInternalDbKeys(tempProfile),
    });
    applyTempProfileCookieToResponse(response, sealedTemp);
    applySessionCookieToResponse(response, createdSession);
    return response;
  };

  if (!dynamoTravelRepository.isConfigured) {
    return saveTemporarySessionFallback();
  }

  try {
    const saved = await dynamoTravelRepository.upsertUserProfile(session.sub, {
      email: session.email,
      fullName: parsed.data.fullName ?? session.name,
      preferredName: parsed.data.preferredName,
      homeCity: parsed.data.homeCity,
      preferredLanguage: parsed.data.preferredLanguage,
      timeZone: parsed.data.timeZone,
      theme: parsed.data.theme,
      onboardingCompleted: parsed.data.onboardingCompleted,
    });

    const createdSession = await createServerSession({
      sid: session.sid,
      sub: session.sub,
      cognitoUsername: session.cognitoUsername,
      email: session.email,
      name: saved.preferredName || session.name,
      emailVerified: session.emailVerified,
      onboardingCompleted: saved.onboardingCompleted,
      rememberMe: session.rememberMe,
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
    });

    const response = NextResponse.json({
      ok: true,
      persistedToDatabase: true,
      storageMode: "dynamodb",
      profile: stripInternalDbKeys(saved),
    });
    applySessionCookieToResponse(response, createdSession);
    return response;
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError || isDynamoUnavailableError(err)) {
      return saveTemporarySessionFallback();
    }
    if (err instanceof UnauthorizedOwnershipError) {
      return NextResponse.json(
        { code: err.code, message: err.message },
        { status: 403 }
      );
    }
    return NextResponse.json(
      { code: "SAVE_FAILED", message: "Could not save profile right now." },
      { status: 500 }
    );
  }
}
