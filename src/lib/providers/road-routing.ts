import {
  buildSchematicArcPositions,
  computeHaversineKm,
} from "@/components/maps/map-types";
import {
  findStationWithCoordinates,
  resolvePassengerAccessPoint,
} from "@/data/demo/stations";
import { validateGeographicCoordinates } from "@/lib/providers/open-meteo-weather";
import { SlidingWindowRateLimiter } from "@/lib/providers/rate-limiter";
import type {
  ProviderDataProvenance,
  StandardizedRouteGeometry,
} from "@/lib/providers/types";
import type { PassengerAccessPointType, TransportMode } from "@/types/journey";

export const OSRM_PUBLIC_DEMO_BASE_URL =
  "https://router.project-osrm.org/route/v1";
export const OPENROUTESERVICE_BASE_URL =
  "https://api.heigit.org/openrouteservice/v2/directions";

/**
 * Bounded radius escalation schedule for ORS error 2010 ("Could not find routable point").
 * Stops at 1,500 m so TripReflow never silently snaps to distant or unrelated highways.
 */
export const ORS_SNAP_RADIUS_RETRY_METERS = [350, 750, 1500] as const;

/**
 * Any snap offset above 350 m (ORS default radius) requires explicit user confirmation
 * before being applied to transfer feasibility, ranking, or road geometry display.
 */
export const SIGNIFICANT_SNAP_OFFSET_METERS = 350;

const ROAD_CACHE_TTL_MS = 60 * 60 * 1000; // 60 minutes
const MAX_CACHE_ENTRIES = 500;
const ROAD_TIMEOUT_MS = 4500;

export type RoadRoutingProfile = "driving" | "walking";

export type RoadRoutingErrorCode =
  | "invalid_coordinates"
  | "disabled"
  | "no_routable_road"
  | "snap_confirmation_required"
  | "quota_exhausted"
  | "provider_auth_failed"
  | "provider_unavailable"
  | "timeout";

export interface RoadSnappingEndpointInfo {
  requestedLat: number;
  requestedLon: number;
  snappedLat: number;
  snappedLon: number;
  offsetMeters: number;
  radiusUsedMeters: number;
  usedAccessPointLabel?: string;
  accessPointType?: PassengerAccessPointType;
  centroidOffsetMeters?: number;
}

export interface RoadSnappingSummary {
  origin: RoadSnappingEndpointInfo;
  destination: RoadSnappingEndpointInfo;
  maxOffsetMeters: number;
  requiresUserConfirmation: boolean;
  confirmationReason?: string;
}

export interface RoadRoutingResult {
  ok: boolean;
  geometry: StandardizedRouteGeometry;
  provenance: ProviderDataProvenance;
  errorCode?: RoadRoutingErrorCode;
  fallbackReason?: string;
  snapping?: RoadSnappingSummary;
  attempts?: { radiusMeters: number; status: number; orsErrorCode?: number }[];
}

const roadGeometryCache = new Map<
  string,
  { result: RoadRoutingResult; storedAtMs: number }
>();

const inFlightRoadRequests = new Map<string, Promise<RoadRoutingResult>>();

// Outbound throttle aligned with OpenRouteService Basic per-minute quota
const orsOutboundLimiter = new SlidingWindowRateLimiter({
  maxRequests: 40,
  windowMs: 60_000,
});

// Strict outbound throttle for OSRM demo server (<= 45 requests / minute across server)
const osrmOutboundLimiter = new SlidingWindowRateLimiter({
  maxRequests: 45,
  windowMs: 60_000,
});

export function clearRoadRoutingCache(): void {
  roadGeometryCache.clear();
  inFlightRoadRequests.clear();
  orsOutboundLimiter.reset();
  osrmOutboundLimiter.reset();
}

