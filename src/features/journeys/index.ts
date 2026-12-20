import type { DigitalTwinScenario } from "@/types/journey";

/**
 * Module 03 & Module 12: Journey Digital Twin & Resilience Score utilities.
 */
export function computeDeterministicResilienceScore(params: {
  minimumBufferMinutes: number;
  transferCount: number;
  hasOuterHubIntercept: boolean;
  isFogAdvisoryActive: boolean;
}): number {
  const bufferContribution = Math.min(55, Math.max(0, params.minimumBufferMinutes * 1.1));
  const transferPenalty = Math.max(0, (params.transferCount - 1) * 8);
  const hubBonus = params.hasOuterHubIntercept ? 18 : 0;
  const fogPenalty = params.isFogAdvisoryActive ? 15 : 0;

  return Math.round(
    Math.min(100, Math.max(10, 25 + bufferContribution + hubBonus - transferPenalty - fogPenalty))
  );
}

export function getActiveTwinAlertCount(scenario: DigitalTwinScenario): number {
  return scenario.nodes.filter(
    (n) => n.status === "at_risk" || n.status === "propagated_delay"
  ).length;
}
