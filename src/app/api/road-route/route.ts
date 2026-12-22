import { NextResponse, type NextRequest } from "next/server";
import { validateGeographicCoordinates } from "@/lib/providers/open-meteo-weather";
import {
  SlidingWindowRateLimiter,
  extractClientRateLimitKey,
} from "@/lib/providers/rate-limiter";
import { fetchRoadOrWalkingGeometry } from "@/lib/providers/road-routing";

const roadApiClientLimiter = new SlidingWindowRateLimiter({
  maxRequests: 60,
  windowMs: 60_000,
});

/**
 * GET /api/road-route?fromLat=18.5289&fromLon=73.8744&toLat=18.5793&toLon=73.9089&profile=driving
 * Returns road or pedestrian route geometry, distance, duration, and full provenance metadata.
 */
export async function GET(request: NextRequest) {
  const clientKey = extractClientRateLimitKey(request);
  const limitCheck = roadApiClientLimiter.check(clientKey);
  if (!limitCheck.allowed) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: "rate_limited",
        errorMessage: "Too many road-routing requests. Please retry shortly.",
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(Math.ceil(limitCheck.retryAfterMs / 1000)),
        },
      }
    );
  }

  const fromCheck = validateGeographicCoordinates(
    request.nextUrl.searchParams.get("fromLat"),
    request.nextUrl.searchParams.get("fromLon")
  );
  const toCheck = validateGeographicCoordinates(
    request.nextUrl.searchParams.get("toLat"),
    request.nextUrl.searchParams.get("toLon")
  );

  if (!fromCheck.valid || !toCheck.valid) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: "invalid_coordinates",
        errorMessage:
          "Valid finite fromLat, fromLon, toLat, and toLon query parameters are required.",
      },
      { status: 400 }
    );
  }

  const rawProfile = request.nextUrl.searchParams.get("profile");
  const profile = rawProfile === "walking" ? "walking" : "driving";

  try {
    const result = await fetchRoadOrWalkingGeometry({
      fromLat: fromCheck.lat,
      fromLon: fromCheck.lon,
      toLat: toCheck.lat,
      toLon: toCheck.lon,
      profile,
    });

    return NextResponse.json(
      {
        ok: true,
        geometry: result.geometry,
        provenance: result.provenance,
      },
      {
        headers: { "Cache-Control": "private, max-age=300" },
      }
    );
  } catch {
    return NextResponse.json(
      {
        ok: false,
        errorCode: "routing_failed",
        errorMessage: "Unable to compute road geometry right now.",
      },
      { status: 503 }
    );
  }
}