function setCacheEntry(key: string, result: RoadRoutingResult): void {
  if (roadGeometryCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = roadGeometryCache.keys().next().value;
    if (oldestKey !== undefined) {
      roadGeometryCache.delete(oldestKey);
    }
  }
  roadGeometryCache.set(key, { result, storedAtMs: Date.now() });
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

function sanitizeSecretFromText(text: string, secret?: string): string {
  if (!secret || secret.trim().length < 4) return text;
  return text.split(secret.trim()).join("[REDACTED]");
}

/**
 * Maps a transport mode to its road-routing profile, or `null` for rail, metro,
 * suburban local train, and flight segments (which must NEVER use road geometry).
 */
export function isRoadRoutableMode(
  mode?: TransportMode | string
): RoadRoutingProfile | null {
  switch (mode) {
    case "walking":
      return "walking";
    case "taxi":
    case "shared_cab":
    case "auto_rickshaw":
    case "bus_govt":
    case "bus_private":
    case "personal_vehicle":
      return "driving";
    case "indian_railways":
    case "mumbai_local":
    case "metro":
    case "flight":
    default:
      return null;
  }
}

/**
 * Normalizes any OpenRouteService directions base URL onto the current HeiGIT v2
 * directions endpoint, transparently replacing deprecated `api.openrouteservice.org` hosts.
 */
export function normalizeOrsDirectionsBaseUrl(rawUrl?: string): string {
  const trimmed = (rawUrl?.trim() || OPENROUTESERVICE_BASE_URL).replace(
    /\/+$/,
    ""
  );
  // Upgrade deprecated api.openrouteservice.org endpoints to current HeiGIT host
  const upgraded = trimmed.replace(
    /^https?:\/\/api\.openrouteservice\.org(\/openrouteservice)?(\/v2)?(\/directions)?$/i,
    OPENROUTESERVICE_BASE_URL
  );
  if (/\/v2$/i.test(upgraded)) {
    return `${upgraded}/directions`;
  }
  return upgraded;
}

export function computeDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  return Math.round(computeHaversineKm(lat1, lon1, lat2, lon2) * 1000);
}

function buildGeodesicFallbackResult(params: {
  fromLat: number;
  fromLon: number;
  toLat: number;
  toLon: number;
  profile: RoadRoutingProfile;
  reason: string;
  ok?: boolean;
  errorCode?: RoadRoutingErrorCode;
  attempts?: { radiusMeters: number; status: number; orsErrorCode?: number }[];
  sourceLabel?: string;
}): RoadRoutingResult {
  const straightKm = computeHaversineKm(
    params.fromLat,
    params.fromLon,
    params.toLat,
    params.toLon
  );
  const roadDetourFactor = params.profile === "walking" ? 1.22 : 1.28;
  const distanceKm = Math.max(
    0.2,
    Number((straightKm * roadDetourFactor).toFixed(2))
  );
  const speedKmh = params.profile === "walking" ? 4.8 : 34;
  const durationMinutes = Math.max(2, Math.round((distanceKm / speedKmh) * 60));

  const nowISO = new Date().toISOString();

  return {
    ok: params.ok ?? true,
    errorCode: params.errorCode,
    fallbackReason: params.reason,
    attempts: params.attempts,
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
      source:
        params.sourceLabel ??
        "TripReflow Geodesic Road-Factor Estimator (Fallback)",
      lastUpdatedISO: nowISO,
      freshness: "recent",
      dataStatus: "estimated",
      coverageLimitations: [
        params.reason,
        "Uses great-circle distance × road factor rather than verified street geometry.",
      ],
    },
  };
}

function parseOrsErrorCode(rawText: string): {
  code?: number;
  message?: string;
} {
  try {
    const parsed = JSON.parse(rawText) as {
      error?: { code?: number; message?: string } | string;
    };
    if (parsed.error && typeof parsed.error === "object") {
      return {
        code:
          typeof parsed.error.code === "number" ? parsed.error.code : undefined,
        message:
          typeof parsed.error.message === "string"
            ? parsed.error.message
            : undefined,
      };
    }
    if (typeof parsed.error === "string") {
      return { message: parsed.error };
    }
  } catch {
    // Non-JSON error body
  }
  return {};
}

export interface RoadRoutingEndpointResolution {
  lat: number;
  lon: number;
  usedAccessPointLabel?: string;
  accessPointType?: PassengerAccessPointType;
  centroidOffsetMeters?: number;
}

/**
 * Resolves a coordinate input preferring a station's verified public passenger-access
 * entrance/pickup/drop-off point when a station ID or code is provided.
 */
