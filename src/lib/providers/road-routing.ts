import {
  buildSchematicArcPositions,
  computeHaversineKm,
} from "@/components/maps/map-types";
import { validateGeographicCoordinates } from "@/lib/providers/open-meteo-weather";
import { SlidingWindowRateLimiter } from "@/lib/providers/rate-limiter";
import type {
  ProviderDataProvenance,
  StandardizedRouteGeometry,
} from "@/lib/providers/types";

export const OSRM_PUBLIC_DEMO_BASE_URL =
  "https://router.project-osrm.org/route/v1";
export const OPENROUTESERVICE_BASE_URL =
  "https://api.openrouteservice.org/v2/directions";

const ROAD_CACHE_TTL_MS = 60 * 60 * 1000; // 60 minutes
const ROAD_TIMEOUT_MS = 4500;

export type RoadRoutingProfile = "driving" | "walking";

export interface RoadRoutingResult {
  ok: boolean;
  geometry: StandardizedRouteGeometry;
  provenance: ProviderDataProvenance;
  fallbackReason?: string;
}

const roadGeometryCache = new Map<
  string,
  { result: RoadRoutingResult; storedAtMs: number }
>();

// Strict outbound throttle for OSRM demo server (<= 45 requests / minute across server)
const osrmOutboundLimiter = new SlidingWindowRateLimiter({
  maxRequests: 45,
  windowMs: 60_000,
});

export function clearRoadRoutingCache(): void {
  roadGeometryCache.clear();
  osrmOutboundLimiter.reset();
}

function isConfiguredApiKey(raw: string | undefined): raw is string {
  if (!raw) return false;
  const trimmed = raw.trim();
  return (
    trimmed.length > 8 &&
    !trimmed.toLowerCase().includes("placeholder") &&
    !trimmed.toLowerCase().includes("replace_with")
  );
}

function buildGeodesicFallbackResult(params: {
  fromLat: number;
  fromLon: number;
  toLat: number;
  toLon: number;
  profile: RoadRoutingProfile;
  reason: string;
}): RoadRoutingResult {
  const straightKm = computeHaversineKm(
    params.fromLat,
    params.fromLon,
    params.toLat,
    params.toLon
  );
  const roadDetourFactor = params.profile === "walking" ? 1.22 : 1.28;
  const distanceKm = Math.max(0.2, Number((straightKm * roadDetourFactor).toFixed(2)));
  const speedKmh = params.profile === "walking" ? 4.8 : 34;
  const durationMinutes = Math.max(2, Math.round((distanceKm / speedKmh) * 60));

  const nowISO = new Date().toISOString();

  return {
    ok: true,
    fallbackReason: params.reason,
    geometry: {
      geometryType: "schematic_station_arc",
      coordinatesLatLon: buildSchematicArcPositions({
        fromLat: params.fromLat,
        fromLon: params.fromLon,
        toLat: params.toLat,
        toLon: params.toLon,
        curveOffset: 0.035,
      }),
      distanceKm,
      durationMinutes,
    },
    provenance: {
      source: "TripReflow Geodesic Road-Factor Estimator (Fallback)",
      lastUpdatedISO: nowISO,
      freshness: "recent",
      dataStatus: "estimated",
      coverageLimitations: [
        params.reason,
        "Uses great-circle distance × 1.28 road factor rather than turn-by-turn street geometry.",
      ],
    },
  };
}

/**
 * Resolves road or pedestrian route geometry, distance, and duration:
 * 1. Uses OpenRouteService (`ROAD_ROUTING_API_KEY`) when configured.
 * 2. Otherwise queries Project OSRM's keyless public routing endpoint under strict
 *    rate limiting, User-Agent identification, timeout, and 60-minute caching.
 * 3. Gracefully degrades to a clearly labelled `estimated` geodesic calculation
 *    whenever offline, rate-limited, or timed out.
 */
