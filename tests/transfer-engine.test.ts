import { describe, expect, it } from "vitest";
import { evaluateTransferConnection } from "@/features/simulation/transfer-engine";
import { searchAndRankDemoRoutes } from "@/features/routing/route-engine";
import { DEMO_STATIONS } from "@/data/demo/stations";
import { DEMO_SEARCH_ROUTES } from "@/data/demo/search-routes";
import { formatINR, formatMinutesFromMidnight, parseClockToMinutes } from "@/lib/utils";
import { computeDeterministicResilienceScore } from "@/features/journeys";
import { rankRecoveryAlternatives } from "@/features/recovery";
import { classifyVisibilityMeters } from "@/features/weather";
import { FOG_MODE_RECOVERY_ALTERNATIVES } from "@/data/demo/fog-simulator";

describe("Official Fog Mode Transfer Calculation Engine", () => {
  it("Acceptance Test 1: 0 min delay on Train 1 yields +40 minutes remaining buffer", () => {
    const result = evaluateTransferConnection({
      scheduledArrival24: "09:30",
      scheduledDeparture24: "10:30",
      firstTrainDelayMinutes: 0,
      secondTrainDelayMinutes: 0,
      requiredTransferMinutes: 20,
      weatherCondition: "clear",
      dataFreshness: "live",
    });

    expect(result.effectiveArrivalFormatted).toBe("09:30 AM");
    expect(result.effectiveDepartureFormatted).toBe("10:30 AM");
    expect(result.availableTransferMinutes).toBe(60);
    expect(result.requiredTransferMinutes).toBe(20);
    expect(result.remainingBufferMinutes).toBe(40);
    expect(result.isShortfall).toBe(false);
    expect(result.shortfallMinutes).toBe(0);
    expect(result.bufferSummaryLabel).toBe("40 min remaining buffer");
    expect(result.riskStatus).toBe("safe");
  });

  it("Acceptance Test 2: 90 min delay on Train 1 yields 50 minutes shortfall", () => {
    const result = evaluateTransferConnection({
      scheduledArrival24: "09:30",
      scheduledDeparture24: "10:30",
      firstTrainDelayMinutes: 90,
      secondTrainDelayMinutes: 0,
      requiredTransferMinutes: 20,
      weatherCondition: "moderate_fog",
      dataFreshness: "live",
    });

    expect(result.effectiveArrivalFormatted).toBe("11:00 AM");
    expect(result.effectiveDepartureFormatted).toBe("10:30 AM");
    expect(result.availableTransferMinutes).toBe(-30);
    expect(result.remainingBufferMinutes).toBe(-50);
    expect(result.isShortfall).toBe(true);
    expect(result.shortfallMinutes).toBe(50);
    expect(result.bufferSummaryLabel).toBe("50 min shortfall");
    expect(result.riskStatus).toBe("missed");
  });

  it("Acceptance Test 3: 90 min delay on Train 1 and 120 min delay on Train 2 yields +70 minutes remaining buffer", () => {
    const result = evaluateTransferConnection({
      scheduledArrival24: "09:30",
      scheduledDeparture24: "10:30",
      firstTrainDelayMinutes: 90,
      secondTrainDelayMinutes: 120,
      requiredTransferMinutes: 20,
      weatherCondition: "dense_fog",
      dataFreshness: "recent",
    });

    expect(result.effectiveArrivalFormatted).toBe("11:00 AM");
    expect(result.effectiveDepartureFormatted).toBe("12:30 PM");
    expect(result.availableTransferMinutes).toBe(90);
    expect(result.remainingBufferMinutes).toBe(70);
    expect(result.isShortfall).toBe(false);
    expect(result.shortfallMinutes).toBe(0);
    expect(result.bufferSummaryLabel).toBe("70 min remaining buffer");
    expect(result.riskStatus).toBe("safe");
  });

  it("handles connections crossing midnight (+1 day rollover) accurately", () => {
    const result = evaluateTransferConnection({
      scheduledArrival24: "23:40",
      scheduledArrivalDayOffset: 0,
      scheduledDeparture24: "00:30",
      scheduledDepartureDayOffset: 1,
      firstTrainDelayMinutes: 35,
      secondTrainDelayMinutes: 0,
      requiredTransferMinutes: 20,
      weatherCondition: "clear",
      dataFreshness: "live",
    });

    expect(result.effectiveArrivalFormatted).toBe("12:15 AM");
    expect(result.effectiveArrivalDayBadge).toBe("+1 day");
    expect(result.effectiveDepartureFormatted).toBe("12:30 AM");
    expect(result.effectiveDepartureDayBadge).toBe("+1 day");
    expect(result.availableTransferMinutes).toBe(15);
    expect(result.remainingBufferMinutes).toBe(-5);
    expect(result.isShortfall).toBe(true);
    expect(result.shortfallMinutes).toBe(5);
    expect(result.riskStatus).toBe("missed");
  });

  it("surfaces explicit insufficient_data status when live telemetry is incomplete", () => {
    const result = evaluateTransferConnection({
      scheduledArrival24: "09:30",
      scheduledDeparture24: "10:30",
      firstTrainDelayMinutes: 15,
      secondTrainDelayMinutes: 0,
      requiredTransferMinutes: 20,
      weatherCondition: "light_mist",
      dataFreshness: "insufficient",
    });

    expect(result.remainingBufferMinutes).toBe(25);
    expect(result.riskStatus).toBe("insufficient_data");
    expect(result.recoveryRecommendation.actionType).toBe("verify_live_board");
  });

  it("grades tight vs high_risk buffers deterministically under dense winter fog", () => {
    const tightInFog = evaluateTransferConnection({
      scheduledArrival24: "09:30",
      scheduledDeparture24: "10:30",
      firstTrainDelayMinutes: 15,
      secondTrainDelayMinutes: 0,
      requiredTransferMinutes: 20,
      weatherCondition: "dense_fog",
      dataFreshness: "live",
    });

    // 25 min remaining buffer is safe in clear weather, but tight under dense fog (+25m extra cushion -> 45m recommended)
    expect(tightInFog.remainingBufferMinutes).toBe(25);
    expect(tightInFog.riskStatus).toBe("tight");

    const highRiskInFog = evaluateTransferConnection({
      scheduledArrival24: "09:30",
      scheduledDeparture24: "10:30",
      firstTrainDelayMinutes: 34,
      secondTrainDelayMinutes: 0,
      requiredTransferMinutes: 20,
      weatherCondition: "dense_fog",
      dataFreshness: "live",
    });

    expect(highRiskInFog.remainingBufferMinutes).toBe(6);
    expect(highRiskInFog.riskStatus).toBe("high_risk");
  });
});