export function resolveRoadEndpoint(params: {
  lat?: number | null;
  lon?: number | null;
  stationCodeOrId?: string | null;
}): RoadRoutingEndpointResolution | null {
  if (params.stationCodeOrId) {
    const station = findStationWithCoordinates(params.stationCodeOrId);
    if (station) {
      const access = resolvePassengerAccessPoint(station);
      if (access) {
        return {
          lat: access.latitude,
          lon: access.longitude,
          usedAccessPointLabel: access.label,
          accessPointType: access.accessType,
          centroidOffsetMeters: access.offsetFromCentroidMeters,
        };
      }
    }
  }

  const check = validateGeographicCoordinates(params.lat, params.lon);
  if (!check.valid) return null;
  return {
    lat: check.lat,
    lon: check.lon,
  };
}

export interface FetchRoadGeometryParams {
  fromLat: number;
  fromLon: number;
  toLat: number;
  toLon: number;
  fromStationCodeOrId?: string | null;
  toStationCodeOrId?: string | null;
  profile?: RoadRoutingProfile;
  /** Must be explicitly true to accept a snap adjustment exceeding 350 metres */
  confirmSnapOffset?: boolean;
  /** When true, avoids falling back to OSRM public demo if HeiGIT ORS returns error 2010 */
  disableOsrmFallbackOnNoRoad?: boolean;
  bypassCache?: boolean;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

async function executeOrsPostDirections(params: {
  from: RoadRoutingEndpointResolution;
  to: RoadRoutingEndpointResolution;
  profile: RoadRoutingProfile;
  orsApiKey: string;
  baseUrl: string;
  timeoutMs: number;
  confirmSnapOffset: boolean;
  fetchFn: typeof fetch;
}): Promise<{
  outcome:
    | "success"
    | "no_routable_road"
    | "quota_exhausted"
    | "auth_failed"
    | "timeout"
    | "error";
  result?: RoadRoutingResult;
  attempts: { radiusMeters: number; status: number; orsErrorCode?: number }[];
  reason?: string;
}> {
  const orsProfile =
    params.profile === "walking" ? "foot-walking" : "driving-car";
  const url = `${params.baseUrl}/${orsProfile}/geojson`;
  const attempts: {
    radiusMeters: number;
    status: number;
    orsErrorCode?: number;
  }[] = [];

  for (let i = 0; i < ORS_SNAP_RADIUS_RETRY_METERS.length; i += 1) {
    const radiusMeters = ORS_SNAP_RADIUS_RETRY_METERS[i]!;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), params.timeoutMs);

    try {
      const res = await params.fetchFn(url, {
        method: "POST",
        headers: {
          Accept: "application/geo+json, application/json",
          "Content-Type": "application/json",
          Authorization: params.orsApiKey,
        },
        body: JSON.stringify({
          coordinates: [
            [params.from.lon, params.from.lat],
            [params.to.lon, params.to.lat],
          ],
          radiuses: [radiusMeters, radiusMeters],
          instructions: false,
        }),
        signal: controller.signal,
        cache: "no-store",
      });
      clearTimeout(timer);

      if (res.status === 429) {
        attempts.push({ radiusMeters, status: 429 });
        return {
          outcome: "quota_exhausted",
          attempts,
          reason:
            "OpenRouteService rate limit / quota exhausted (HTTP 429). Please retry later.",
        };
      }

      if (res.status === 401 || res.status === 403) {
        attempts.push({ radiusMeters, status: res.status });
        return {
          outcome: "auth_failed",
          attempts,
          reason: `OpenRouteService rejected server credentials (HTTP ${res.status}).`,
        };
      }

      if (!res.ok) {
        const bodyText = await res.text().catch(() => "");
        const orsErr = parseOrsErrorCode(bodyText);
        attempts.push({
          radiusMeters,
          status: res.status,
          orsErrorCode: orsErr.code,
        });

        const isError2010 =
          orsErr.code === 2010 ||
          (orsErr.message?.toLowerCase().includes("routable point") ?? false);

        if ((res.status === 404 || res.status === 400) && isError2010) {
          // Bounded radius escalation: retry up to 1,500 m, then stop honestly
          if (i < ORS_SNAP_RADIUS_RETRY_METERS.length - 1) {
            continue;
          }
          return {
            outcome: "no_routable_road",
            attempts,
            reason: `No publicly routable ${params.profile} road found within ${radiusMeters} m (ORS error 2010). Point may lie inside a restricted zone, airfield, or railway yard.`,
          };
        }

        // Single retry on 5xx server failure
        if (res.status >= 500 && i === 0) {
          continue;
        }

        const safeMsg = sanitizeSecretFromText(
          orsErr.message || `HTTP ${res.status}`,
          params.orsApiKey
        );
        return {
          outcome: "error",
          attempts,
          reason: `OpenRouteService returned an error (${safeMsg}).`,
        };
      }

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
        coordsLonLat.length < 2 ||
        typeof distanceMeters !== "number" ||
        typeof durationSeconds !== "number"
      ) {
        attempts.push({ radiusMeters, status: res.status });
        return {
          outcome: "error",
          attempts,
          reason: "OpenRouteService returned an incomplete GeoJSON route payload.",
        };
      }

