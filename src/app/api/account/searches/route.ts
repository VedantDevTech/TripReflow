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

const recordSearchSchema = z.object({
  searchId: z.string().trim().min(2).max(80),
  originCode: z.string().trim().min(1).max(32),
  originName: z.string().trim().min(1).max(120),
  destinationCode: z.string().trim().min(1).max(32),
  destinationName: z.string().trim().min(1).max(120),
  intermediateStopCodes: z.array(z.string().trim().max(32)).max(6).default([]),
  departureDateISO: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  departureTime24: z.string().regex(/^\d{2}:\d{2}$/),
  passengers: z.number().int().min(1).max(9),
  preference: z.enum([
    "best_overall",
    "cheapest",
    "fastest",
    "minimum_transfers",
    "shortest_distance",
    "maximum_rest",
    "most_reliable",
  ]),
  modeFilter: z.string().trim().min(1).max(32),
});

export async function GET(request: NextRequest) {
  const auth = await requireAuthenticatedApiSession();
  if (!auth.ok) return auth.response;

  if (!dynamoTravelRepository.isConfigured) {
    return NextResponse.json({ configured: false, searches: [] });
  }

  const limitRaw = Number(request.nextUrl.searchParams.get("limit") ?? 15);
  const limit = Number.isFinite(limitRaw) ? limitRaw : 15;

  try {
    const searches = await dynamoTravelRepository.listRecentSearches(
      auth.session.sub,
      limit
    );
    return NextResponse.json({
      configured: true,
      searches: stripInternalDbKeysList(searches),
    });
  } catch (err) {
    return mapAccountRepositoryError(err, "Could not load recent searches.");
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

  const parsed = recordSearchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "Invalid search entry.",
      },
      { status: 400 }
    );
  }

  try {
    const saved = await dynamoTravelRepository.recordRecentSearch(
      guard.session.sub,
      parsed.data
    );
    return NextResponse.json({
      ok: true,
      search: stripInternalDbKeys(saved),
    });
  } catch (err) {
    return mapAccountRepositoryError(err, "Could not record recent search.");
  }
}

export async function DELETE(request: NextRequest) {
  const guard = await requireMutatingAccountApiGuard(request);
  if (!guard.ok) return guard.response;

  const clearAll = request.nextUrl.searchParams.get("clearAll") === "1";

  try {
    if (clearAll) {
      const deletedCount = await dynamoTravelRepository.clearAllRecentSearches(
        guard.session.sub
      );
      return NextResponse.json({ ok: true, deletedCount });
    }

    const searchId = request.nextUrl.searchParams.get("searchId")?.trim();
    const searchedAtISO = request.nextUrl.searchParams
      .get("searchedAtISO")
      ?.trim();

    if (!searchId || !searchedAtISO) {
      return NextResponse.json(
        {
          code: "VALIDATION_ERROR",
          message: "Provide clearAll=1 or both searchId and searchedAtISO.",
        },
        { status: 400 }
      );
    }

    await dynamoTravelRepository.deleteRecentSearch(
      guard.session.sub,
      searchedAtISO,
      searchId
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    return mapAccountRepositoryError(err, "Could not delete search history.");
  }
}