describe("Demo Route Search & Formatting Utilities", () => {
  it("returns unsupported_coverage honestly for unconfigured city pairs without fabricating routes", () => {
    const evaluation = searchAndRankDemoRoutes({
      stations: DEMO_STATIONS,
      catalog: DEMO_SEARCH_ROUTES,
      fromInput: "Chennai",
      toInput: "Jaipur",
      modeFilter: "all",
      preference: "best_overall",
    });

    expect(evaluation.status).toBe("unsupported_coverage");
    expect(evaluation.routes).toHaveLength(0);
    expect(evaluation.coverageMessage).toContain("pending Phase 2");
  });

  it("sorts Pune -> Delhi candidate routes by cheapest and fastest accurately", () => {
    const cheapest = searchAndRankDemoRoutes({
      stations: DEMO_STATIONS,
      catalog: DEMO_SEARCH_ROUTES,
      fromInput: "Pune",
      toInput: "Delhi",
      modeFilter: "all",
      preference: "cheapest",
    });

    expect(cheapest.status).toBe("matched");
    expect(cheapest.routes[0]?.totalCostINR).toBe(2180);

    const fastest = searchAndRankDemoRoutes({
      stations: DEMO_STATIONS,
      catalog: DEMO_SEARCH_ROUTES,
      fromInput: "Pune",
      toInput: "Delhi",
      modeFilter: "all",
      preference: "fastest",
    });

    expect(fastest.routes[0]?.totalDurationMinutes).toBe(465);
  });

  it("formats INR currency and midnight clock offsets properly", () => {
    expect(formatINR(1500)).toBe("₹1,500");
    expect(formatINR(125000)).toBe("₹1,25,000");

    const nextMorning = formatMinutesFromMidnight(parseClockToMinutes("02:35", 1));
    expect(nextMorning.fullLabel).toBe("02:35 AM (+1 day)");
  });

  it("evaluates resilience score, visibility classification, and recovery budget ranking", () => {
    expect(classifyVisibilityMeters(180)).toBe("dense_fog");
    expect(classifyVisibilityMeters(750)).toBe("moderate_fog");
    expect(classifyVisibilityMeters(2200)).toBe("light_mist");
    expect(classifyVisibilityMeters(5000)).toBe("clear");

    const healthyScore = computeDeterministicResilienceScore({
      minimumBufferMinutes: 40,
      transferCount: 1,
      hasOuterHubIntercept: true,
      isFogAdvisoryActive: false,
    });
    const fogTightScore = computeDeterministicResilienceScore({
      minimumBufferMinutes: 10,
      transferCount: 2,
      hasOuterHubIntercept: false,
      isFogAdvisoryActive: true,
    });
    expect(healthyScore).toBeGreaterThan(fogTightScore);

    const budgetFiltered = rankRecoveryAlternatives(
      FOG_MODE_RECOVERY_ALTERNATIVES,
      "missed",
      1500
    );
    expect(budgetFiltered).toHaveLength(2);
    expect(budgetFiltered[0]?.additionalCostINR).toBe(640);
  });
});