      attempts.push({ radiusMeters, status: res.status });

      const snappedStart = coordsLonLat[0]!;
      const snappedEnd = coordsLonLat[coordsLonLat.length - 1]!;
      const originOffsetMeters = computeDistanceMeters(
        params.from.lat,
        params.from.lon,
        snappedStart[1],
        snappedStart[0]
      );
      const destinationOffsetMeters = computeDistanceMeters(
        params.to.lat,
        params.to.lon,
        snappedEnd[1],
        snappedEnd[0]
      );
      const maxOffsetMeters = Math.max(
        originOffsetMeters,
        destinationOffsetMeters
      );

      const requiresUserConfirmation =
        !params.confirmSnapOffset &&
        maxOffsetMeters > SIGNIFICANT_SNAP_OFFSET_METERS;

      const farEndLabel =
        destinationOffsetMeters >= originOffsetMeters
          ? `destination (${destinationOffsetMeters} m away)`
          : `origin (${originOffsetMeters} m away)`;

      const confirmationReason =
        maxOffsetMeters > SIGNIFICANT_SNAP_OFFSET_METERS
          ? `Nearest public routable road is ${maxOffsetMeters} m from the requested ${farEndLabel} (exceeds 350 m direct-access threshold). Confirm before applying this adjusted road route.`
          : undefined;

      const fetchedISO = new Date().toISOString();
      const coverageLimitations: string[] = [
        "Travel time reflects free-flow OpenStreetMap speed profiles without live traffic congestion or tolls.",
      ];
      if (params.from.usedAccessPointLabel) {
        coverageLimitations.push(
          `Origin routed from public access point: ${params.from.usedAccessPointLabel}.`
        );
      }
      if (params.to.usedAccessPointLabel) {
        coverageLimitations.push(
          `Destination routed to public access point: ${params.to.usedAccessPointLabel}.`
        );
      }
      if (confirmationReason) {
        coverageLimitations.unshift(confirmationReason);
      }

      const snapping: RoadSnappingSummary = {
        origin: {
          requestedLat: params.from.lat,
          requestedLon: params.from.lon,
          snappedLat: snappedStart[1],
          snappedLon: snappedStart[0],
          offsetMeters: originOffsetMeters,
          radiusUsedMeters: radiusMeters,
          usedAccessPointLabel: params.from.usedAccessPointLabel,
          accessPointType: params.from.accessPointType,
          centroidOffsetMeters: params.from.centroidOffsetMeters,
        },
        destination: {
          requestedLat: params.to.lat,
          requestedLon: params.to.lon,
          snappedLat: snappedEnd[1],
          snappedLon: snappedEnd[0],
          offsetMeters: destinationOffsetMeters,
          radiusUsedMeters: radiusMeters,
          usedAccessPointLabel: params.to.usedAccessPointLabel,
          accessPointType: params.to.accessPointType,
          centroidOffsetMeters: params.to.centroidOffsetMeters,
        },
        maxOffsetMeters,
        requiresUserConfirmation,
        confirmationReason,
      };

