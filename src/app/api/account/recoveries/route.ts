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

const recoveryAlternativeSchema = z.object({
  journeyId: z.string().trim().min(1).max(120),
  alternativeId: z.string().trim().min(1).max(120),
  title: z.string().trim().min(2).max(160),
  switchingStationName: z.string().trim().min(1).max(120),
  switchingStationCode: z.string().trim().min(1).max(32),
  departureTimeLabel: z.string().trim().min(1).max(60),
  arrivalTimeLabel: z.string().trim().min(1).max(60),
  additionalCostINR: z.number(),
  decisionDeadlineLabel: z.string().trim().min(1).max(80),
  modes: z.array(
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
  isSelected: z.boolean().default(false),
  summary: z.string().trim().max(400),
});

export async function GET(request: NextRequest) {
  const auth = await requireAuthenticatedApiSession();
  if (!auth.ok) return auth.response;

  if (!dynamoTravelRepository.isConfigured) {
    return NextResponse.json({ configured: false, recoveries: [] });
  }

  const journeyId = request.nextUrl.searchParams.get("journeyId")?.trim() || undefined;

  try {
    const recoveries =
      await dynamoTravelRepository.listSavedRecoveryAlternatives(
        auth.session.sub,
        journeyId
      );
    return NextResponse.json({
      configured: true,
      recoveries: stripInternalDbKeysList(recoveries),
    });
  } catch (err) {
    return mapAccountRepositoryError(
      err,
      "Could not load saved recovery alternatives."
    );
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

  const parsed = recoveryAlternativeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message:
          parsed.error.issues[0]?.message ?? "Invalid recovery alternative.",
      },
      { status: 400 }
    );
  }

  try {
    const saved = await dynamoTravelRepository.saveRecoveryAlternative(
      guard.session.sub,
      parsed.data
    );
    return NextResponse.json({
      ok: true,
      recovery: stripInternalDbKeys(saved),
    });
  } catch (err) {
    return mapAccountRepositoryError(
      err,
      "Could not save recovery alternative."
    );
  }
}

export async function DELETE(request: NextRequest) {
  const guard = await requireMutatingAccountApiGuard(request);
  if (!guard.ok) return guard.response;

  const journeyId = request.nextUrl.searchParams.get("journeyId")?.trim();
  const alternativeId = request.nextUrl.searchParams.get("alternativeId")?.trim();
  if (!journeyId || !alternativeId) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message: "Both journeyId and alternativeId are required.",
      },
      { status: 400 }
    );
  }

  try {
    await dynamoTravelRepository.deleteRecoveryAlternative(
      guard.session.sub,
      journeyId,
      alternativeId
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    return mapAccountRepositoryError(
      err,
      "Could not delete recovery alternative."
    );
  }
}
