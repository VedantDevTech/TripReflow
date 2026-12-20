import { describe, expect, it } from "vitest";
import {
  DEFAULT_HACKATHON_SIM_INPUT,
  simulateHackathonMission,
} from "@/features/simulation/hackathon-mission-sim";

describe("Scenario B — IIT Bombay to Google Hackathon Pune Simulator", () => {
  it("computes baseline 8-step connected trip arriving before 08:45 AM within ₹1,500 budget", () => {
    const res = simulateHackathonMission(DEFAULT_HACKATHON_SIM_INPUT);

    expect(res.missedThaneExpress).toBe(false);
    expect(res.thaneTransferMarginMinutes).toBe(17);
    expect(res.homeSleepMinutes).toBeGreaterThanOrEqual(220);
    expect(res.meetsReportingDeadline).toBe(true);
    expect(res.totalCostINR).toBe(1125);
    expect(res.withinBudget).toBe(true);
    expect(res.steps.length).toBe(8);
  });

  it("detects missed 11:20 PM Thane Express when EDM event runs 45 minutes late", () => {
    const res = simulateHackathonMission({
      ...DEFAULT_HACKATHON_SIM_INPUT,
      edmLateMinutes: 45,
    });

    expect(res.missedThaneExpress).toBe(true);
    expect(res.thaneTransferMarginMinutes).toBeLessThan(0);
    expect(res.canRecover).toBe(true);
  });

  it("flags late Coditas arrival on missed alarm + Pune Metro disruption and recovers via direct cab", () => {
    const disrupted = simulateHackathonMission({
      ...DEFAULT_HACKATHON_SIM_INPUT,
      missedAlarm: true,
      metroDisruption: true,
    });

    expect(disrupted.meetsReportingDeadline).toBe(false);
    expect(disrupted.reportingMarginMinutes).toBeLessThan(0);
    expect(disrupted.canRecover).toBe(true);

    const recovered = simulateHackathonMission({
      ...DEFAULT_HACKATHON_SIM_INPUT,
      missedAlarm: true,
      metroDisruption: true,
      applyRecommendedRecovery: true,
    });

    expect(recovered.meetsReportingDeadline).toBe(true);
    expect(recovered.reportingMarginMinutes).toBeGreaterThan(0);
    expect(recovered.withinBudget).toBe(true);
  });

  it("evaluates budget overruns accurately when traveller lowers budget ceiling", () => {
    const tightBudget = simulateHackathonMission({
      ...DEFAULT_HACKATHON_SIM_INPUT,
      budgetLimitINR: 950,
    });

    expect(tightBudget.withinBudget).toBe(false);
    expect(tightBudget.budgetDeltaINR).toBeLessThan(0);
  });
});