      const result: RoadRoutingResult = {
        ok: true,
        errorCode: requiresUserConfirmation
          ? "snap_confirmation_required"
          : undefined,
        snapping,
        attempts,
        geometry: {
          geometryType: "road_polyline",
          coordinatesLatLon: coordsLonLat.map(([lon, lat]) => [lat, lon]),
          distanceKm: Number((distanceMeters / 1000).toFixed(2)),
          durationMinutes: Math.max(1, Math.round(durationSeconds / 60)),
        },
        provenance: {
          source: "OpenRouteService HeiGIT Street Network (OpenStreetMap)",
          lastUpdatedISO: fetchedISO,
          freshness: "live",
          dataStatus: "live",
          coverageLimitations,
        },
      };

      return { outcome: "success", result, attempts };
    } catch (err) {
      clearTimeout(timer);
      const isAbort =
        err instanceof Error &&
        (err.name === "AbortError" ||
          err.message.toLowerCase().includes("abort"));
      if (isAbort) {
        return {
          outcome: "timeout",
          attempts,
          reason: `OpenRouteService request timed out after ${params.timeoutMs} ms.`,
        };
      }
      if (i === 0) {
        continue;
      }
      return {
        outcome: "error",
        attempts,
        reason: "OpenRouteService could not be reached due to a network error.",
      };
    }
  }

  return {
    outcome: "error",
    attempts,
    reason: "OpenRouteService failed after bounded retries.",
  };
}

/**
 * Resolves road or pedestrian route geometry, distance, and duration:
 * 1. Prefers verified public passenger-access coordinates for stations & airports.
 * 2. Uses HeiGIT OpenRouteService POST GeoJSON (`ROAD_ROUTING_API_KEY`) when configured,
 *    with bounded radius retry (`350 → 750 → 1500 m`) for ORS error 2010 and explicit
 *    snap-offset confirmation whenever adjustment exceeds 350 m.
 * 3. Never silently substitutes distant or restricted roads.
 * 4. Falls back cleanly to rate-limited Project OSRM (only when appropriate) or a clearly
 *    labelled geodesic estimate on quota exhaustion / timeout / outages.
 */
