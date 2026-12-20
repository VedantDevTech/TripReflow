import { NextResponse, type NextRequest } from "next/server";
import { searchLocationsWithOpenMeteoGeocoding } from "@/lib/providers/geocoding";

/**
 * GET /api/geocode?q=Vadodara&limit=8
 * Combines local verified station index with Open-Meteo's official city geocoding API.
 */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q") ?? "";
  const limitParam = Number(request.nextUrl.searchParams.get("limit") ?? "8");
  const limit = Number.isFinite(limitParam) ? limitParam : 8;

  const results = await searchLocationsWithOpenMeteoGeocoding({
    query: q,
    limit,
  });

  return NextResponse.json(
    {
      ok: true,
      ...results,
    },
    {
      headers: { "Cache-Control": "private, max-age=120" },
    }
  );
}