export async function fetchRoadOrWalkingGeometry(params: {
  fromLat: number;
  fromLon: number;
  toLat: number;
  toLon: number;
  profile?: RoadRoutingProfile;
  bypassCache?: boolean;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Promise<RoadRoutingResult> {
  const profile = params.profile ?? "driving";
  const fromCheck = validateGeographicCoordinates(params.fromLat, params.fromLon);
  const toCheck = validateGeographicCoordinates(params.toLat, params.toLon);

  if (!fromCheck.valid || !toCheck.valid) {
    throw new Error("Invalid origin or destination coordinates for road routing.");
  }

  const cacheKey = `${profile}:${fromCheck.lat.toFixed(4)},${fromCheck.lon.toFixed(
    4
  )}->${toCheck.lat.toFixed(4)},${toCheck.lon.toFixed(4)}`;

  const now = Date.now();
  const cached = roadGeometryCache.get(cacheKey);
  if (!params.bypassCache && cached && now - cached.storedAtMs < ROAD_CACHE_TTL_MS) {
    return cached.result;
  }

  if (process.env.ROAD_ROUTING_DISABLED === "true") {
    return buildGeodesicFallbackResult({
      fromLat: fromCheck.lat,
      fromLon: fromCheck.lon,
      toLat: toCheck.lat,
      toLon: toCheck.lon,
      profile,
      reason: "External road routing disabled via ROAD_ROUTING_DISABLED=true.",
    });
  }

  const fetchFn = params.fetchImpl ?? fetch;
  const timeoutMs = params.timeoutMs ?? ROAD_TIMEOUT_MS;
  const orsApiKey = process.env.ROAD_ROUTING_API_KEY;

  // Path A: Authorized OpenRouteService API if key is configured
  if (isConfiguredApiKey(orsApiKey)) {
    const orsProfile = profile === "walking" ? "foot-walking" : "driving-car";
    const baseUrl = (
      process.env.ROAD_ROUTING_API_URL?.trim() || OPENROUTESERVICE_BASE_URL
    ).replace(/\/+$/, "");
    const url = `${baseUrl}/${orsProfile}?start=${fromCheck.lon},${fromCheck.lat}&end=${toCheck.lon},${toCheck.lat}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchFn(url, {
        headers: {
          Accept: "application/geo+json, application/json",
          Authorization: orsApiKey.trim(),
        },
        signal: controller.signal,
        cache: "no-store",
      });
      clearTimeout(timer);

      if (res.ok) {
        const json = (await res.json()) as {
          features?: {
            geometry?: { coordinates?: [number, number][] };
            properties?: {
              summary?: { distance?: number; duration?: number };
            };
          }[];
        };
        const feat = json.features?.[0];
        const coordsLonLat = feat?.geometry?.coordinates ?? [];
        const distanceMeters = feat?.properties?.summary?.distance;
        const durationSeconds = feat?.properties?.summary?.duration;

        if (
          coordsLonLat.length >= 2 &&
          typeof distanceMeters === "number" &&
          typeof durationSeconds === "number"
        ) {
          const fetchedISO = new Date().toISOString();
          const result: RoadRoutingResult = {
            ok: true,
            geometry: {
              geometryType: "road_polyline",
              coordinatesLatLon: coordsLonLat.map(([lon, lat]) => [lat, lon]),
              distanceKm: Number((distanceMeters / 1000).toFixed(2)),
              durationMinutes: Math.max(1, Math.round(durationSeconds / 60)),
            },
            provenance: {
              source: "OpenRouteService Street Network (OpenStreetMap)",
              lastUpdatedISO: fetchedISO,
              freshness: "live",
              dataStatus: "live",
              coverageLimitations: [
                "Travel time reflects free-flow OpenStreetMap speed profiles without live toll/congestion telemetry.",
              ],
            },
          };
          roadGeometryCache.set(cacheKey, { result, storedAtMs: Date.now() });
          return result;
        }
      }
    } catch {
      clearTimeout(timer);
    }
  }

  // Path B: Keyless Project OSRM Public Routing Service (rate-limited + cached + fallback)
  const limitCheck = osrmOutboundLimiter.check("osrm-public-demo", now);
  if (!limitCheck.allowed) {
    return buildGeodesicFallbackResult({
      fromLat: fromCheck.lat,
      fromLon: fromCheck.lon,
      toLat: toCheck.lat,
      toLon: toCheck.lon,
      profile,
      reason: "OSRM demo rate-limit guard triggered; using geodesic road-factor estimate.",
    });
  }

  const osrmProfile = profile === "walking" ? "foot" : "driving";
  const osrmBase = (
    process.env.OSRM_PUBLIC_URL?.trim() || OSRM_PUBLIC_DEMO_BASE_URL
  ).replace(/\/+$/, "");
  const osrmUrl = `${osrmBase}/${osrmProfile}/${fromCheck.lon},${fromCheck.lat};${toCheck.lon},${toCheck.lat}?overview=simplified&geometries=geojson`;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchFn(osrmUrl, {
        headers: {
          Accept: "application/json",
          "User-Agent": "TripReflow/0.3 (+https://tripreflow.vedantai.me)",
        },
        signal: controller.signal,
        cache: "no-store",
      });
      clearTimeout(timer);

      if (res.status === 429) {
        return buildGeodesicFallbackResult({
          fromLat: fromCheck.lat,
          fromLon: fromCheck.lon,
          toLat: toCheck.lat,
          toLon: toCheck.lon,
          profile,
          reason: "Upstream OSRM public server returned HTTP 429.",
        });
      }

      if (!res.ok) {
        if (res.status >= 500 && attempt === 0) continue;
        break;
      }

      const json = (await res.json()) as {
        code?: string;
        routes?: {
          distance?: number;
          duration?: number;
          geometry?: { coordinates?: [number, number][] };
        }[];
      };

      const topRoute = json.routes?.[0];
      const coords = topRoute?.geometry?.coordinates ?? [];
      if (
        json.code === "Ok" &&
        coords.length >= 2 &&
        typeof topRoute?.distance === "number" &&
        typeof topRoute?.duration === "number"
      ) {
        const fetchedISO = new Date().toISOString();
        const result: RoadRoutingResult = {
          ok: true,
          geometry: {
            geometryType: "road_polyline",
            coordinatesLatLon: coords.map(([lon, lat]) => [lat, lon]),
            distanceKm: Number((topRoute.distance / 1000).toFixed(2)),
            durationMinutes: Math.max(1, Math.round(topRoute.duration / 60)),
          },
          provenance: {
            source: "Project OSRM (OpenStreetMap Road Network)",
            lastUpdatedISO: fetchedISO,
            freshness: "live",
            dataStatus: "estimated",
            coverageLimitations: [
              "Road geometry comes from OpenStreetMap; travel time is free-flow baseline without live traffic congestion.",
              "Public OSRM demo server is rate-limited for evaluation; configure ROAD_ROUTING_API_KEY (OpenRouteService) for commercial volume.",
            ],
          },
        };
        roadGeometryCache.set(cacheKey, { result, storedAtMs: Date.now() });
        return result;
      }
    } catch {
      clearTimeout(timer);
      if (attempt === 0) continue;
    }
  }

  return buildGeodesicFallbackResult({
    fromLat: fromCheck.lat,
    fromLon: fromCheck.lon,
    toLat: toCheck.lat,
    toLon: toCheck.lon,
    profile,
    reason: "External road routing provider unreachable; using local geodesic road-factor estimate.",
  });
}
