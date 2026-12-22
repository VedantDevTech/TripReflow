import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET as roadRouteGet } from "@/app/api/road-route/route";
import {
  findStationWithCoordinates,
  resolvePassengerAccessPoint,
} from "@/data/demo/stations";
import {
  FOG_MODE_RECOVERY_ALTERNATIVES,
  OFFICIAL_FOG_MODE_JOURNEY,
} from "@/data/demo/fog-simulator";
import { evaluateRecoveryOptions } from "@/features/recovery";
import {
  applyVerifiedRoadTransfersToRoute,
  buildRoadTransferOverrideKey,
  toRoadTransferOverride,
} from "@/features/routing/road-transfer-integration";
import {
  OPENROUTESERVICE_BASE_URL,
  clearRoadRoutingCache,
  fetchRoadOrWalkingGeometry,
  isRoadRoutableMode,
  normalizeOrsDirectionsBaseUrl,
} from "@/lib/providers/road-routing";
import type { CandidateRoute } from "@/types/journey";

const FAKE_TEST_KEY = "test_ors_secret_value_should_never_leak_999";

describe("HeiGIT OpenRouteService POST GeoJSON, Passenger Access, ORS 2010 & Recovery Integration", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    clearRoadRoutingCache();
    process.env = {
      ...originalEnv,
      ROAD_ROUTING_API_KEY: FAKE_TEST_KEY,
      ROAD_ROUTING_API_URL: OPENROUTESERVICE_BASE_URL,
      ROAD_ROUTING_DISABLED: "false",
    };
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it("upgrades deprecated OpenRouteService URLs to the current HeiGIT directions endpoint", () => {
    expect(
      normalizeOrsDirectionsBaseUrl("https://api.openrouteservice.org/v2")
    ).toBe("https://api.heigit.org/openrouteservice/v2/directions");
    expect(
      normalizeOrsDirectionsBaseUrl(
        "https://api.openrouteservice.org/v2/directions/"
      )
    ).toBe("https://api.heigit.org/openrouteservice/v2/directions");
    expect(
      normalizeOrsDirectionsBaseUrl(
        "https://api.heigit.org/openrouteservice/v2"
      )
    ).toBe("https://api.heigit.org/openrouteservice/v2/directions");
    expect(
      normalizeOrsDirectionsBaseUrl(
        "https://api.heigit.org/openrouteservice/v2/directions/"
      )
    ).toBe("https://api.heigit.org/openrouteservice/v2/directions");
  });

  it("strictly excludes railway, suburban local, metro, and flight segments from road routing", () => {
    expect(isRoadRoutableMode("walking")).toBe("walking");
    expect(isRoadRoutableMode("taxi")).toBe("driving");
    expect(isRoadRoutableMode("auto_rickshaw")).toBe("driving");
    expect(isRoadRoutableMode("shared_cab")).toBe("driving");
    expect(isRoadRoutableMode("bus_govt")).toBe("driving");
    expect(isRoadRoutableMode("bus_private")).toBe("driving");
    expect(isRoadRoutableMode("personal_vehicle")).toBe("driving");

    expect(isRoadRoutableMode("indian_railways")).toBeNull();
    expect(isRoadRoutableMode("mumbai_local")).toBeNull();
    expect(isRoadRoutableMode("metro")).toBeNull();
    expect(isRoadRoutableMode("flight")).toBeNull();
  });

  it("sends POST GeoJSON requests to HeiGIT and parses distance, duration, and road coordinates", async () => {
    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;

    const mockFetch: typeof fetch = async (input, init) => {
      capturedUrl = String(input);
      capturedInit = init;
      return new Response(
        JSON.stringify({
          type: "FeatureCollection",
          features: [
            {
              type: "Feature",
              geometry: {
                type: "LineString",
                coordinates: [
                  [73.8744, 18.5288],
                  [73.881, 18.531],
                  [73.887, 18.534],
                ],
              },
              properties: {
                summary: {
                  distance: 1410,
                  duration: 282,
                },
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/geo+json" } }
      );
    };

    const res = await fetchRoadOrWalkingGeometry({
      fromLat: 18.5288,
      fromLon: 73.8744,
      toLat: 18.534,
      toLon: 73.887,
      profile: "driving",
      fetchImpl: mockFetch,
    });

    expect(capturedUrl).toBe(
      "https://api.heigit.org/openrouteservice/v2/directions/driving-car/geojson"
    );
    expect(capturedInit?.method).toBe("POST");
    const parsedBody = JSON.parse(String(capturedInit?.body));
    expect(parsedBody.coordinates).toEqual([
      [73.8744, 18.5288],
      [73.887, 18.534],
    ]);
    expect(parsedBody.radiuses).toEqual([350, 350]);

    expect(res.ok).toBe(true);
    expect(res.geometry.geometryType).toBe("road_polyline");
    expect(res.geometry.distanceKm).toBe(1.41);
    expect(res.geometry.durationMinutes).toBe(5);
    expect(res.snapping?.requiresUserConfirmation).toBe(false);
    expect(res.provenance.dataStatus).toBe("live");
    expect(JSON.stringify(res)).not.toContain(FAKE_TEST_KEY);
  });

  it("keeps airport geographical centroids separate from verified public passenger-access coordinates", () => {
    const pnq = findStationWithCoordinates("PNQ")!;
    const access = resolvePassengerAccessPoint(pnq)!;
    expect(pnq.latitude).toBe(18.5793);
    expect(pnq.longitude).toBe(73.9089);
    expect(access.isVerifiedPublicAccess).toBe(true);
    expect(access.accessType).toBe("pickup_dropoff_zone");
    expect(access.label).toContain("AeroMall");
    expect(access.latitude).not.toBe(pnq.latitude);
    expect(access.offsetFromCentroidMeters).toBeGreaterThan(350);

    const bom = findStationWithCoordinates("BOM")!;
    expect(resolvePassengerAccessPoint(bom)?.accessType).toBe("terminal_curb");
    const del = findStationWithCoordinates("DEL")!;
    expect(resolvePassengerAccessPoint(del)?.accessType).toBe("terminal_curb");
  });

  it("retries ORS error 2010 with bounded radii and requires explicit user confirmation when snap exceeds 350 m", async () => {
    const radiiSeen: number[] = [];

    const mockFetch: typeof fetch = async (_input, init) => {
      const body = JSON.parse(String(init?.body));
      const r = body.radiuses[0] as number;
      radiiSeen.push(r);

      if (r === 350) {
        return new Response(
          JSON.stringify({
            error: {
              code: 2010,
              message:
                "Could not find routable point within a radius of 350.0 meters of specified coordinate 1: 73.9089000 18.5793000.",
            },
          }),
          { status: 404, headers: { "Content-Type": "application/json" } }
        );
      }

      // Second retry at 750 m snaps ~620 m away from raw restricted point
      return new Response(
        JSON.stringify({
          type: "FeatureCollection",
          features: [
            {
              geometry: {
                type: "LineString",
                coordinates: [
                  [73.8744, 18.5288],
                  [73.9145, 18.5812],
                ],
              },
              properties: {
                summary: { distance: 9850, duration: 1560 },
              },
            },
          ],
        }),
        { status: 200 }
      );
    };

    const unconfirmed = await fetchRoadOrWalkingGeometry({
      fromLat: 18.5288,
      fromLon: 73.8744,
      toLat: 18.5793,
      toLon: 73.9089,
      profile: "driving",
      fetchImpl: mockFetch,
    });

    expect(radiiSeen).toEqual([350, 750]);
    expect(unconfirmed.ok).toBe(true);
    expect(unconfirmed.errorCode).toBe("snap_confirmation_required");
    expect(unconfirmed.snapping?.requiresUserConfirmation).toBe(true);
    expect(unconfirmed.snapping?.maxOffsetMeters).toBeGreaterThan(350);

    // Explicitly confirmed call clears confirmation flag
    const confirmed = await fetchRoadOrWalkingGeometry({
      fromLat: 18.5288,
      fromLon: 73.8744,
      toLat: 18.5793,
      toLon: 73.9089,
      profile: "driving",
      confirmSnapOffset: true,
      fetchImpl: mockFetch,
    });
    expect(confirmed.snapping?.requiresUserConfirmation).toBe(false);
    expect(confirmed.errorCode).toBeUndefined();
  });

  it("stops honestly after 1500 m on persistent ORS error 2010 without silently substituting a distant road", async () => {
    const radiiSeen: number[] = [];
    const mockFetch: typeof fetch = async (_input, init) => {
      const body = JSON.parse(String(init?.body));
      radiiSeen.push(body.radiuses[0]);
      return new Response(
        JSON.stringify({
          error: {
            code: 2010,
            message: "Could not find routable point within radius.",
          },
        }),
        { status: 404 }
      );
    };

    const res = await fetchRoadOrWalkingGeometry({
      fromLat: 18.5288,
      fromLon: 73.8744,
      toLat: 18.5793,
      toLon: 73.9089,
      profile: "driving",
      fetchImpl: mockFetch,
    });

    expect(radiiSeen).toEqual([350, 750, 1500]);
    expect(res.ok).toBe(false);
    expect(res.errorCode).toBe("no_routable_road");
    expect(res.geometry.geometryType).toBe("schematic_station_arc");
    expect(res.provenance.dataStatus).toBe("estimated");
    expect(res.fallbackReason).toContain("ORS error 2010");
  });

  it("handles HTTP 429 quota exhaustion, 401 auth errors, and 5xx provider failures without retrying quota or leaking API keys", async () => {
    let calls429 = 0;
    const quotaRes = await fetchRoadOrWalkingGeometry({
      fromLat: 18.5288,
      fromLon: 73.8744,
      toLat: 18.54,
      toLon: 73.89,
      bypassCache: true,
      fetchImpl: async () => {
        calls429 += 1;
        return new Response("Quota exceeded", { status: 429 });
      },
    });
    expect(calls429).toBe(1);
    expect(quotaRes.errorCode).toBe("quota_exhausted");
    expect(quotaRes.provenance.dataStatus).toBe("estimated");

    const authRes = await fetchRoadOrWalkingGeometry({
      fromLat: 18.5288,
      fromLon: 73.8744,
      toLat: 18.55,
      toLon: 73.9,
      bypassCache: true,
      fetchImpl: async () =>
        new Response(`Forbidden for key ${FAKE_TEST_KEY}`, { status: 403 }),
    });
    expect(authRes.errorCode).toBe("provider_auth_failed");
    expect(JSON.stringify(authRes)).not.toContain(FAKE_TEST_KEY);

    let calls500 = 0;
    const serverRes = await fetchRoadOrWalkingGeometry({
      fromLat: 18.5288,
      fromLon: 73.8744,
      toLat: 18.56,
      toLon: 73.91,
      bypassCache: true,
      fetchImpl: async () => {
        calls500 += 1;
        return new Response("Upstream error", { status: 500 });
      },
    });
    expect(calls500).toBe(2); // Initial + 1 bounded retry
    expect(serverRes.errorCode).toBe("provider_unavailable");
  });

  it("applies verified road durations/distances to driving transfer legs and recovery while refusing unconfirmed snaps and rail legs", () => {
    const sampleRoute: CandidateRoute = {
      id: "test-route-road-rail",
      originCity: "Pune",
      destinationCity: "Mumbai",
      viaSummary: "Pune Airport Road + Rail",
      isDirectAvailable: true,
      modeCombinationLabel: "Cab + Train",
      primaryFilterCategory: ["trains"],
      legs: [
        {
          id: "leg-cab",
          mode: "taxi",
          operator: "City Cab",
          fromStation: "Pune Junction",
          fromCode: "PUNE",
          toStation: "Pune Airport",
          toCode: "PNQ",
          departureTime24: "06:00",
          arrivalTime24: "06:30",
          durationMinutes: 30,
          distanceKm: 10,
          estimatedFareINR: 260,
          pricingModel: "per_vehicle",
        },
        {
          id: "leg-rail",
          mode: "indian_railways",
          operator: "Intercity Express",
          fromStation: "Pune Junction",
          fromCode: "PUNE",
          toStation: "Mumbai Central",
          toCode: "MMCT",
          departureTime24: "07:00",
          arrivalTime24: "10:15",
          durationMinutes: 195,
          distanceKm: 192,
          estimatedFareINR: 450,
        },
      ],
      totalDurationMinutes: 255,
      totalCostINR: 710,
      totalDistanceKm: 202,
      transferCount: 1,
      minimumTransferMarginMinutes: 30,
      restOpportunityMinutes: 0,
      reliability: "high",
      reliabilityReason: "Test",
      recommendedFor: ["best_overall"],
      isIllustrativeDemo: true,
    };

    const cabKey = buildRoadTransferOverrideKey("PUNE", "PNQ", "taxi");
    const railKey = buildRoadTransferOverrideKey(
      "PUNE",
      "MMCT",
      "indian_railways"
    );

    // Unconfirmed snap (> 350 m) is NOT silently applied
    const skipped = applyVerifiedRoadTransfersToRoute(sampleRoute, {
      [cabKey]: {
        distanceKm: 12.4,
        durationMinutes: 42,
        source: "OpenRouteService HeiGIT",
        dataStatus: "live",
        requiresUserConfirmation: true,
        maxSnapOffsetMeters: 620,
      },
      [railKey]: {
        distanceKm: 999,
        durationMinutes: 999,
        source: "Should Be Ignored",
        dataStatus: "live",
      },
    });
    expect(skipped.appliedLegIds).toEqual([]);
    expect(skipped.skippedPendingConfirmationLegIds).toEqual(["leg-cab"]);
    expect(skipped.route.totalDurationMinutes).toBe(255);

    // Confirmed road override updates ONLY cab leg, never rail leg
    const applied = applyVerifiedRoadTransfersToRoute(sampleRoute, {
      [cabKey]: {
        distanceKm: 12.4,
        durationMinutes: 42,
        source: "OpenRouteService HeiGIT",
        dataStatus: "live",
        requiresUserConfirmation: false,
      },
      [railKey]: {
        distanceKm: 999,
        durationMinutes: 999,
        source: "Should Be Ignored",
        dataStatus: "live",
      },
    });
    expect(applied.appliedLegIds).toEqual(["leg-cab"]);
    expect(applied.route.legs[0]?.distanceKm).toBe(12.4);
    expect(applied.route.legs[0]?.durationMinutes).toBe(42);
    expect(applied.route.legs[1]?.distanceKm).toBe(192);
    expect(applied.route.totalDistanceKm).toBe(204.4);
    expect(applied.route.totalDurationMinutes).toBe(267);
    expect(applied.route.minimumTransferMarginMinutes).toBe(18);

    // Recovery engine honors verified road bridge duration & distance on cab intercept option
    const kalyanAlt = FOG_MODE_RECOVERY_ALTERNATIVES.find((a) =>
      a.modes.includes("taxi")
    );
    expect(kalyanAlt).toBeDefined();
    const baselineRec = evaluateRecoveryOptions({
      alternatives: [kalyanAlt!],
      riskStatus: "missed",
      firstTrainDelayMinutes: 75,
      weatherCondition: "moderate_fog",
      dataFreshness: "recent",
      checkpoints: OFFICIAL_FOG_MODE_JOURNEY.checkpoints,
      currentPositionCode: "LNL",
    });
    const longerRoadRec = evaluateRecoveryOptions({
      alternatives: [kalyanAlt!],
      riskStatus: "missed",
      firstTrainDelayMinutes: 75,
      weatherCondition: "moderate_fog",
      dataFreshness: "recent",
      checkpoints: OFFICIAL_FOG_MODE_JOURNEY.checkpoints,
      currentPositionCode: "LNL",
      verifiedRoadTransfers: {
        [kalyanAlt!.id]: {
          durationMinutes: kalyanAlt!.transferDurationMinutes + 40,
          distanceKm: 42,
          source: "OpenRouteService HeiGIT",
          requiresUserConfirmation: false,
        },
      },
    });
    expect(longerRoadRec.allEvaluated[0]!.transferSlackMinutes).toBeLessThan(
      baselineRec.allEvaluated[0]!.transferSlackMinutes
    );
    expect(longerRoadRec.allEvaluated[0]!.additionalDistanceKm).toBe(42);

    // Unconfirmed snap (> 350 m) is NOT silently applied inside Recovery Engine
    const unconfirmedRoadRec = evaluateRecoveryOptions({
      alternatives: [kalyanAlt!],
      riskStatus: "missed",
      firstTrainDelayMinutes: 75,
      weatherCondition: "moderate_fog",
      dataFreshness: "recent",
      checkpoints: OFFICIAL_FOG_MODE_JOURNEY.checkpoints,
      currentPositionCode: "LNL",
      verifiedRoadTransfers: {
        [kalyanAlt!.id]: {
          durationMinutes: kalyanAlt!.transferDurationMinutes + 90,
          distanceKm: 88,
          source: "OpenRouteService HeiGIT",
          requiresUserConfirmation: true,
        },
      },
    });
    expect(unconfirmedRoadRec.allEvaluated[0]!.transferSlackMinutes).toBe(
      baselineRec.allEvaluated[0]!.transferSlackMinutes
    );
    expect(unconfirmedRoadRec.allEvaluated[0]!.additionalDistanceKm).toBe(
      baselineRec.allEvaluated[0]!.additionalDistanceKm
    );

    // Helper skips non-road geometry cleanly
    expect(
      toRoadTransferOverride({
        ok: false,
        geometry: {
          geometryType: "schematic_station_arc",
          coordinatesLatLon: [],
          distanceKm: 5,
          durationMinutes: 10,
        },
        provenance: {
          source: "fallback",
          lastUpdatedISO: null,
          freshness: "stale",
          dataStatus: "estimated",
          coverageLimitations: [],
        },
      })
    ).toBeNull();
  });

  it("rejects non-road modes at /api/road-route without hitting upstream providers", async () => {
    const req = new NextRequest(
      "https://tripreflow.vedantai.me/api/road-route?fromStation=PUNE&toStation=MMCT&mode=indian_railways"
    );
    const res = await roadRouteGet(req);
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.errorCode).toBe("unsupported_mode");
  });
});
