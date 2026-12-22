import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import {
  CSRF_COOKIE_NAME,
  applyTempProfileCookieToResponse,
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
import type { TravelPreferencesRecord } from "@/types/account";

const preferencesPayloadSchema = z.object({
  preferredModes: z.array(
    z.enum([
      "indian_railways",
      "mumbai_local",
      "metro",
      "bus_govt",
      "bus_private",
      "flight",
      "taxi",
      "shared_cab",
      "auto_rickshaw",
      "walking",
      "personal_vehicle",
    ])
  ),
  primaryPriority: z.enum([
    "best_overall",
    "cheapest",
    "fastest",
    "minimum_transfers",
    "shortest_distance",
    "maximum_rest",
    "most_reliable",
  ]),
  preferredTransferBufferMinutes: z.number().int().min(10).max(90),
  walkingPace: z.enum(["relaxed", "standard", "brisk"]),
  luggagePreference: z.enum(["cabin_light", "medium_trolley", "heavy_family"]),
  defaultTravelClass: z
    .enum(["general", "sleeper", "ac_3tier", "ac_2tier", "economy", "business"])
    .optional(),
  defaultBudgetINR: z.number().min(0).max(500_000).optional(),
  accessibility: z.object({
    stepFreeAccess: z.boolean(),
    elevatorRequired: z.boolean(),
    minimalPlatformChanges: z.boolean(),
    wheelchairAssistance: z.boolean(),
  }),
  notifications: z.object({
    disruptionAlerts: z.boolean(),
    decisionWindowReminders: z.boolean(),
    weatherAdvisories: z.boolean(),
    departureReminders: z.boolean(),
    quietHoursDuringSleep: z.boolean(),
    channels: z.object({
      inApp: z.boolean(),
      email: z.boolean(),
      sms: z.boolean(),
    }),
  }),
  privacy: z.object({
    shareAnonymousDelayTelemetry: z.boolean(),
    allowLiveJourneyLinkSharing: z.boolean(),
  }),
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
      const preferences = await dynamoTravelRepository.getTravelPreferences(
        session.sub
      );
      return NextResponse.json({
        configured: true,
        storageMode: "dynamodb",
        preferences: preferences ? stripInternalDbKeys(preferences) : null,
      });
    } catch (err) {
      if (!isDynamoUnavailableError(err)) {
        return NextResponse.json(
          {
            code: "LOAD_FAILED",
            message: "Could not load travel preferences right now.",
          },
          { status: 500 }
        );
      }
    }
  }

  const tempState = await getTemporarySessionAccountState(session.sub);
  return NextResponse.json({
    configured: false,
    storageMode: "temporary_session",
    preferences: tempState?.preferences
      ? stripInternalDbKeys(tempState.preferences)
      : null,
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

  const parsed = preferencesPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "Invalid travel preferences.",
      },
      { status: 400 }
    );
  }

  const saveTemporaryFallback = async () => {
    const tempPreferences: TravelPreferencesRecord = {
      ownerSub: session.sub,
      ...parsed.data,
      updatedAtISO: new Date().toISOString(),
    };

    const sealedTemp = await sealTemporarySessionAccountState(session.sub, {
      preferences: tempPreferences,
    });

    const response = NextResponse.json({
      ok: true,
      persistedToDatabase: false,
      storageMode: "temporary_session",
      message:
        "Saved for your current browser session only — permanent cloud storage requires Amazon DynamoDB configuration.",
      preferences: stripInternalDbKeys(tempPreferences),
    });
    applyTempProfileCookieToResponse(response, sealedTemp);
    return response;
  };

  if (!dynamoTravelRepository.isConfigured) {
    return saveTemporaryFallback();
  }

  try {
    const saved = await dynamoTravelRepository.upsertTravelPreferences(
      session.sub,
      parsed.data
    );
    return NextResponse.json({
      ok: true,
      persistedToDatabase: true,
      storageMode: "dynamodb",
      preferences: stripInternalDbKeys(saved),
    });
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError || isDynamoUnavailableError(err)) {
      return saveTemporaryFallback();
    }
    if (err instanceof UnauthorizedOwnershipError) {
      return NextResponse.json(
        { code: err.code, message: err.message },
        { status: 403 }
      );
    }
    return NextResponse.json(
      { code: "SAVE_FAILED", message: "Could not save preferences right now." },
      { status: 500 }
    );
  }
}
