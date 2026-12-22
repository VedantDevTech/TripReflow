import { NextResponse, type NextRequest } from "next/server";
import { validateGeographicCoordinates } from "@/lib/providers/open-meteo-weather";
import {
  SlidingWindowRateLimiter,
  extractClientRateLimitKey,
} from "@/lib/providers/rate-limiter";
import {
  fetchRoadOrWalkingGeometry,
  isRoadRoutableMode,
  resolveRoadEndpoint,
} from "@/lib/providers/road-routing";

const roadApiClientLimiter = new SlidingWindowRateLimiter({
  maxRequests: 60,
  windowMs: 60_000,
});

/**
 * GET /api/road-route
 * Supports direct coordinates (`fromLat`, `fromLon`, `toLat`, `toLon`) AND/OR
 * verified station access points (`fromStation`, `toStation`).
 * Optional: `profile=driving|walking`, `mode=<TransportMode>`, `confirmSnap=true`.
 *
 * Security: `ROAD_ROUTING_API_KEY` stays strictly server-side and is never returned or logged.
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

  const sp = request.nextUrl.searchParams;
  const rawMode = sp.get("mode");
  if (rawMode) {
    const modeProfile = isRoadRoutableMode(rawMode);
    if (!modeProfile) {
      return NextResponse.json(
        {
          ok: false,
          errorCode: "unsupported_mode",
          errorMessage: `Road routing is not applicable to ${rawMode} segments (rail, metro, and flight corridors use station/airport arcs).`,
        },
        { status: 400 }
      );
    }
  }

  const fromStation = sp.get("fromStation");
  const toStation = sp.get("toStation");

  const fromResolved = resolveRoadEndpoint({
    lat: sp.get("fromLat") ? Number(sp.get("fromLat")) : null,
    lon: sp.get("fromLon") ? Number(sp.get("fromLon")) : null,
    stationCodeOrId: fromStation,
  });
  const toResolved = resolveRoadEndpoint({
    lat: sp.get("toLat") ? Number(sp.get("toLat")) : null,
    lon: sp.get("toLon") ? Number(sp.get("toLon")) : null,
    stationCodeOrId: toStation,
  });

  // Fallback check for explicit invalid coordinates
  const fromValid =
    fromResolved !== null &&
    validateGeographicCoordinates(fromResolved.lat, fromResolved.lon).valid;
  const toValid =
    toResolved !== null &&
    validateGeographicCoordinates(toResolved.lat, toResolved.lon).valid;

  if (!fromValid || !toValid || !fromResolved || !toResolved) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: "invalid_coordinates",
        errorMessage:
          "Valid origin and destination coordinates or known station codes are required.",
      },
      { status: 400 }
    );
  }

  const rawProfile = sp.get("profile");
  const profile =
    rawProfile === "walking" || rawMode === "walking" ? "walking" : "driving";
  const confirmSnapOffset =
    sp.get("confirmSnap") === "true" || sp.get("confirmSnap") === "1";

  try {
    const result = await fetchRoadOrWalkingGeometry({
      fromLat: fromResolved.lat,
      fromLon: fromResolved.lon,
      toLat: toResolved.lat,
      toLon: toResolved.lon,
      fromStationCodeOrId: fromStation,
      toStationCodeOrId: toStation,
      profile,
      confirmSnapOffset,
    });

    return NextResponse.json(
      {
        ok: result.ok,
        errorCode: result.errorCode,
        fallbackReason: result.fallbackReason,
        geometry: result.geometry,
        provenance: result.provenance,
        snapping: result.snapping,
      },
      {
        status: result.errorCode === "no_routable_road" ? 422 : 200,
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
