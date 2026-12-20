import { describe, expect, it } from "vitest";
import { DEMO_STATIONS } from "@/data/demo/stations";
import { DEMO_SEARCH_ROUTES } from "@/data/demo/search-routes";
import {
  FOG_MODE_RECOVERY_ALTERNATIVES,
  OFFICIAL_FOG_MODE_JOURNEY,
} from "@/data/demo/fog-simulator";
import { searchAndRankDemoRoutes } from "@/features/routing/route-engine";
import { evaluateRecoveryOptions } from "@/features/recovery";
import { evaluateTransferConnection } from "@/features/simulation/transfer-engine";
import { parseClockToMinutes } from "@/lib/utils";
import type { CandidateRoute } from "@/types/journey";

describe("Nexa Audit Regression Suite", () => {
  describe("1. Arrival Deadline Bug & Infeasible Shortfall Separation", () => {
    it("returns status 'no_feasible_route' with empty routes and exact shortfalls when no route meets deadline", () => {
      // Fastest Pune -> Delhi demo route arrives same day at 15:00 (03:00 PM).
      // Setting same-day deadline to 12:00 PM must yield 0 feasible routes and 180m minimum shortfall.
      const result = searchAndRankDemoRoutes({
        stations: DEMO_STATIONS,
        catalog: DEMO_SEARCH_ROUTES,
        fromInput: "Pune",
        toInput: "Delhi",
        modeFilter: "all",
        preference: "fastest",
        departureDateISO: "2026-12-21",
        departureTime24: "07:00",
        arrivalDeadlineDateISO: "2026-12-21",
        arrivalDeadline24: "12:00",
      });

      expect(result.status).toBe("no_feasible_route");
      expect(result.routes).toHaveLength(0);
      expect(result.infeasibleRoutes).toHaveLength(3);

      // Earliest option (15:00 arrival) misses 12:00 deadline by 180 minutes
      const closest = result.infeasibleRoutes[0]!;
      expect(closest.id).toBe("pune-delhi-rail-air");
      expect(closest.infeasibilityCodes).toContain("missed_arrival_deadline");
      expect(closest.deadlineShortfallMinutes).toBe(180);

      // Overnight bus+train (08:45 AM +1 day = 1965m) misses Day 0 12:00 (720m) by 1245m, NOT treated as 08:45 Day 0!
      const busTrain = result.infeasibleRoutes.find(
        (r) => r.id === "pune-delhi-bus-train"
      )!;
      expect(busTrain.deadlineShortfallMinutes).toBe(1245);
    });
  });

  describe("2. Full Journey Dates & Midnight Rollover", () => {
    it("correctly handles overnight midnight and year-end rollovers (2026-12-31 -> 2027-01-01)", () => {
      const result = searchAndRankDemoRoutes({
        stations: DEMO_STATIONS,
        catalog: DEMO_SEARCH_ROUTES,
        fromInput: "Mumbai",
        toInput: "Pune",
        modeFilter: "all",
        preference: "best_overall",
        departureDateISO: "2026-12-31",
        departureTime24: "22:00",
        // Implicit midnight rollover: 08:45 < 22:00 rolls deadline to 2027-01-01 08:45 AM
        arrivalDeadline24: "08:45",
      });

      expect(result.status).toBe("matched");
      expect(result.routes).toHaveLength(1);

      const overnightMatch = result.routes[0]!;
      expect(overnightMatch.id).toBe("mumbai-pune-local-express-metro");
      expect(overnightMatch.departureDateISO).toBe("2026-12-31");
      expect(overnightMatch.arrivalDateISO).toBe("2027-01-01");
      // Arrives 08:04 AM (+1d) vs 08:45 AM (+1d) deadline -> +41m buffer
      expect(overnightMatch.deadlineBufferMinutes).toBe(41);

      // Morning 07:30 AM bus on 2026-12-31 already departed before 22:00
      expect(result.infeasibleRoutes).toHaveLength(1);
      expect(result.infeasibleRoutes[0]?.infeasibilityCodes).toContain(
        "departs_before_requested_time"
      );
    });

    it("auto-detects midnight rollover on legs even if explicit arrivalDayOffset was omitted", () => {
      const syntheticOvernightCatalog: CandidateRoute[] = [
        {
          id: "test-implicit-rollover",
          originCity: "Pune",
          destinationCity: "Goa",
          viaSummary: "Overnight Coach",
          isDirectAvailable: true,
          modeCombinationLabel: "Night Coach",
          primaryFilterCategory: ["all", "buses"],
          totalDurationMinutes: 450,
          totalCostINR: 1100,
          totalDistanceKm: 460,
          transferCount: 0,
          minimumTransferMarginMinutes: 0,
          restOpportunityMinutes: 360,
          reliability: "moderate",
          reliabilityReason: "Direct night coach",
          recommendedFor: ["best_overall"],
          isIllustrativeDemo: true,
          legs: [
            {
              id: "leg-night",
              mode: "bus_private",
              operator: "Konkan Sleeper (Demo)",
              fromStation: "Pune",
              fromCode: "PUNE",
              toStation: "Madgaon",
              toCode: "MAO",
              departureTime24: "23:15",
              arrivalTime24: "06:45", // No explicit arrivalDayOffset provided
              durationMinutes: 450,
              distanceKm: 460,
              estimatedFareINR: 1100,
            },
          ],
        },
      ];

      const res = searchAndRankDemoRoutes({
        stations: DEMO_STATIONS,
        catalog: syntheticOvernightCatalog,
        fromInput: "Pune",
        toInput: "Goa",
        modeFilter: "all",
        preference: "best_overall",
        departureDateISO: "2026-12-21",
        departureTime24: "22:00",
        arrivalDeadlineDateISO: "2026-12-22",
        arrivalDeadline24: "06:00", // 06:00 AM next morning -> missed by 45m
      });

      expect(res.status).toBe("no_feasible_route");
      expect(res.infeasibleRoutes[0]?.arrivalDateISO).toBe("2026-12-22");
      expect(res.infeasibleRoutes[0]?.deadlineShortfallMinutes).toBe(45);
    });
  });

  describe("3. Multiple Passengers & Vehicle-Capacity vs Per-Seat Fares", () => {
    it("scales per-seat tickets linearly while sharing cab capacity up to 4 passengers", () => {
      // Nashik -> Bengaluru multihop has: Rail ₹280 (per_passenger) + Cab ₹510 (per_vehicle, cap 4) + Flight ₹4100 (per_passenger)
      const forThreePax = searchAndRankDemoRoutes({
        stations: DEMO_STATIONS,
        catalog: DEMO_SEARCH_ROUTES,
        fromInput: "Nashik",
        toInput: "Bengaluru",
        modeFilter: "flights",
        preference: "fastest",
        passengers: 3,
      });

      expect(forThreePax.status).toBe("matched");
      const route3 = forThreePax.routes[0]!;
      // Expected: 3*280 (840) + 1*510 (510, 1 cab fits 3) + 3*4100 (12300) = ₹13,650
      expect(route3.totalGroupCostINR).toBe(13650);
      expect(route3.averageCostPerPassengerINR).toBe(4550);

      // For 5 passengers, 2 cabs are required: 5*280 (1400) + 2*510 (1020) + 5*4100 (20500) = ₹22,920
      const forFivePax = searchAndRankDemoRoutes({
        stations: DEMO_STATIONS,
        catalog: DEMO_SEARCH_ROUTES,
        fromInput: "Nashik",
        toInput: "Bengaluru",
        modeFilter: "flights",
        preference: "fastest",
        passengers: 5,
      });

      expect(forFivePax.routes[0]?.totalGroupCostINR).toBe(22920);
    });

    it("excludes recovery options whose available seat count is below passenger count", () => {
      // rec-metro-flight-bridge has availableSeatsCount = 3, rec-kalyan-vasai-intercept has 4, rec-afternoon-paschim has 14
      const forFiveTravellers = evaluateRecoveryOptions({
        alternatives: FOG_MODE_RECOVERY_ALTERNATIVES,
        riskStatus: "missed",
        firstTrainDelayMinutes: 90,
        secondTrainDelayMinutes: 0,
        weatherCondition: "clear",
        dataFreshness: "live",
        checkpoints: OFFICIAL_FOG_MODE_JOURNEY.checkpoints,
        currentPositionCode: "LNL",
        passengers: 5,
      });

      const feasibleIds = forFiveTravellers.feasibleAlternatives.map(
        (f) => f.alternative.id
      );
      expect(feasibleIds).toEqual(["rec-afternoon-paschim"]);

      const flightEval = forFiveTravellers.infeasibleAlternatives.find(
        (i) => i.alternative.id === "rec-metro-flight-bridge"
      )!;
      expect(flightEval.infeasibilityCodes).toContain("unavailable_inventory");
    });
  });

  describe("4. Mandatory Intermediate Stops (viaStop)", () => {
    it("filters strictly by intermediate hub and returns no_feasible_route when unmatched", () => {
      const viaKalyan = searchAndRankDemoRoutes({
        stations: DEMO_STATIONS,
        catalog: DEMO_SEARCH_ROUTES,
        fromInput: "Pune",
        toInput: "Delhi",
        modeFilter: "all",
        preference: "best_overall",
        departureDateISO: "2026-12-21",
        departureTime24: "07:00",
        viaStop: "Kalyan",
      });

      expect(viaKalyan.status).toBe("matched");
      expect(viaKalyan.routes).toHaveLength(1);
      expect(viaKalyan.routes[0]?.id).toBe("pune-delhi-rail-rail");
      expect(viaKalyan.infeasibleRoutes).toHaveLength(2);
      expect(viaKalyan.infeasibleRoutes[0]?.infeasibilityCodes).toContain(
        "missing_intermediate_stop"
      );

      const viaUnmatchedHub = searchAndRankDemoRoutes({
        stations: DEMO_STATIONS,
        catalog: DEMO_SEARCH_ROUTES,
        fromInput: "Pune",
        toInput: "Delhi",
        modeFilter: "all",
        preference: "best_overall",
        viaStop: "Nagpur",
      });

      expect(viaUnmatchedHub.status).toBe("no_feasible_route");
      expect(viaUnmatchedHub.routes).toHaveLength(0);
    });
  });

  describe("5. Already Departed, Unreachable Station & Dynamic Decision Deadlines", () => {
    it("computes alternative-specific decision deadlines and shifts with fog/telemetry uncertainty", () => {
      // Clear + Live (uncertainty = 0m) vs Dense Fog + Stale (uncertainty = 20 + 12 = 32m)
      const clearSim = evaluateTransferConnection({
        scheduledArrival24: "09:30",
        scheduledDeparture24: "10:30",
        firstTrainDelayMinutes: 60,
        secondTrainDelayMinutes: 0,
        requiredTransferMinutes: 20,
        weatherCondition: "clear",
        dataFreshness: "live",
        currentPositionCode: "LNL",
      });

      const fogStaleSim = evaluateTransferConnection({
        scheduledArrival24: "09:30",
        scheduledDeparture24: "10:30",
        firstTrainDelayMinutes: 60,
        secondTrainDelayMinutes: 0,
        requiredTransferMinutes: 20,
        weatherCondition: "dense_fog",
        dataFreshness: "stale",
        currentPositionCode: "LNL",
      });

      expect(clearSim.uncertaintyBufferMinutes).toBe(0);
      expect(fogStaleSim.uncertaintyBufferMinutes).toBe(32);
      // Higher uncertainty pulls the Last Safe Decision Window earlier!
      expect(fogStaleSim.decisionWindow.decisionDeadlineMinutes!).toBeLessThan(
        clearSim.decisionWindow.decisionDeadlineMinutes!
      );
    });

    it("marks intermediate station switch unreachable once train passes that station and rejects already-departed options", () => {
      // Train 1 is already at Dadar (DDR, seq 4 > Kalyan seq 2), and currentClockMinutes is 13:30 (810m)
      const lateClockEval = evaluateRecoveryOptions({
        alternatives: FOG_MODE_RECOVERY_ALTERNATIVES,
        riskStatus: "missed",
        firstTrainDelayMinutes: 180,
        secondTrainDelayMinutes: 0,
        weatherCondition: "moderate_fog",
        dataFreshness: "live",
        checkpoints: OFFICIAL_FOG_MODE_JOURNEY.checkpoints,
        currentPositionCode: "DDR",
        currentClockMinutes: parseClockToMinutes("13:30", 0), // 01:30 PM
      });

      const kalyanAlt = lateClockEval.infeasibleAlternatives.find(
        (a) => a.alternative.id === "rec-kalyan-vasai-intercept"
      )!;
      expect(kalyanAlt.infeasibilityCodes).toContain("unreachable_station");
      expect(kalyanAlt.infeasibilityCodes).toContain("already_departed");

      const paschimAlt = lateClockEval.infeasibleAlternatives.find(
        (a) => a.alternative.id === "rec-afternoon-paschim"
      )!;
      // 12:45 PM departure < 01:30 PM current clock -> already_departed!
      expect(paschimAlt.infeasibilityCodes).toContain("already_departed");

      // 02:10 PM flight also requires 50m transfer + 45m reporting from 12:15 PM DDR arrival,
      // and at 13:30 its 60m booking cutoff (13:10 - 12m fog = 12:58) has already passed!
      expect(lateClockEval.feasibleAlternatives).toHaveLength(0);
      expect(lateClockEval.primaryDecisionWindow.isExpired).toBe(true);
    });
  });

  describe("6. Both Trains Delayed Simultaneously", () => {
    it("propagates second train delay to both primary connection and same-train Vasai intercept", () => {
      const bothDelayed = evaluateTransferConnection({
        scheduledArrival24: "09:30",
        scheduledDeparture24: "10:30",
        firstTrainDelayMinutes: 110, // Arrives MMCT 11:20 AM, KYN 10:32 AM
        secondTrainDelayMinutes: 90, // Train 2 departs MMCT 12:00 PM (+20m buffer!) and Vasai 12:50 PM
        requiredTransferMinutes: 20,
        weatherCondition: "clear",
        dataFreshness: "live",
        currentPositionCode: "LNL",
      });

      // Primary connection: 12:00 PM (720) - 11:20 AM (680) - 20m = +20m buffer -> safe!
      expect(bothDelayed.remainingBufferMinutes).toBe(20);
      expect(bothDelayed.riskStatus).toBe("safe");

      // And Vasai intercept (tracksSecondTrainDelay = true) shifted from 11:20 AM to 12:50 PM (770m),
      // keeping it feasible despite +110m delay on Train 1!
      const vasaiIntercept = bothDelayed.evaluatedAlternatives.find(
        (a) => a.alternative.id === "rec-kalyan-vasai-intercept"
      )!;
      expect(vasaiIntercept.isFeasible).toBe(true);
      expect(vasaiIntercept.effectiveAlternativeDepartureFormatted).toBe(
        "12:50 PM"
      );
    });
  });

  describe("7. Recovery Arrival Deadlines, Budget Caps & Operating Days", () => {
    it("flags recovery options that exceed arrival deadline or extra budget cap", () => {
      // Suppose traveller must reach Delhi same evening by 18:00 (1080m) with max +₹5,000 budget:
      // Only the 02:10 PM flight (arrives 16:20 = 980m, ₹4,350) meets the same-day 18:00 deadline!
      // Next-morning rail options (04:20 AM +1d = 1700m, 07:10 AM +1d = 1870m) miss the 18:00 deadline.
      const sameDayDeadlineEval = evaluateRecoveryOptions({
        alternatives: FOG_MODE_RECOVERY_ALTERNATIVES,
        riskStatus: "missed",
        firstTrainDelayMinutes: 60,
        secondTrainDelayMinutes: 0,
        weatherCondition: "clear",
        dataFreshness: "live",
        checkpoints: OFFICIAL_FOG_MODE_JOURNEY.checkpoints,
        currentPositionCode: "LNL",
        maxExtraBudgetINR: 5000,
        destinationArrivalDeadlineMinutes: parseClockToMinutes("18:00", 0),
      });

      expect(
        sameDayDeadlineEval.feasibleAlternatives.map((f) => f.alternative.id)
      ).toEqual(["rec-metro-flight-bridge"]);

      const kalyanMiss = sameDayDeadlineEval.infeasibleAlternatives.find(
        (i) => i.alternative.id === "rec-kalyan-vasai-intercept"
      )!;
      expect(kalyanMiss.infeasibilityCodes).toContain(
        "exceeds_arrival_deadline"
      );
      expect(kalyanMiss.deadlineShortfallMinutes).toBe(620); // 1700 - 1080 = 620m

      // Now tighten budget to +₹1,000 as well -> flight exceeds budget by ₹3,350, leaving 0 feasible options!
      const tightBudgetAndDeadline = evaluateRecoveryOptions({
        alternatives: FOG_MODE_RECOVERY_ALTERNATIVES,
        riskStatus: "missed",
        firstTrainDelayMinutes: 60,
        secondTrainDelayMinutes: 0,
        weatherCondition: "clear",
        dataFreshness: "live",
        checkpoints: OFFICIAL_FOG_MODE_JOURNEY.checkpoints,
        currentPositionCode: "LNL",
        maxExtraBudgetINR: 1000,
        destinationArrivalDeadlineMinutes: parseClockToMinutes("18:00", 0),
      });

      expect(tightBudgetAndDeadline.feasibleAlternatives).toHaveLength(0);
      const flightOverBudget =
        tightBudgetAndDeadline.infeasibleAlternatives.find(
          (i) => i.alternative.id === "rec-metro-flight-bridge"
        )!;
      expect(flightOverBudget.infeasibilityCodes).toContain("exceeds_budget");
      expect(flightOverBudget.budgetOverrunINR).toBe(3350);
    });
  });
});