export async function fetchRoadOrWalkingGeometry(
  params: FetchRoadGeometryParams
): Promise<RoadRoutingResult> {
  const profile = params.profile ?? "driving";
  const fromResolved = resolveRoadEndpoint({
    lat: params.fromLat,
    lon: params.fromLon,
    stationCodeOrId: params.fromStationCodeOrId,
  });
  const toResolved = resolveRoadEndpoint({
    lat: params.toLat,
    lon: params.toLon,
    stationCodeOrId: params.toStationCodeOrId,
  });

  if (!fromResolved || !toResolved) {
    throw new Error(
      "Invalid origin or destination coordinates for road routing."
    );
  }

  const cacheKey = `${profile}:${fromResolved.lat.toFixed(
    5
  )},${fromResolved.lon.toFixed(5)}->${toResolved.lat.toFixed(
    5
  )},${toResolved.lon.toFixed(5)}:confirm=${params.confirmSnapOffset ? "1" : "0"}`;

  const now = Date.now();
  const cached = roadGeometryCache.get(cacheKey);
  if (
    !params.bypassCache &&
    cached &&
    now - cached.storedAtMs < ROAD_CACHE_TTL_MS
  ) {
    return cached.result;
  }

  if (process.env.ROAD_ROUTING_DISABLED === "true") {
    return buildGeodesicFallbackResult({
      fromLat: fromResolved.lat,
      fromLon: fromResolved.lon,
      toLat: toResolved.lat,
      toLon: toResolved.lon,
      profile,
      errorCode: "disabled",
      reason: "External road routing disabled via ROAD_ROUTING_DISABLED=true.",
    });
  }

  const existingInFlight = inFlightRoadRequests.get(cacheKey);
  if (!params.bypassCache && existingInFlight) {
    return existingInFlight;
  }

  const runPromise = (async (): Promise<RoadRoutingResult> => {
    const fetchFn = params.fetchImpl ?? fetch;
    const timeoutMs = params.timeoutMs ?? ROAD_TIMEOUT_MS;
    const orsApiKey = process.env.ROAD_ROUTING_API_KEY;

    // Path A: Authorized HeiGIT OpenRouteService POST GeoJSON API
    if (isConfiguredApiKey(orsApiKey)) {
      const orsLimit = orsOutboundLimiter.check("heigit-ors-basic", Date.now());
      if (!orsLimit.allowed) {
        return buildGeodesicFallbackResult({
          fromLat: fromResolved.lat,
          fromLon: fromResolved.lon,
          toLat: toResolved.lat,
          toLon: toResolved.lon,
          profile,
          errorCode: "quota_exhausted",
          reason:
            "OpenRouteService outbound rate-limit guard triggered; using estimated road factor.",
        });
      }

      const baseUrl = normalizeOrsDirectionsBaseUrl(
        process.env.ROAD_ROUTING_API_URL
      );
      const orsResponse = await executeOrsPostDirections({
        from: fromResolved,
        to: toResolved,
        profile,
        orsApiKey: orsApiKey.trim(),
        baseUrl,
        timeoutMs,
        confirmSnapOffset: Boolean(params.confirmSnapOffset),
        fetchFn,
      });

      if (orsResponse.outcome === "success" && orsResponse.result) {
        setCacheEntry(cacheKey, orsResponse.result);
        return orsResponse.result;
      }

      // Error 2010 exhausted: NEVER silently substitute a distant road or OSRM guess!
      if (orsResponse.outcome === "no_routable_road") {
        return buildGeodesicFallbackResult({
          fromLat: fromResolved.lat,
          fromLon: fromResolved.lon,
          toLat: toResolved.lat,
          toLon: toResolved.lon,
          profile,
          ok: false,
          errorCode: "no_routable_road",
          attempts: orsResponse.attempts,
          sourceLabel:
            "No Public Road Found — Unverified Geodesic Reference Only",
          reason:
            orsResponse.reason ??
            "No publicly routable road found within maximum allowed snap radius (1,500 m).",
        });
      }

      // Quota exhaustion & auth errors: do NOT loop-retry OSRM or cache transient failure
      if (orsResponse.outcome === "quota_exhausted") {
        return buildGeodesicFallbackResult({
          fromLat: fromResolved.lat,
          fromLon: fromResolved.lon,
          toLat: toResolved.lat,
          toLon: toResolved.lon,
          profile,
          errorCode: "quota_exhausted",
          attempts: orsResponse.attempts,
          reason:
            orsResponse.reason ??
            "OpenRouteService quota exhausted (HTTP 429); using geodesic estimate.",
        });
      }

      if (orsResponse.outcome === "auth_failed") {
        return buildGeodesicFallbackResult({
          fromLat: fromResolved.lat,
          fromLon: fromResolved.lon,
          toLat: toResolved.lat,
          toLon: toResolved.lon,
          profile,
          errorCode: "provider_auth_failed",
          attempts: orsResponse.attempts,
          reason:
            orsResponse.reason ??
            "OpenRouteService authentication failed; using geodesic estimate.",
        });
      }

      if (orsResponse.outcome === "timeout") {
        return buildGeodesicFallbackResult({
          fromLat: fromResolved.lat,
          fromLon: fromResolved.lon,
          toLat: toResolved.lat,
          toLon: toResolved.lon,
          profile,
          errorCode: "timeout",
          attempts: orsResponse.attempts,
          reason:
            orsResponse.reason ??
            "OpenRouteService request timed out; using geodesic estimate.",
        });
      }

      // Other ORS server/network error -> fall through cleanly to transparent fallback
      return buildGeodesicFallbackResult({
        fromLat: fromResolved.lat,
        fromLon: fromResolved.lon,
        toLat: toResolved.lat,
        toLon: toResolved.lon,
        profile,
        errorCode: "provider_unavailable",
        attempts: orsResponse.attempts,
        reason:
          orsResponse.reason ??
          "OpenRouteService temporarily unavailable; using geodesic estimate.",
      });
    }

    // Path B: Keyless Project OSRM Public Routing Service (when no ORS key configured)
    const limitCheck = osrmOutboundLimiter.check("osrm-public-demo", Date.now());
    if (!limitCheck.allowed) {
      return buildGeodesicFallbackResult({
        fromLat: fromResolved.lat,
        fromLon: fromResolved.lon,
        toLat: toResolved.lat,
        toLon: toResolved.lon,
        profile,
        errorCode: "quota_exhausted",
        reason:
          "OSRM demo rate-limit guard triggered; using geodesic road-factor estimate.",
      });
    }

    const osrmProfile = profile === "walking" ? "foot" : "driving";
    const osrmBase = (
      process.env.OSRM_PUBLIC_URL?.trim() || OSRM_PUBLIC_DEMO_BASE_URL
    ).replace(/\/+$/, "");
    const osrmUrl = `${osrmBase}/${osrmProfile}/${fromResolved.lon},${fromResolved.lat};${toResolved.lon},${toResolved.lat}?overview=simplified&geometries=geojson`;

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
            fromLat: fromResolved.lat,
            fromLon: fromResolved.lon,
            toLat: toResolved.lat,
            toLon: toResolved.lon,
            profile,
            errorCode: "quota_exhausted",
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
          const snappedStart = coords[0]!;
          const snappedEnd = coords[coords.length - 1]!;
          const originOffsetMeters = computeDistanceMeters(
            fromResolved.lat,
            fromResolved.lon,
            snappedStart[1],
            snappedStart[0]
          );
          const destinationOffsetMeters = computeDistanceMeters(
            toResolved.lat,
            toResolved.lon,
            snappedEnd[1],
            snappedEnd[0]
          );
          const maxOffsetMeters = Math.max(
            originOffsetMeters,
            destinationOffsetMeters
          );
          const requiresUserConfirmation =
            !params.confirmSnapOffset &&
            maxOffsetMeters > SIGNIFICANT_SNAP_OFFSET_METERS;

          const fetchedISO = new Date().toISOString();
          const result: RoadRoutingResult = {
            ok: true,
            errorCode: requiresUserConfirmation
              ? "snap_confirmation_required"
              : undefined,
            snapping: {
              origin: {
                requestedLat: fromResolved.lat,
                requestedLon: fromResolved.lon,
                snappedLat: snappedStart[1],
                snappedLon: snappedStart[0],
                offsetMeters: originOffsetMeters,
                radiusUsedMeters: maxOffsetMeters,
                usedAccessPointLabel: fromResolved.usedAccessPointLabel,
                accessPointType: fromResolved.accessPointType,
                centroidOffsetMeters: fromResolved.centroidOffsetMeters,
              },
              destination: {
                requestedLat: toResolved.lat,
                requestedLon: toResolved.lon,
                snappedLat: snappedEnd[1],
                snappedLon: snappedEnd[0],
                offsetMeters: destinationOffsetMeters,
                radiusUsedMeters: maxOffsetMeters,
                usedAccessPointLabel: toResolved.usedAccessPointLabel,
                accessPointType: toResolved.accessPointType,
                centroidOffsetMeters: toResolved.centroidOffsetMeters,
              },
              maxOffsetMeters,
              requiresUserConfirmation,
              confirmationReason: requiresUserConfirmation
                ? `Nearest routable road is ${maxOffsetMeters} m from the requested point (> 350 m). Confirm before applying.`
                : undefined,
            },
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
                "Public OSRM demo server is rate-limited for evaluation; configure ROAD_ROUTING_API_KEY (OpenRouteService HeiGIT) for commercial volume.",
              ],
            },
          };
          setCacheEntry(cacheKey, result);
          return result;
        }
      } catch {
        clearTimeout(timer);
        if (attempt === 0) continue;
      }
    }

    return buildGeodesicFallbackResult({
      fromLat: fromResolved.lat,
      fromLon: fromResolved.lon,
      toLat: toResolved.lat,
      toLon: toResolved.lon,
      profile,
      errorCode: "provider_unavailable",
      reason:
        "External road routing provider unreachable; using local geodesic road-factor estimate.",
    });
  })();

  inFlightRoadRequests.set(cacheKey, runPromise);
  try {
    return await runPromise;
  } finally {
    inFlightRoadRequests.delete(cacheKey);
  }
}
