import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET as getGeocode } from "@/app/api/geocode/route";
import { POST as postWeather } from "@/app/api/weather/route";
import {
  EXTENDED_RECOVERY_CENTER_ALTERNATIVES,
  OFFICIAL_FOG_MODE_JOURNEY,
} from "@/data/demo/fog-simulator";
import { DEMO_SEARCH_ROUTES } from "@/data/demo/search-routes";
import { DEMO_STATIONS } from "@/data/demo/stations";
import { parseMissionPromptConstraints } from "@/features/assistant";
import { evaluateRecoveryOptions } from "@/features/recovery";
import {
  evaluateRouteScheduleAndFares,
  searchAndRankDemoRoutes,
} from "@/features/routing/route-engine";
import type { TravelPreference } from "@/types/journey";

describe("Phase 3C — Core Journey Intelligence, Fog Boarding Rules, Security & README Audit", () => {
  it("synthesizes multi-hop routes via intermediate hubs when no direct route exists (Nashik -> Delhi & Nashik -> Pune)", () => {
    const nashikDelhi = searchAndRankDemoRoutes({
      stations: DEMO_STATIONS,
      catalog: DEMO_SEARCH_ROUTES,
      fromInput: "Nashik",
      toInput: "Delhi",
      modeFilter: "all",
      preference: "best_overall",
      departureDateISO: "2026-12-21",
      departureTime24: "06:00",
      passengers: 2,
    });

    expect(nashikDelhi.status).toBe("matched");
    expect(nashikDelhi.routes.length).toBeGreaterThanOrEqual(2);
    for (const r of nashikDelhi.routes) {
      expect(r.isDirectAvailable).toBe(false);
      expect(r.intermediateHubs).toContain("Mumbai");
      expect(r.totalDurationMinutes).toBe(
        r.finalArrivalOffsetMinutes - r.firstDepartureOffsetMinutes
      );
      expect(r.totalDistanceKm).toBe(
        r.legs.reduce((s, l) => s + l.distanceKm, 0)
      );
      expect(r.transferCount).toBe(r.legs.length - 1);
      expect(r.minimumTransferMarginMinutes).toBeGreaterThanOrEqual(10);
    }

    const nashikPune = searchAndRankDemoRoutes({
      stations: DEMO_STATIONS,
      catalog: DEMO_SEARCH_ROUTES,
      fromInput: "Nashik",
      toInput: "Pune",
      modeFilter: "all",
      preference: "cheapest",
      departureDateISO: "2026-12-21",
      departureTime24: "06:00",
    });

    expect(nashikPune.status).toBe("matched");
    expect(nashikPune.routes.length).toBeGreaterThanOrEqual(1);
    expect(nashikPune.routes[0]?.arrivalDateISO).toBe("2026-12-22");
  });

  it("enforces strict mathematical ordering across all 6 travel preferences and nearby terminal connectors", () => {
    const preferences: TravelPreference[] = [
      "cheapest",
      "fastest",
      "minimum_transfers",
      "shortest_distance",
      "maximum_rest",
      "best_overall",
    ];

    for (const pref of preferences) {
      const res = searchAndRankDemoRoutes({
        stations: DEMO_STATIONS,
        catalog: DEMO_SEARCH_ROUTES,
        fromInput: "Pune",
        toInput: "Delhi",
        modeFilter: "all",
        preference: pref,
      });

      expect(res.routes.length).toBeGreaterThanOrEqual(3);
      const top = res.routes[0]!;
      if (pref === "cheapest") {
        expect(top.totalGroupCostINR).toBe(
          Math.min(...res.routes.map((r) => r.totalGroupCostINR))
        );
      } else if (pref === "fastest") {
        expect(top.totalDurationMinutes).toBe(
          Math.min(...res.routes.map((r) => r.totalDurationMinutes))
        );
      } else if (pref === "minimum_transfers") {
        expect(top.transferCount).toBe(
          Math.min(...res.routes.map((r) => r.transferCount))
        );
      } else if (pref === "shortest_distance") {
        expect(top.totalDistanceKm).toBe(
          Math.min(...res.routes.map((r) => r.totalDistanceKm))
        );
      } else if (pref === "maximum_rest") {
        expect(top.restOpportunityMinutes).toBe(
          Math.max(...res.routes.map((r) => r.restOpportunityMinutes))
        );
      }
    }

    // Verify every catalog route's evaluated math matches its legs 100%
    for (const route of DEMO_SEARCH_ROUTES) {
      const evaluated = evaluateRouteScheduleAndFares({
        route,
        departureDateISO: "2026-12-21",
        passengers: 1,
        deadlineOffsetMinutes: null,
      });
      expect(evaluated.totalDurationMinutes).toBe(
        evaluated.finalArrivalOffsetMinutes -
          evaluated.firstDepartureOffsetMinutes
      );
      expect(evaluated.totalDistanceKm).toBe(
        route.legs.reduce((sum, l) => sum + l.distanceKm, 0)
      );
      expect(evaluated.transferCount).toBe(route.legs.length - 1);
    }

    // Verify NearbyStationRouteAlternative includes connector distance, duration, cost & transfers
    const airportSearch = searchAndRankDemoRoutes({
      stations: DEMO_STATIONS,
      catalog: DEMO_SEARCH_ROUTES,
      fromInput: "Pune Airport",
      toInput: "Delhi",
      modeFilter: "all",
      preference: "fastest",
    });
    expect(airportSearch.status).toBe("nearby_alternatives_only");
    const fastestNearby = airportSearch.nearbyAlternatives[0]!;
    expect(fastestNearby.adjustedTotalDistanceKm).toBe(
      fastestNearby.route.totalDistanceKm + fastestNearby.connectingDistanceKm
    );
    expect(fastestNearby.adjustedTransferCount).toBe(
      fastestNearby.route.transferCount + 1
    );
    expect(fastestNearby.adjustedTotalDurationMinutes).toBe(
      Math.min(
        ...airportSearch.nearbyAlternatives.map(
          (n) => n.adjustedTotalDurationMinutes
        )
      )
    );
  });

  it("blocks intermediate train boarding at unscheduled or non-commercial halts and warns on conditional downstream boarding", () => {
    const summary = evaluateRecoveryOptions({
      alternatives: EXTENDED_RECOVERY_CENTER_ALTERNATIVES,
      riskStatus: "missed",
      firstTrainDelayMinutes: 60,
      secondTrainDelayMinutes: 0,
      weatherCondition: "moderate_fog",
      dataFreshness: "live",
      checkpoints: OFFICIAL_FOG_MODE_JOURNEY.checkpoints,
      currentPositionCode: "LNL",
    });

    // 1. Palghar (PLG) is not a scheduled stop on Leg 2 -> MUST be rejected!
    const palgharInvalid = summary.infeasibleAlternatives.find(
      (x) => x.alternative.id === "rec-palghar-unscheduled-halt-rejected"
    );
    expect(palgharInvalid).toBeDefined();
    expect(palgharInvalid?.isFeasible).toBe(false);
    expect(palgharInvalid?.boardingRuleStatus).toBe(
      "rejected_no_scheduled_halt"
    );
    expect(palgharInvalid?.infeasibilityCodes).toContain(
      "unscheduled_or_restricted_boarding_stop"
    );

    // 2. Technical signal halt (DHD, commercialBoardingAllowed = false) -> MUST be rejected!
    const technicalHaltTest = evaluateRecoveryOptions({
      alternatives: [
        {
          ...EXTENDED_RECOVERY_CENTER_ALTERNATIVES[0]!,
          id: "test-technical-halt-dhd",
          interceptBoardingStationCode: "DHD",
          alternativeDeparture24: "12:15",
        },
      ],
      riskStatus: "missed",
      firstTrainDelayMinutes: 60,
      weatherCondition: "clear",
      dataFreshness: "live",
      checkpoints: OFFICIAL_FOG_MODE_JOURNEY.checkpoints,
      currentPositionCode: "LNL",
    });
    expect(technicalHaltTest.feasibleAlternatives).toHaveLength(0);
    expect(technicalHaltTest.infeasibleAlternatives[0]?.boardingRuleStatus).toBe(
      "rejected_boarding_prohibited"
    );

    // 3. Verified halt at Vasai Road (BSR) surfaces conditional boarding warning & unverified inventory
    const vasaiValid = summary.feasibleAlternatives.find(
      (x) => x.alternative.id === "rec-kalyan-vasai-intercept"
    );
    expect(vasaiValid).toBeDefined();
    expect(vasaiValid?.boardingRuleStatus).toBe(
      "verified_halt_conditional_boarding"
    );
    expect(vasaiValid?.boardingRuleWarning).toContain("boarding station");
    expect(vasaiValid?.inventoryDisclosureLabel).toContain("Unverified");
  });

  it("parses edited Mission Planner prompts deterministically (event delay, arrival time & INR budget)", () => {
    const parsed = parseMissionPromptConstraints(
      "My evening conference ends at 11:30 PM and I must arrive before 8:15 AM tomorrow within Rs 1,250."
    );
    expect(parsed.eventDelayMinutes).toBe(90);
    expect(parsed.eventEndClockLabel).toBe("11:30 PM");
    expect(parsed.requiredArrivalMinutesFromMidnight).toBe(495);
    expect(parsed.requiredArrivalLabel).toBe("08:15 AM");
    expect(parsed.budgetLimitINR).toBe(1250);
  });

  it("enforces strict coordinate & timezone validation on POST /api/weather and safe bounds on GET /api/geocode", async () => {
    const badCoordReq = new Request("http://localhost:3001/api/weather", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        timezone: "Asia/Kolkata",
        waypoints: [
          {
            waypointId: "wp-1",
            locationName: "Invalid",
            role: "departure",
            latitude: 145.5,
            longitude: 73.8,
            expectedTimestampISO: "2026-12-21T08:00:00Z",
          },
        ],
      }),
    });
    const badCoordRes = await postWeather(badCoordReq);
    expect(badCoordRes.status).toBe(400);

    const badTzReq = new Request("http://localhost:3001/api/weather", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        timezone: "../../etc/passwd",
        waypoints: [
          {
            waypointId: "wp-1",
            locationName: "Pune",
            role: "departure",
            latitude: 18.52,
            longitude: 73.87,
            expectedTimestampISO: "2026-12-21T08:00:00Z",
          },
        ],
      }),
    });
    const badTzRes = await postWeather(badTzReq);
    expect(badTzRes.status).toBe(400);

    const geocodeReq = new NextRequest(
      "http://localhost:3001/api/geocode?q=Pune&limit=9999"
    );
    const geocodeRes = await getGeocode(geocodeReq);
    expect(geocodeRes.status).toBe(200);
    const geocodeJson = (await geocodeRes.json()) as {
      ok: boolean;
      indexedResults: unknown[];
    };
    expect(geocodeJson.ok).toBe(true);
    expect(geocodeJson.indexedResults.length).toBeLessThanOrEqual(15);
  });

  it("verifies README.md and DEMO_SCRIPT.md reflect live EC2 deployment and contain zero personal event references", () => {
    const repoRoot = process.cwd();
    const readme = fs.readFileSync(path.join(repoRoot, "README.md"), "utf8");
    const demoScript = fs.readFileSync(
      path.join(repoRoot, "docs/DEMO_SCRIPT.md"),
      "utf8"
    );

    expect(readme).toContain("https://tripreflow.vedantai.me");
    expect(readme).toContain("https://tripreflow.vedantai.me/demo");
    expect(readme).toContain("https://github.com/VedantDevTech/TripReflow");
    expect(readme).not.toContain("Pending EC2 Verification");
    expect(readme).not.toContain("Pending_Live_Verification");
    expect(readme).not.toContain("Deployment status remains marked");

    for (const docText of [readme, demoScript]) {
      expect(docText).not.toMatch(/\bIIT Bombay\b/i);
      expect(docText).not.toMatch(/\bEDM\b/i);
      expect(docText).not.toMatch(/\bTechfest\b/i);
      expect(docText).not.toMatch(/\bCoditas\b/i);
      expect(docText).not.toMatch(/\bGoogle Hackathon\b/i);
      expect(docText).not.toMatch(/\bGemini Sprint\b/i);
    }
  });
});
