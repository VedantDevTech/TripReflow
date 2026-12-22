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

const favouriteSchema = z.object({
  locationId: z.string().trim().min(1).max(120),
  name: z.string().trim().min(1).max(140),
  city: z.string().trim().min(1).max(80),
  stationCode: z.string().trim().max(24).optional(),
  category: z.enum([
    "city",
    "railway_station",
    "bus_terminal",
    "airport",
    "metro_station",
    "locality",
    "interchange",
    "landmark",
    "educational_institution",
    "office",
    "hotel",
    "custom_pin",
    "route",
  ]),
  tag: z.enum(["home", "work", "frequent", "custom"]).default("frequent"),
  routeOriginName: z.string().trim().max(120).optional(),
  routeOriginCode: z.string().trim().max(24).optional(),
  routeDestinationName: z.string().trim().max(120).optional(),
  routeDestinationCode: z.string().trim().max(24).optional(),
  notes: z.string().trim().max(200).optional(),
});

export async function GET() {
  const auth = await requireAuthenticatedApiSession();
  if (!auth.ok) return auth.response;

  if (!dynamoTravelRepository.isConfigured) {
    return NextResponse.json({ configured: false, favourites: [] });
  }

  try {
    const favourites = await dynamoTravelRepository.listFavouriteDestinations(
      auth.session.sub
    );
    return NextResponse.json({
      configured: true,
      favourites: stripInternalDbKeysList(favourites),
    });
  } catch (err) {
    return mapAccountRepositoryError(
      err,
      "Could not load favourite destinations."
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

  const parsed = favouriteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message:
          parsed.error.issues[0]?.message ?? "Invalid favourite destination.",
      },
      { status: 400 }
    );
  }

  try {
    const saved = await dynamoTravelRepository.upsertFavouriteDestination(
      guard.session.sub,
      parsed.data
    );
    return NextResponse.json({
      ok: true,
      favourite: stripInternalDbKeys(saved),
    });
  } catch (err) {
    return mapAccountRepositoryError(
      err,
      "Could not save favourite destination."
    );
  }
}

export async function DELETE(request: NextRequest) {
  const guard = await requireMutatingAccountApiGuard(request);
  if (!guard.ok) return guard.response;

  const locationId = request.nextUrl.searchParams.get("locationId")?.trim();
  if (!locationId) {
    return NextResponse.json(
      { code: "VALIDATION_ERROR", message: "Missing locationId parameter." },
      { status: 400 }
    );
  }

  try {
    await dynamoTravelRepository.removeFavouriteDestination(
      guard.session.sub,
      locationId
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    return mapAccountRepositoryError(
      err,
      "Could not remove favourite destination."
    );
  }
}
