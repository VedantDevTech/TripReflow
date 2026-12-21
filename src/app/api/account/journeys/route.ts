import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  mapAccountRepositoryError,
  requireAuthenticatedApiSession,
  requireMutatingAccountApiGuard,
} from "@/lib/auth/account-api-guard";
import { dynamoTravelRepository } from "@/lib/db/dynamodb-repository";

const transportModeSchema = z.enum([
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
]);

const lifecycleStatusSchema = z.enum([
  "saved",
  "upcoming",
  "active",
  "completed",
  "disrupted",
]);

const saveJourneyPayloadSchema = z.object({
  journey: z.object({
    journeyId: z.string().trim().min(2).max(120),
    title: z.string().trim().min(2).max(160),
    originName: z.string().trim().min(2).max(120),
    originCode: z.string().trim().min(1).max(32),
    destinationName: z.string().trim().min(2).max(120),
    destinationCode: z.string().trim().min(1).max(32),
    departureDateISO: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    departureTime24: z.string().regex(/^\d{2}:\d{2}$/),
    arrivalDateISO: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    arrivalTime24: z.string().regex(/^\d{2}:\d{2}$/),
    status: lifecycleStatusSchema,
    riskStatus: z.enum([
      "safe",
      "tight",
      "high_risk",
      "missed",
      "insufficient_data",
    ]),
    remainingTransferBufferMinutes: z.number().int(),
    estimatedTotalExpenseINR: z.number().min(0),
    resilienceScore: z.number().min(0).max(100),
    weatherSummary: z.string().trim().max(240),
    modesSummary: z.array(transportModeSchema),
    reliability: z.enum(["high", "moderate", "variable"]),
  }),
  segments: z
    .array(
      z.object({
        journeyId: z.string().trim().min(2).max(120),
        segmentId: z.string().trim().min(1).max(120),
        sequence: z.number().int().min(0).max(99),
        mode: z.union([transportModeSchema, z.literal("rest_window")]),
        operatorName: z.string().trim().min(1).max(120),
        serviceCode: z.string().trim().max(40).optional(),
        fromName: z.string().trim().min(1).max(120),
        fromCode: z.string().trim().min(1).max(32),
        toName: z.string().trim().min(1).max(120),
        toCode: z.string().trim().min(1).max(32),
        scheduledDepartureISO: z.string().min(4),
        predictedDepartureISO: z.string().min(4),
        scheduledArrivalISO: z.string().min(4),
        predictedArrivalISO: z.string().min(4),
        delayMinutes: z.number().int(),
        durationMinutes: z.number().int().min(0),
        estimatedCostINR: z.number().min(0),
        platformOrGate: z.string().trim().max(40).optional(),
        status: z.enum([
          "completed",
          "in_transit",
          "upcoming",
          "at_risk",
          "recovered",
        ]),
      })
    )
    .default([]),
});

const patchStatusSchema = z.object({
  journeyId: z.string().trim().min(2).max(120),
  status: lifecycleStatusSchema,
});

export async function GET(request: NextRequest) {
  const auth = await requireAuthenticatedApiSession();
  if (!auth.ok) return auth.response;

  if (!dynamoTravelRepository.isConfigured) {
    return NextResponse.json({ configured: false, journeys: [] });
  }

  try {
    const statusParam = request.nextUrl.searchParams.get("status");
    if (statusParam) {
      const parsedStatus = lifecycleStatusSchema.safeParse(statusParam);
      if (!parsedStatus.success) {
        return NextResponse.json(
          { code: "VALIDATION_ERROR", message: "Invalid journey status filter." },
          { status: 400 }
        );
      }
      const journeys = await dynamoTravelRepository.listJourneysByStatus(
        auth.session.sub,
        parsedStatus.data
      );
      return NextResponse.json({ configured: true, journeys });
    }

    const journeys = await dynamoTravelRepository.listJourneys(
      auth.session.sub
    );
    return NextResponse.json({ configured: true, journeys });
  } catch (err) {
    return mapAccountRepositoryError(err, "Could not load saved journeys.");
  }
}

export async function POST(request: Request) {
  const guard = await requireMutatingAccountApiGuard(request);
  if (!guard.ok) return guard.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { code: "INVALID_JSON", message: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const parsed = saveJourneyPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "Invalid journey payload.",
      },
      { status: 400 }
    );
  }

  try {
    const saved = await dynamoTravelRepository.saveJourney(
      guard.session.sub,
      parsed.data.journey,
      parsed.data.segments
    );
    return NextResponse.json({ ok: true, journey: saved });
  } catch (err) {
    return mapAccountRepositoryError(err, "Could not save journey.");
  }
}

export async function PATCH(request: Request) {
  const guard = await requireMutatingAccountApiGuard(request);
  if (!guard.ok) return guard.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { code: "INVALID_JSON", message: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const parsed = patchStatusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { code: "VALIDATION_ERROR", message: "Invalid journey status update." },
      { status: 400 }
    );
  }

  try {
    const updated = await dynamoTravelRepository.updateJourneyStatus(
      guard.session.sub,
      parsed.data.journeyId,
      parsed.data.status
    );
    if (!updated) {
      return NextResponse.json(
        { code: "NOT_FOUND", message: "Journey not found." },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true, journey: updated });
  } catch (err) {
    return mapAccountRepositoryError(err, "Could not update journey status.");
  }
}

export async function DELETE(request: NextRequest) {
  const guard = await requireMutatingAccountApiGuard(request);
  if (!guard.ok) return guard.response;

  const journeyId = request.nextUrl.searchParams.get("journeyId")?.trim();
  if (!journeyId) {
    return NextResponse.json(
      { code: "VALIDATION_ERROR", message: "Missing journeyId parameter." },
      { status: 400 }
    );
  }

  try {
    await dynamoTravelRepository.deleteJourney(guard.session.sub, journeyId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return mapAccountRepositoryError(err, "Could not delete journey.");
  }
}
