import { describe, expect, it } from "vitest";
import {
  EXTENDED_RECOVERY_CENTER_ALTERNATIVES,
  OFFICIAL_FOG_MODE_JOURNEY,
} from "@/data/demo/fog-simulator";
import {
  evaluateRecoveryOptions,
  filterAndSortRecoveryAlternatives,
} from "@/features/recovery";
import {
  DEFAULT_HACKATHON_SIM_INPUT,
  simulateHackathonMission,
} from "@/features/simulation/hackathon-mission-sim";
import { parseClockToMinutes } from "@/lib/utils";

describe("Phase 3A — Nexa Review Issue A & Issue B Regressions + Shared Failure Detection", () => {
  describe("Issue A — Impossible Transport Recovery & Immutable Scheduled Departures", () => {
    it("never recommends or mutates the 12:10 AM coach when EDM +90m reaches Thane at 12:23 AM", () => {
      const disrupted = simulateHackathonMission({
        ...DEFAULT_HACKATHON_SIM_INPUT,
        edmLateMinutes: 90,
      });

      expect(disrupted.thaneArrivalClockLabel).toBe("12:23 AM");
      expect(disrupted.thaneArrivalISO).toBe("2026-12-19T00:23:00+05:30");
      expect(disrupted.missedThaneExpress).toBe(true);

      // The 12:10 AM coach must remain immutably at 12:10 AM and be rejected as already_departed
      const coach1210 = disrupted.allEvaluatedAlternatives.find(
        (alt) => alt.id === "svc-thane-1210-ac-coach"
      );
      expect(coach1210).toBeDefined();
      expect(coach1210?.boardingBreakdown.immutableScheduledDepartureLabel).toBe(
        "12:10 AM"
      );
      expect(coach1210?.isReachable).toBe(false);
      expect(coach1210?.rejectionCode).toBe("already_departed");

      // Recommended recovery must be a later, genuinely reachable fixed-schedule departure
      expect(disrupted.canRecover).toBe(true);
      expect(disrupted.recommendedOption).not.toBeNull();
      expect(disrupted.recommendedOption?.id).not.toBe("svc-thane-1210-ac-coach");
      expect(disrupted.recommendedOption?.isReachable).toBe(true);

      // Applying recovery must keep the chosen service's immutable scheduled departure intact
      const recovered = simulateHackathonMission({
        ...DEFAULT_HACKATHON_SIM_INPUT,
        edmLateMinutes: 90,
        applyRecommendedRecovery: true,
      });

      expect(recovered.appliedRecoveryOptionId).toBe(
        disrupted.recommendedOption?.id
      );
      const intercityStep = recovered.steps.find(
        (s) => s.id === "step-thane-pune-intercity"
      );
      expect(intercityStep).toBeDefined();
      // Must NOT be mutated to 12:41 AM; must match the service's immutable schedule (02:00 AM or 01:05 AM)
      expect(intercityStep?.departureClockLabel).not.toBe("12:41 AM");
      expect(intercityStep?.departureClockLabel).toBe(
        intercityStep?.scheduledDepartureClockLabel
      );
      expect(recovered.meetsReportingDeadline).toBe(true);
    });

    it("rejects the 12:10 AM coach when arrival is 11:55 PM due to exit + terminal transfer + boarding buffer", () => {
      // edmLate = 62 -> leave 23:07 -> Kanjurmarg 23:24 -> board 23:30 -> Thane 11:55 PM (1435)
      // 12:10 AM coach needs 5m exit + 10m auto + 3m walk + 7m buffer = 25m -> earliest boarding 12:20 AM > 12:10 AM!
      const res = simulateHackathonMission({
        ...DEFAULT_HACKATHON_SIM_INPUT,
        edmLateMinutes: 62,
      });

      expect(res.thaneArrivalClockLabel).toBe("11:55 PM");
      const coach1210 = res.allEvaluatedAlternatives.find(
        (alt) => alt.id === "svc-thane-1210-ac-coach"
      )!;
      expect(coach1210.isReachable).toBe(false);
      expect(coach1210.rejectionCode).toBe("insufficient_transfer_buffer");
      expect(coach1210.boardingBreakdown.earliestReachableBoardingLabel).toBe(
        "12:20 AM"
      );
      expect(coach1210.boardingBreakdown.immutableScheduledDepartureLabel).toBe(
        "12:10 AM"
      );
    });

    it("separates fixed-schedule transit options from on-demand cab alternatives", () => {
      const res = simulateHackathonMission({
        ...DEFAULT_HACKATHON_SIM_INPUT,
        edmLateMinutes: 45,
      });

      expect(res.fixedScheduleAlternatives.length).toBeGreaterThan(0);
      expect(res.onDemandAlternatives.length).toBeGreaterThan(0);

      for (const fixed of res.fixedScheduleAlternatives) {
        expect(fixed.category).toBe("fixed_schedule");
        expect(fixed.boardingBreakdown.immutableScheduledDepartureMinutes).not.toBeNull();
      }

      const directCab = res.onDemandAlternatives.find(
        (o) => o.id === "ondemand-thane-pune-cab"
      );
      expect(directCab).toBeDefined();
      expect(directCab?.boardingBreakdown.immutableScheduledDepartureMinutes).toBeNull();
    });
  });

  describe("Issue B — Pre-Selection Budget Validation & Over-Budget Protection", () => {
    it("blocks automatic application of a ₹1,260 recovery under a ₹1,200 budget until explicitly approved", () => {
      const preCheck = simulateHackathonMission({
        ...DEFAULT_HACKATHON_SIM_INPUT,
        missedAlarm: true,
        metroDisruption: true,
        budgetLimitINR: 1200,
      });

      // Mandatory ₹1,200 budget cannot be satisfied while still beating 08:45 AM after +30m oversleep + metro outage
      expect(preCheck.canRecover).toBe(false);
      expect(preCheck.canRecoverWithBudgetApproval).toBe(true);
      expect(preCheck.recommendedOption).toBeNull();

      const overBudgetOpt = preCheck.overBudgetApprovalOption!;
      expect(overBudgetOpt).not.toBeNull();
      expect(overBudgetOpt.currentJourneyCostINR).toBe(1115);
      expect(overBudgetOpt.alternativeJourneyCostINR).toBe(1260);
      expect(overBudgetOpt.additionalExpenseINR).toBe(145);
      expect(overBudgetOpt.remainingBudgetINR).toBe(0);
      expect(overBudgetOpt.budgetShortfallINR).toBe(60);
      expect(overBudgetOpt.arrivalImprovementMinutes).toBe(60);
      expect(overBudgetOpt.timeSavedMinutes).toBe(60);

      // Attempting applyRecommendedRecovery WITHOUT approveOverBudget must NOT apply the ₹1,260 plan!
      const unapprovedAttempt = simulateHackathonMission({
        ...DEFAULT_HACKATHON_SIM_INPUT,
        missedAlarm: true,
        metroDisruption: true,
        budgetLimitINR: 1200,
        applyRecommendedRecovery: true,
        approveOverBudget: false,
      });

      expect(unapprovedAttempt.recoveryBlockedByBudget).toBe(true);
      expect(unapprovedAttempt.appliedRecoveryOptionId).toBeNull();
      expect(unapprovedAttempt.totalCostINR).toBe(1115);
      expect(unapprovedAttempt.meetsReportingDeadline).toBe(false);

      // Explicit user approval (approveOverBudget: true) applies the ₹1,260 plan transparently
      const approvedAttempt = simulateHackathonMission({
        ...DEFAULT_HACKATHON_SIM_INPUT,
        missedAlarm: true,
        metroDisruption: true,
        budgetLimitINR: 1200,
        applyRecommendedRecovery: true,
        approveOverBudget: true,
      });

      expect(approvedAttempt.recoveryBlockedByBudget).toBe(false);
      expect(approvedAttempt.appliedRecoveryOptionId).toBe(overBudgetOpt.id);
      expect(approvedAttempt.totalCostINR).toBe(1260);
      expect(approvedAttempt.budgetShortfallINR).toBe(60);
      expect(approvedAttempt.meetsReportingDeadline).toBe(true);
    });

    it("automatically selects an affordable within-budget BRT alternative when metro is disrupted on ₹1,200 budget", () => {
      const metroOnly = simulateHackathonMission({
        ...DEFAULT_HACKATHON_SIM_INPUT,
        missedAlarm: false,
        metroDisruption: true,
        budgetLimitINR: 1200,
      });

      expect(metroOnly.canRecover).toBe(true);
      expect(metroOnly.recommendedOption?.id).toBe("morning-fixed-nagar-brt");
      expect(metroOnly.recommendedOption?.alternativeJourneyCostINR).toBeLessThanOrEqual(
        1200
      );
      expect(metroOnly.recommendedOption?.exceedsBudget).toBe(false);
    });
  });

  describe("Shared Failure Detection, Recovery Filters & Multiple Simultaneous Disruptions", () => {
    it("flags correlated feeder backup routes as dependent and prioritizes independent options", () => {
      const summary = evaluateRecoveryOptions({
        alternatives: EXTENDED_RECOVERY_CENTER_ALTERNATIVES,
        riskStatus: "missed",
        firstTrainDelayMinutes: 55,
        secondTrainDelayMinutes: 0,
        weatherCondition: "moderate_fog",
        dataFreshness: "live",
        checkpoints: OFFICIAL_FOG_MODE_JOURNEY.checkpoints,
        currentPositionCode: "LNL",
      });

      const thaneShared = summary.allEvaluated.find(
        (e) => e.alternative.id === "rec-thane-vasai-shared-corridor"
      )!;
      expect(thaneShared.isDependentAlternative).toBe(true);
      expect(thaneShared.sharedFailureWarning).toContain(
        "Correlated failure risk"
      );

      // Even though rec-thane-vasai-shared-corridor (+₹520) is cheaper than rec-kalyan-vasai-intercept (+₹640),
      // independent / earlier switch options must be ranked ahead of correlated dependent duplicates!
      expect(summary.feasibleAlternatives[0]?.isDependentAlternative).toBe(
        false
      );
      expect(summary.stayAboardComparison.recommendedStrategy).toBe(
        "switch_early"
      );
    });

    it("supports filtering and sorting recovery options by cheapest, fastest, reliability, transfers, distance, rest, budget & deadline", () => {
      const summary = evaluateRecoveryOptions({
        alternatives: EXTENDED_RECOVERY_CENTER_ALTERNATIVES,
        riskStatus: "missed",
        firstTrainDelayMinutes: 55,
        secondTrainDelayMinutes: 0,
        weatherCondition: "clear",
        dataFreshness: "live",
        checkpoints: OFFICIAL_FOG_MODE_JOURNEY.checkpoints,
        currentPositionCode: "LNL",
        maxExtraBudgetINR: 1600,
        destinationArrivalDeadlineMinutes: parseClockToMinutes("06:00", 1),
      });

      const withinBudgetAndDeadline = filterAndSortRecoveryAlternatives({
        evaluated: summary.allEvaluated,
        sortBy: "fastest",
        withinBudgetOnly: true,
        beforeDeadlineOnly: true,
        independentOnly: true,
      });

      for (const item of withinBudgetAndDeadline) {
        expect(item.infeasibilityCodes).not.toContain("exceeds_budget");
        expect(item.infeasibilityCodes).not.toContain(
          "exceeds_arrival_deadline"
        );
        expect(item.isDependentAlternative).toBe(false);
      }

      const byShortestDistance = filterAndSortRecoveryAlternatives({
        evaluated: summary.feasibleAlternatives,
        sortBy: "shortest_distance",
      });
      if (byShortestDistance.length >= 2) {
        expect(byShortestDistance[0]!.additionalDistanceKm).toBeLessThanOrEqual(
          byShortestDistance[1]!.additionalDistanceKm
        );
      }
    });

    it("handles multiple simultaneous disruptions cleanly in the IITB hackathon simulator", () => {
      const multi = simulateHackathonMission({
        edmLateMinutes: 90,
        fogTrainDelayMinutes: 40,
        missedAlarm: true,
        metroDisruption: true,
        budgetLimitINR: 1800,
        weatherScenario: "dense_fog",
        applyRecommendedRecovery: true,
      });

      expect(multi.missedThaneExpress).toBe(true);
      // Every fixed-schedule leg in the resulting itinerary must retain its immutable scheduled departure
      for (const step of multi.steps) {
        if (step.scheduleCategory === "fixed_schedule" && step.scheduledDepartureClockLabel) {
          expect(step.departureClockLabel).toBe(step.scheduledDepartureClockLabel);
        }
      }
    });
  });
});
