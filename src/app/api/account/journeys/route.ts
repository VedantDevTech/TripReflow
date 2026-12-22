import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  mapAccountRepositoryError,
  requireAuthenticatedApiSession,
  requireMutatingAccountApiGuard,
} from "@/lib/auth/account-api-guard";
import { dynamoTravelRepository } from "@/lib/db/dynamodb-repository";
import {
  stripInternalDbKeys,
  stripInternalDbKeysList,
} from "@/lib/db/sanitize";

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
    totalDistanceKm: z.number().min(0).max(20000).optional(),
    passengers: z.number().int().min(1).max(9).optional(),
    arrivalDeadlineISO: z.string().trim().max(64).optional(),
    optimizationPreference: z
      .enum([
        "best_overall",
        "cheapest",
        "fastest",
        "minimum_transfers",
        "shortest_distance",
        "maximum_rest",
        "most_reliable",
      ])
      .optional(),
    dataSourceStatus: z
      .enum(["live", "scheduled", "estimated", "simulated"])
      .optional(),
    dataFreshnessLabel: z.string().trim().max(80).optional(),
    intermediateStops: z.array(z.string().trim().max(80)).max(20).optional(),
    notes: z.string().trim().max(1000).optional(),
    idempotencyKey: z.string().trim().max(160).optional(),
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

const patchJourneySchema = z.object({
  journeyId: z.string().trim().min(2).max(120),
  action: z.enum(["update", "duplicate"]).default("update"),
  title: z.string().trim().min(2).max(160).optional(),
  status: lifecycleStatusSchema.optional(),
  notes: z.string().trim().max(1000).optional(),
  estimatedTotalExpenseINR: z.number().min(0).max(1_000_000).optional(),
  arrivalDeadlineISO: z.string().trim().max(64).optional(),
});

export async function GET(request: NextRequest) {
  const auth = await requireAuthenticatedApiSession();
  if (!auth.ok) return auth.response;

  if (!dynamoTravelRepository.isConfigured) {
    return NextResponse.json({ configured: false, journeys: [] });
  }

  try {
    const journeyIdParam = request.nextUrl.searchParams.get("journeyId")?.trim();
    if (journeyIdParam) {
      const details = await dynamoTravelRepository.getJourneyWithDetails(
        auth.session.sub,
        journeyIdParam
      );
      if (!details) {
        return NextResponse.json(
          { code: "NOT_FOUND", message: "Journey not found." },
          { status: 404 }
        );
      }
      return NextResponse.json({
        configured: true,
        journey: stripInternalDbKeys(details.journey),
        segments: stripInternalDbKeysList(details.segments),
        recoveryAlternatives: stripInternalDbKeysList(details.recoveryAlternatives),
      });
    }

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
      return NextResponse.json({
        configured: true,
        journeys: stripInternalDbKeysList(journeys),
      });
    }

    const journeys = await dynamoTravelRepository.listJourneys(
      auth.session.sub
    );
    return NextResponse.json({
      configured: true,
      journeys: stripInternalDbKeysList(journeys),
    });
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
    // Prevent accidental duplicate saves using idempotency key
    if (parsed.data.journey.idempotencyKey) {
      const existingList = await dynamoTravelRepository.listJourneys(
        guard.session.sub
      );
      const duplicate = existingList.find(
        (j) => j.idempotencyKey === parsed.data.journey.idempotencyKey
      );
      if (duplicate) {
        return NextResponse.json(
          {
            ok: true,
            duplicate: true,
            message: "This itinerary is already saved in My Journeys.",
            journey: stripInternalDbKeys(duplicate),
          },
          { status: 200 }
        );
      }
    }

    const saved = await dynamoTravelRepository.saveJourney(
      guard.session.sub,
      parsed.data.journey,
      parsed.data.segments
    );

    await dynamoTravelRepository
      .recordJourneyHistoryEvent(guard.session.sub, {
        eventId: `evt-${Date.now().toString(36)}`,
        journeyId: saved.journeyId,
        eventType: "journey_created",
        title: `Saved journey: ${saved.title}`,
        detail: `${saved.originCode} → ${saved.destinationCode} on ${saved.departureDateISO}`,
        occurredAtISO: new Date().toISOString(),
      })
      .catch(() => {});

    return NextResponse.json({
      ok: true,
      duplicate: false,
      journey: stripInternalDbKeys(saved),
    });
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

  const parsed = patchJourneySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "Invalid journey update.",
      },
      { status: 400 }
    );
  }

  try {
    if (parsed.data.action === "duplicate") {
      const duplicated = await dynamoTravelRepository.duplicateJourney(
        guard.session.sub,
        parsed.data.journeyId
      );
      if (!duplicated) {
        return NextResponse.json(
          { code: "NOT_FOUND", message: "Journey not found." },
          { status: 404 }
        );
      }
      return NextResponse.json({
        ok: true,
        journey: stripInternalDbKeys(duplicated),
      });
    }

    const updated = await dynamoTravelRepository.updateJourneyDetails(
      guard.session.sub,
      parsed.data.journeyId,
      {
        title: parsed.data.title,
        status: parsed.data.status,
        notes: parsed.data.notes,
        estimatedTotalExpenseINR: parsed.data.estimatedTotalExpenseINR,
        arrivalDeadlineISO: parsed.data.arrivalDeadlineISO,
      }
    );

    if (!updated) {
      return NextResponse.json(
        { code: "NOT_FOUND", message: "Journey not found." },
        { status: 404 }
      );
    }

    await dynamoTravelRepository
      .recordJourneyHistoryEvent(guard.session.sub, {
        eventId: `evt-${Date.now().toString(36)}`,
        journeyId: updated.journeyId,
        eventType: "route_updated",
        title: `Updated journey: ${updated.title}`,
        detail: `Status: ${updated.status}`,
        occurredAtISO: new Date().toISOString(),
      })
      .catch(() => {});

    return NextResponse.json({
      ok: true,
      journey: stripInternalDbKeys(updated),
    });
  } catch (err) {
    return mapAccountRepositoryError(err, "Could not update journey.");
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
