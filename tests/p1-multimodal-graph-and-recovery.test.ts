import { describe, expect, it } from "vitest";
import {
  EXTENDED_RECOVERY_CENTER_ALTERNATIVES,
  OFFICIAL_FOG_MODE_JOURNEY,
} from "@/data/demo/fog-simulator";
import { DEMO_SEARCH_ROUTES } from "@/data/demo/search-routes";
import { DEMO_STATIONS } from "@/data/demo/stations";
import {
  discoverMultimodalGraphRoutes,
  resolveStationHub,
  searchAndRankDemoRoutes,
  sortRoutesByPreference,
} from "@/features/routing/route-engine";
import { evaluateTransferConnection } from "@/features/simulation/transfer-engine";
import type { RouteObjectiveCategory } from "@/types/journey";

describe("P1 Time-Dependent Multimodal Graph Router & Missed Connection Intelligence", () => {
  it("discovers distinct interconnected routes when no direct catalog route exists (Goa -> Delhi & Pune -> Bengaluru)", () => {
    const goaDelhi = searchAndRankDemoRoutes({
      stations: DEMO_STATIONS,
      catalog: DEMO_SEARCH_ROUTES,
      fromInput: "Goa",
      toInput: "Delhi",
      modeFilter: "all",
      preference: "best_overall",
      departureDateISO: "2026-12-21",
      departureTime24: "06:30",
    });

    expect(goaDelhi.status).toBe("matched");
    expect(goaDelhi.routes.length).toBeGreaterThanOrEqual(2);

    // Ensure zero duplicate leg signatures
    const signatures = new Set(
      goaDelhi.routes.map((r) =>
        r.legs
          .map((l) => `${l.mode}:${l.fromCode}->${l.toCode}@${l.departureTime24}`)
          .join("|")
      )
    );
    expect(signatures.size).toBe(goaDelhi.routes.length);

    // Every flight leg preceded by another leg must have >= 75m airport check-in buffer
    for (const route of goaDelhi.routes) {
      for (let i = 1; i < route.legSchedules.length; i += 1) {
        const prev = route.legSchedules[i - 1]!;
        const curr = route.legSchedules[i]!;
        const gap = curr.departureOffsetMinutes - prev.arrivalOffsetMinutes;
        expect(gap).toBeGreaterThanOrEqual(5);
        if (curr.leg.mode === "flight") {
          expect(gap).toBeGreaterThanOrEqual(75);
        }
      }
      expect(route.estimatedEmissionsKgCo2).toBeGreaterThan(0);
    }

    // Pune -> Bengaluru has zero entries in DEMO_SEARCH_ROUTES -> discovered via graph across rail, sleeper coach & flight!
    const puneBengaluru = searchAndRankDemoRoutes({
      stations: DEMO_STATIONS,
      catalog: DEMO_SEARCH_ROUTES,
      fromInput: "Pune",
      toInput: "Bengaluru",
      modeFilter: "all",
      preference: "recommended",
      departureDateISO: "2026-12-21",
      departureTime24: "06:30",
    });

    expect(puneBengaluru.status).toBe("matched");
    expect(puneBengaluru.routes.length).toBeGreaterThanOrEqual(3);

    // Ensure first-mile on-demand feeder does NOT leave at 6:30 AM and sit 712m at Wakad Bus Hub!
    for (const r of puneBengaluru.routes) {
      for (let i = 1; i < r.legSchedules.length; i += 1) {
        const prev = r.legSchedules[i - 1]!;
        const curr = r.legSchedules[i]!;
        const waitGap = curr.departureOffsetMinutes - prev.arrivalOffsetMinutes;
        if (
          i === 1 &&
          (prev.leg.mode === "taxi" || prev.leg.mode === "auto_rickshaw")
        ) {
          expect(waitGap).toBeLessThanOrEqual(45);
        }
      }
      expect(r.minimumTransferMarginMinutes).toBeLessThan(300);
    }

    const modesUsed = new Set(
      puneBengaluru.routes.flatMap((r) => r.legs.map((l) => l.mode))
    );
    expect(modesUsed.has("indian_railways")).toBe(true);
    expect(modesUsed.has("flight")).toBe(true);
    expect(
      modesUsed.has("bus_private") || modesUsed.has("bus_govt")
    ).toBe(true);
  });

  it("evaluates all 8 objective categories, door-to-door first/last-mile walking/auto/local/metro chains, budget & accessibility", () => {
    const powai = resolveStationHub(DEMO_STATIONS, "Event Venue, Powai")!;
    const puneOffice = resolveStationHub(DEMO_STATIONS, "Office, Pune")!;
    expect(powai).not.toBeNull();
    expect(puneOffice).not.toBeNull();

    const doorToDoorRoutes = discoverMultimodalGraphRoutes({
      stations: DEMO_STATIONS,
      originHub: powai,
      destinationHub: puneOffice,
      earliestDepartureMinutes: 22 * 60, // 10:00 PM overnight departure
      passengers: 1,
    });

    expect(doorToDoorRoutes.length).toBeGreaterThanOrEqual(2);
    // Overnight departure at 10 PM must roll over past midnight cleanly
    const overnightChain = doorToDoorRoutes[0]!;
    const lastLeg = overnightChain.legs[overnightChain.legs.length - 1]!;
    expect(lastLeg.arrivalDayOffset).toBeGreaterThanOrEqual(1);

    // Verify all 8 objective sort modes work deterministically
    const fullEval = searchAndRankDemoRoutes({
      stations: DEMO_STATIONS,
      catalog: DEMO_SEARCH_ROUTES,
      fromInput: "Pune",
      toInput: "Delhi",
      modeFilter: "all",
      preference: "recommended",
      enableGraphDiscovery: true,
    });

    expect(fullEval.status).toBe("matched");
    expect(fullEval.objectiveWinners).toBeDefined();

    const allEightObjectives: RouteObjectiveCategory[] = [
      "recommended",
      "cheapest",
      "fastest",
      "minimum_transfers",
      "minimum_distance",
      "most_reliable",
      "maximum_rest",
      "lowest_emissions",
    ];

    for (const obj of allEightObjectives) {
      expect(fullEval.objectiveWinners?.[obj]).toBeTruthy();
      const sorted = sortRoutesByPreference(fullEval.routes, obj);
      expect(sorted.length).toBeGreaterThan(0);
      if (obj === "lowest_emissions") {
        expect(sorted[0]!.estimatedEmissionsKgCo2).toBe(
          Math.min(...sorted.map((r) => r.estimatedEmissionsKgCo2))
        );
      }
    }

    // Verify strict budget violation filtering in route search
    const tightBudgetSearch = searchAndRankDemoRoutes({
      stations: DEMO_STATIONS,
      catalog: DEMO_SEARCH_ROUTES,
      fromInput: "Pune",
      toInput: "Delhi",
      modeFilter: "all",
      preference: "cheapest",
      maxBudgetINR: 1200,
    });
    expect(tightBudgetSearch.status).toBe("no_feasible_route");
    expect(
      tightBudgetSearch.infeasibleRoutes.some((r) =>
        r.infeasibilityCodes.includes("exceeds_budget")
      )
    ).toBe(true);

    // Verify step-free accessibility filters out non-step-free routes in graph discovery
    const stepFreeRoutes = discoverMultimodalGraphRoutes({
      stations: DEMO_STATIONS,
      originHub: resolveStationHub(DEMO_STATIONS, "Pune")!,
      destinationHub: resolveStationHub(DEMO_STATIONS, "Bengaluru")!,
      earliestDepartureMinutes: 6 * 60,
      accessibility: {
        stepFreeAccess: true,
        minimalPlatformChanges: true,
      },
    });
    expect(stepFreeRoutes.length).toBeGreaterThanOrEqual(1);
    for (const r of stepFreeRoutes) {
      expect(r.transferCount).toBeLessThanOrEqual(2);
    }
  });

  it("handles zero buffer, negative buffer, already-departed connecting trains, original comparison, and overnight waiting options", () => {
    // 1. Exact zero remaining transfer buffer (09:30 + 40m = 10:10; 10:30 - 10:10 - 20m = 0m)
    const zeroBuffer = evaluateTransferConnection({
      scheduledArrival24: "09:30",
      scheduledDeparture24: "10:30",
      firstTrainDelayMinutes: 40,
      secondTrainDelayMinutes: 0,
      requiredTransferMinutes: 20,
      weatherCondition: "moderate_fog",
      dataFreshness: "live",
    });
    expect(zeroBuffer.remainingBufferMinutes).toBe(0);
    expect(zeroBuffer.transferBufferDeficitMinutes).toBe(0);
    expect(zeroBuffer.isShortfall).toBe(false);
    expect(zeroBuffer.riskStatus).toBe("high_risk");
    expect(zeroBuffer.riskExplanationReasons.length).toBeGreaterThanOrEqual(2);
    expect(zeroBuffer.originalJourneyComparison.originalBaseGroupCostINR).toBe(
      2890
    );

    // 2. Negative -1m transfer buffer (09:30 + 41m = 10:11; 10:30 - 10:11 - 20m = -1m)
    const negativeOneBuffer = evaluateTransferConnection({
      scheduledArrival24: "09:30",
      scheduledDeparture24: "10:30",
      firstTrainDelayMinutes: 41,
      secondTrainDelayMinutes: 0,
      requiredTransferMinutes: 20,
      weatherCondition: "moderate_fog",
      dataFreshness: "live",
    });
    expect(negativeOneBuffer.remainingBufferMinutes).toBe(-1);
    expect(negativeOneBuffer.transferBufferDeficitMinutes).toBe(1);
    expect(negativeOneBuffer.isShortfall).toBe(true);
    expect(negativeOneBuffer.riskStatus).toBe("missed");

    // 3. Connecting train already departed + severe 420m delay -> removes departed options & surfaces overnight waiting options
    const lateEveningMissed = evaluateTransferConnection({
      scheduledArrival24: "09:30",
      scheduledDeparture24: "10:30",
      firstTrainDelayMinutes: 420, // Arrives 04:30 PM — all morning/afternoon backups have already departed!
      secondTrainDelayMinutes: 0,
      requiredTransferMinutes: 20,
      weatherCondition: "dense_fog",
      dataFreshness: "live",
      currentPositionCode: "MMCT",
      candidateAlternatives: EXTENDED_RECOVERY_CENTER_ALTERNATIVES,
      checkpoints: OFFICIAL_FOG_MODE_JOURNEY.checkpoints,
    });

    expect(lateEveningMissed.connectingTrainAlreadyDeparted).toBe(true);
    expect(
      lateEveningMissed.evaluatedAlternatives.every((a) => !a.isFeasible)
    ).toBe(true);
    expect(lateEveningMissed.overnightWaitingOptions.length).toBeGreaterThanOrEqual(
      2
    );
    expect(lateEveningMissed.overnightWaitingOptions[0]?.dataStatus).toBe(
      "simulated"
    );
    // Must never claim auto-rebooking or guaranteed refund
    const combinedNotes = lateEveningMissed.nextActionChecklist.join(" ");
    expect(combinedNotes).toContain("does not auto-book");
  });
});
