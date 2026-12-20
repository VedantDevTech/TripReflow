import type { ConnectionRiskStatus, RecoveryAlternative } from "@/types/journey";

/**
 * Module 05 & Module 26: Intelligent Journey Recovery & Intermediate-Station Switching filter.
 */
export function rankRecoveryAlternatives(
  alternatives: RecoveryAlternative[],
  status: ConnectionRiskStatus,
  maxExtraBudgetINR?: number
): RecoveryAlternative[] {
  const relevant = alternatives.filter((alt) => {
    const matchesStatus = alt.applicableWhenStatuses.includes(status);
    const withinBudget =
      typeof maxExtraBudgetINR === "number"
        ? alt.additionalCostINR <= maxExtraBudgetINR
        : true;
    return matchesStatus && withinBudget;
  });

  return relevant.sort((a, b) => a.additionalCostINR - b.additionalCostINR);
}
