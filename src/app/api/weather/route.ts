import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  evaluateRouteWeatherExposure,
  evaluateWeatherExposure,
} from "@/features/weather";
import {
  fetchOpenMeteoWeather,
  validateGeographicCoordinates,
} from "@/lib/providers/open-meteo-weather";

const routeWeatherRequestSchema = z.object({
  timezone: z.string().trim().optional(),
  bypassCache: z.boolean().optional(),
  waypoints: z
    .array(
      z.object({
        waypointId: z.string().min(1),
        locationName: z.string().min(1),
        stationCode: z.string().optional(),
        role: z.enum(["departure", "intermediate", "interchange", "arrival"]),
        latitude: z.number(),
        longitude: z.number(),
        expectedTimestampISO: z.string().min(10),
      })
    )
    .min(1)
    .max(12),
});

/**
 * GET /api/weather?lat=18.5289&lon=73.8744&name=Pune+Junction&tz=Asia/Kolkata&refresh=0
 * Server-side Open-Meteo forecast & Winter Weather Intelligence endpoint.
 */
export async function GET(request: NextRequest) {
  const latRaw = request.nextUrl.searchParams.get("lat");
  const lonRaw = request.nextUrl.searchParams.get("lon");
  const name = request.nextUrl.searchParams.get("name") || "Selected location";
  const tz = request.nextUrl.searchParams.get("tz") || "Asia/Kolkata";
  const bypassCache = request.nextUrl.searchParams.get("refresh") === "1";

  const coordCheck = validateGeographicCoordinates(latRaw, lonRaw);
  if (!coordCheck.valid) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: "invalid_coordinates",
        errorMessage: coordCheck.reason,
      },
      { status: 400 }
    );
  }

  const forecast = await fetchOpenMeteoWeather({
    latitude: coordCheck.lat,
    longitude: coordCheck.lon,
    timezone: tz,
    bypassCache,
  });

  const advisory = evaluateWeatherExposure({
    visibilityMeters: forecast.current?.visibilityMeters ?? null,
    precipitationMm: forecast.current?.precipitationMm ?? null,
    rainMm: forecast.current?.rainMm ?? null,
    snowfallCm: forecast.current?.snowfallCm ?? null,
    windSpeedKmh: forecast.current?.windSpeedKmh ?? null,
    weatherCode: forecast.current?.weatherCode ?? null,
    freshness: forecast.freshness,
    locationLabel: name,
    roleLabel: "interchange",
  });

  return NextResponse.json(
    {
      ok: forecast.ok,
      forecast,
      advisory,
    },
    {
      status: forecast.ok ? 200 : 503,
      headers: { "Cache-Control": "private, max-age=60" },
    }
  );
}

/**
 * POST /api/weather — Multi-waypoint Route-Level Weather Analysis.
 * Deduplicates coordinates across waypoints and matches each waypoint's expected travel hour.
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, errorMessage: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = routeWeatherRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        errorMessage:
          parsed.error.issues[0]?.message ?? "Invalid route waypoints payload.",
      },
      { status: 400 }
    );
  }

  const timezone = parsed.data.timezone || "Asia/Kolkata";
  const bypassCache = Boolean(parsed.data.bypassCache);

  const waypointInputs = await Promise.all(
    parsed.data.waypoints.map(async (wp) => {
      const forecast = await fetchOpenMeteoWeather({
        latitude: wp.latitude,
        longitude: wp.longitude,
        timezone,
        bypassCache,
      });
      return {
        ...wp,
        forecast,
      };
    })
  );

  const analysis = evaluateRouteWeatherExposure(waypointInputs);
  return NextResponse.json({
    ok: true,
    analysis,
    forecastsByWaypoint: Object.fromEntries(
      waypointInputs.map((w) => [w.waypointId, w.forecast])
    ),
  });
}
