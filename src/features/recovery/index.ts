import {
  formatDurationMinutes,
  formatINR,
  formatMinutesFromMidnight,
  parseClockToMinutes,
} from "@/lib/utils";
import type {
  ConnectionRiskStatus,
  DataFreshness,
  DecisionBindingConstraint,
  DecisionWindowEvaluation,
  EvaluatedRecoveryAlternative,
  JourneyCheckpoint,
  RecoveryAlternative,
  RecoveryInfeasibilityReasonCode,
  WeatherCondition,
} from "@/types/journey";

const WEATHER_UNCERTAINTY_MINUTES: Record<WeatherCondition, number> = {
  clear: 0,
  light_mist: 5,
  moderate_fog: 12,
  dense_fog: 20,
};

const FRESHNESS_UNCERTAINTY_MINUTES: Record<DataFreshness, number> = {
  live: 0,
  recent: 5,
  stale: 12,
  insufficient: 18,
};

/**
 * Computes combined corridor & telemetry uncertainty buffer in minutes.
 */
export function computeUncertaintyBufferMinutes(
  weather: WeatherCondition,
  freshness: DataFreshness
): number {
  return (
    WEATHER_UNCERTAINTY_MINUTES[weather] +
    FRESHNESS_UNCERTAINTY_MINUTES[freshness]
  );
}

export interface RecoveryEvaluationParams {
  alternatives: RecoveryAlternative[];
  riskStatus: ConnectionRiskStatus;
  firstTrainDelayMinutes: number;
  secondTrainDelayMinutes?: number;
  weatherCondition: WeatherCondition;
  dataFreshness: DataFreshness;
  checkpoints?: JourneyCheckpoint[];
  currentPositionCode?: string;
  currentClockMinutes?: number;
  passengers?: number;
  maxExtraBudgetINR?: number;
  destinationArrivalDeadlineMinutes?: number;
}

export interface RecoveryEvaluationSummary {
  currentPosition: JourneyCheckpoint | null;
  currentClockMinutes: number;
  uncertaintyBufferMinutes: number;
  feasibleAlternatives: EvaluatedRecoveryAlternative[];
  infeasibleAlternatives: EvaluatedRecoveryAlternative[];
  allEvaluated: EvaluatedRecoveryAlternative[];
  primaryDecisionWindow: DecisionWindowEvaluation;
}

/**
 * Module 05, Module 06 & Module 26:
 * Validates candidate recovery alternatives across all 6 operational constraints:
 * 1. Reachable intermediate stations (based on current journey checkpoint sequence)
 * 2. Departure feasibility (not already departed relative to current journey clock)
 * 3. Transfer + mandatory station/airport reporting lead constraints
 * 4. Destination arrival deadlines (including multi-day midnight rollovers)
 * 5. Passenger count & incremental budget ceiling (per-vehicle vs per-seat)
 * 6. Seat/berth inventory availability
 *
 * Simultaneously computes each alternative's dynamic Last Safe Decision Window
 * from: alternative departure, transfer duration, booking cutoff, reporting lead,
 * weather/telemetry uncertainty buffer, and current journey position.
 */
export function evaluateRecoveryOptions(
  params: RecoveryEvaluationParams
): RecoveryEvaluationSummary {
  const {
    alternatives,
    firstTrainDelayMinutes,
    secondTrainDelayMinutes = 0,
    weatherCondition,
    dataFreshness,
    checkpoints = [],
    currentPositionCode,
    currentClockMinutes: explicitClockMinutes,
    passengers: rawPassengers = 1,
    maxExtraBudgetINR,
    destinationArrivalDeadlineMinutes,
  } = params;

  const passengers = Math.max(1, Math.round(rawPassengers));
  const firstDelay = Math.max(0, Math.round(firstTrainDelayMinutes));
  const secondDelay = Math.max(0, Math.round(secondTrainDelayMinutes));
  const uncertaintyBufferMinutes = computeUncertaintyBufferMinutes(
    weatherCondition,
    dataFreshness
  );

  const currentCheckpoint = resolveCurrentCheckpoint(
    checkpoints,
    currentPositionCode
  );
  const currentSequence = currentCheckpoint?.sequence ?? 0;
  const terminalSequence =
    checkpoints.length > 0
      ? Math.max(...checkpoints.map((cp) => cp.sequence))
      : 5;

  const currentClockMinutes =
    typeof explicitClockMinutes === "number"
      ? Math.round(explicitClockMinutes)
      : currentCheckpoint
      ? parseClockToMinutes(
          currentCheckpoint.scheduledTime24,
          currentCheckpoint.scheduledDayOffset ?? 0
        ) + firstDelay
      : parseClockToMinutes("07:25", 0) + firstDelay;

  const evaluatedList: EvaluatedRecoveryAlternative[] = alternatives.map(
    (alt) => {
      const arrivalAtSwitchMinutes =
        parseClockToMinutes(
          alt.stationScheduledArrival24,
          alt.stationScheduledDayOffset ?? 0
        ) + firstDelay;

      const downstreamDelay = alt.tracksSecondTrainDelay ? secondDelay : 0;

      const effectiveAlternativeDepartureMinutes =
        parseClockToMinutes(
          alt.alternativeDeparture24,
          alt.alternativeDepartureDayOffset ?? 0
        ) + downstreamDelay;

      let effectiveDestinationArrivalMinutes =
        parseClockToMinutes(
          alt.destinationArrival24,
          alt.destinationArrivalDayOffset ?? 0
        ) + downstreamDelay;
      while (
        effectiveDestinationArrivalMinutes < effectiveAlternativeDepartureMinutes
      ) {
        effectiveDestinationArrivalMinutes += 1440;
      }

      const totalAdditionalCostINR = computeAlternativeGroupCost(alt, passengers);

      // Required physical arrival at boarding gate/platform:
      const requiredSwitchDepartureMinutes =
        effectiveAlternativeDepartureMinutes -
        alt.transferDurationMinutes -
        alt.reportingLeadMinutes;

      const transferSlackMinutes =
        requiredSwitchDepartureMinutes - arrivalAtSwitchMinutes;

      // Dynamic Last Safe Decision Window Clocks:
      // 1. Booking cutoff minus uncertainty
      const bookingClock =
        effectiveAlternativeDepartureMinutes -
        alt.bookingCutoffMinutes -
        uncertaintyBufferMinutes;
      // 2. Physical transfer + reporting initiation minus uncertainty
      const transferClock =
        requiredSwitchDepartureMinutes - uncertaintyBufferMinutes;
      // 3. Intermediate station alighting commitment (must decide before reaching non-terminal switch point,
      //    accounting for 5m coach-exit prep and half of corridor position uncertainty).
      const isIntermediateStation = alt.switchingStationSequence < terminalSequence;
      const stationAlightClock = isIntermediateStation
        ? arrivalAtSwitchMinutes - 5 - Math.ceil(uncertaintyBufferMinutes * 0.5)
        : Number.POSITIVE_INFINITY;

      const decisionDeadlineMinutes = Math.min(
        bookingClock,
        transferClock,
        stationAlightClock
      );
      const minutesRemainingToDecide =
        decisionDeadlineMinutes - currentClockMinutes;

      let bindingConstraint: DecisionBindingConstraint = "station_arrival";
      if (decisionDeadlineMinutes === bookingClock) {
        bindingConstraint = "booking_cutoff";
      } else if (decisionDeadlineMinutes === transferClock) {
        bindingConstraint = "transfer_and_reporting";
      }

      const infeasibilityCodes: RecoveryInfeasibilityReasonCode[] = [];
      const infeasibilityNotes: string[] = [];
      let deadlineShortfallMinutes: number | null = null;
      let budgetOverrunINR: number | null = null;

      // Check 1: Reachable intermediate station
      if (alt.switchingStationSequence < currentSequence) {
        infeasibilityCodes.push("unreachable_station");
        infeasibilityNotes.push(
          `Train has already passed ${alt.switchingPoint}${
            currentCheckpoint ? ` (currently at ${currentCheckpoint.name})` : ""
          }.`
        );
      }

      // Check 2: Alternative already departed
      if (effectiveAlternativeDepartureMinutes <= currentClockMinutes) {
        infeasibilityCodes.push("already_departed");
        infeasibilityNotes.push(
          `Alternative departed at ${
            formatMinutesFromMidnight(effectiveAlternativeDepartureMinutes)
              .fullLabel
          } (prior to current time ${
            formatMinutesFromMidnight(currentClockMinutes).fullLabel
          }).`
        );
      }

      // Check 3: Transfer & reporting constraint
      if (transferSlackMinutes < 0) {
        infeasibilityCodes.push("insufficient_transfer_or_reporting_time");
        infeasibilityNotes.push(
          `Reaches ${alt.switchingStationCode} at ${
            formatMinutesFromMidnight(arrivalAtSwitchMinutes).fullLabel
          }, leaving ${formatDurationMinutes(
            Math.abs(transferSlackMinutes)
          )} less than the required ${alt.transferDurationMinutes}m transfer + ${
            alt.reportingLeadMinutes
          }m reporting lead.`
        );
      }

      // Check 4: Safe decision / booking cutoff passed (when physically not yet departed)
      if (
        minutesRemainingToDecide < 0 &&
        !infeasibilityCodes.includes("already_departed") &&
        !infeasibilityCodes.includes("unreachable_station") &&
        !infeasibilityCodes.includes("insufficient_transfer_or_reporting_time")
      ) {
        infeasibilityCodes.push("decision_cutoff_passed");
        infeasibilityNotes.push(
          `Safe decision cutoff (${
            formatMinutesFromMidnight(decisionDeadlineMinutes).fullLabel
          }, including ${uncertaintyBufferMinutes}m uncertainty cushion) passed ${formatDurationMinutes(
            Math.abs(minutesRemainingToDecide)
          )} ago.`
        );
      }

      // Check 5: Destination arrival deadline
      if (
        typeof destinationArrivalDeadlineMinutes === "number" &&
        effectiveDestinationArrivalMinutes > destinationArrivalDeadlineMinutes
      ) {
        deadlineShortfallMinutes =
          effectiveDestinationArrivalMinutes - destinationArrivalDeadlineMinutes;
        infeasibilityCodes.push("exceeds_arrival_deadline");
        infeasibilityNotes.push(
          `Arrives at ${
            formatMinutesFromMidnight(effectiveDestinationArrivalMinutes)
              .fullLabel
          }, missing destination deadline by ${formatDurationMinutes(
            deadlineShortfallMinutes
          )}.`
        );
      }

      // Check 6: Budget constraint
      if (
        typeof maxExtraBudgetINR === "number" &&
        totalAdditionalCostINR > maxExtraBudgetINR
      ) {
        budgetOverrunINR = totalAdditionalCostINR - maxExtraBudgetINR;
        infeasibilityCodes.push("exceeds_budget");
        infeasibilityNotes.push(
          `Extra cost ${formatINR(
            totalAdditionalCostINR
          )} exceeds recovery budget cap by ${formatINR(budgetOverrunINR)}.`
        );
      }

      // Check 7: Seat / inventory availability
      if (
        alt.seatAvailabilityStatus === "sold_out" ||
        alt.availableSeatsCount < passengers
      ) {
        infeasibilityCodes.push("unavailable_inventory");
        infeasibilityNotes.push(
          alt.seatAvailabilityStatus === "sold_out"
            ? "Unavailable — reservation chart closed / sold out."
            : `Unavailable — only ${alt.availableSeatsCount} seat(s) left for ${passengers} passengers.`
        );
      }

      if (infeasibilityCodes.includes("unavailable_inventory")) {
        bindingConstraint = "unavailable";
      } else if (
        infeasibilityCodes.includes("already_departed") ||
        infeasibilityCodes.includes("decision_cutoff_passed") ||
        infeasibilityCodes.includes("unreachable_station") ||
        infeasibilityCodes.includes("insufficient_transfer_or_reporting_time")
      ) {
        bindingConstraint = "expired";
      }

      const isFeasible = infeasibilityCodes.length === 0;

      return {
        alternative: alt,
        isFeasible,
        isRecommendedPrimary: false,
        passengers,
        totalAdditionalCostINR,
        arrivalAtSwitchMinutes,
        arrivalAtSwitchFormatted: formatMinutesFromMidnight(
          arrivalAtSwitchMinutes
        ).fullLabel,
        effectiveAlternativeDepartureMinutes,
        effectiveAlternativeDepartureFormatted: formatMinutesFromMidnight(
          effectiveAlternativeDepartureMinutes
        ).fullLabel,
        effectiveDestinationArrivalMinutes,
        effectiveDestinationArrivalFormatted: formatMinutesFromMidnight(
          effectiveDestinationArrivalMinutes
        ).fullLabel,
        transferSlackMinutes,
        decisionDeadlineMinutes,
        decisionDeadlineFormatted: formatMinutesFromMidnight(
          decisionDeadlineMinutes
        ).fullLabel,
        minutesRemainingToDecide,
        bindingConstraint,
        infeasibilityCodes,
        infeasibilityNotes,
        deadlineShortfallMinutes,
        budgetOverrunINR,
      };
    }
  );

  // Rank feasible options by: earliest destination arrival tie-broken by lowest additional cost
  const feasibleAlternatives = evaluatedList
    .filter((item) => item.isFeasible)
    .sort(
      (a, b) =>
        a.totalAdditionalCostINR - b.totalAdditionalCostINR ||
        a.effectiveDestinationArrivalMinutes -
          b.effectiveDestinationArrivalMinutes
    );

  if (feasibleAlternatives[0]) {
    feasibleAlternatives[0].isRecommendedPrimary = true;
  }

  const infeasibleAlternatives = evaluatedList.filter(
    (item) => !item.isFeasible
  );

  const primaryDecisionWindow = buildPrimaryDecisionWindow({
    primaryFeasible: feasibleAlternatives[0] ?? null,
    infeasibleAlternatives,
    currentClockMinutes,
    uncertaintyBufferMinutes,
  });

  return {
    currentPosition: currentCheckpoint,
    currentClockMinutes,
    uncertaintyBufferMinutes,
    feasibleAlternatives,
    infeasibleAlternatives,
    allEvaluated: [...feasibleAlternatives, ...infeasibleAlternatives],
    primaryDecisionWindow,
  };
}

function buildPrimaryDecisionWindow(params: {
  primaryFeasible: EvaluatedRecoveryAlternative | null;
  infeasibleAlternatives: EvaluatedRecoveryAlternative[];
  currentClockMinutes: number;
  uncertaintyBufferMinutes: number;
}): DecisionWindowEvaluation {
  const {
    primaryFeasible,
    infeasibleAlternatives,
    currentClockMinutes,
    uncertaintyBufferMinutes,
  } = params;

  if (primaryFeasible) {
    const formatted = formatMinutesFromMidnight(
      primaryFeasible.decisionDeadlineMinutes
    );
    const remainingLabel = formatDurationMinutes(
      primaryFeasible.minutesRemainingToDecide
    );
    const constraintText =
      primaryFeasible.bindingConstraint === "booking_cutoff"
        ? `${primaryFeasible.alternative.bookingCutoffMinutes}m booking cutoff`
        : primaryFeasible.bindingConstraint === "transfer_and_reporting"
        ? `${primaryFeasible.alternative.transferDurationMinutes}m transfer + ${primaryFeasible.alternative.reportingLeadMinutes}m reporting`
        : `arrival at ${primaryFeasible.alternative.switchingStationCode}`;

    return {
      alternativeId: primaryFeasible.alternative.id,
      alternativeTitle: primaryFeasible.alternative.title,
      decisionDeadlineMinutes: primaryFeasible.decisionDeadlineMinutes,
      decisionDeadlineFormatted: formatted.time12h,
      decisionDeadlineDayBadge: formatted.dayBadge,
      currentReferenceMinutes: currentClockMinutes,
      minutesRemainingToDecide: primaryFeasible.minutesRemainingToDecide,
      uncertaintyBufferMinutes,
      bindingConstraint: primaryFeasible.bindingConstraint,
      isExpired: false,
      summaryNote: `Decide by ${formatted.fullLabel} (${remainingLabel} left; governed by ${constraintText}${
        uncertaintyBufferMinutes > 0
          ? ` + ${uncertaintyBufferMinutes}m uncertainty cushion`
          : ""
      }).`,
    };
  }

  const allSoldOutOnly =
    infeasibleAlternatives.length > 0 &&
    infeasibleAlternatives.every((alt) =>
      alt.infeasibilityCodes.includes("unavailable_inventory")
    );

  return {
    alternativeId: null,
    alternativeTitle: null,
    decisionDeadlineMinutes: null,
    decisionDeadlineFormatted: null,
    decisionDeadlineDayBadge: null,
    currentReferenceMinutes: currentClockMinutes,
    minutesRemainingToDecide: null,
    uncertaintyBufferMinutes,
    bindingConstraint: allSoldOutOnly ? "unavailable" : "expired",
    isExpired: true,
    summaryNote:
      infeasibleAlternatives.length === 0
        ? "No recovery alternatives configured for this corridor."
        : "All preloaded recovery decision windows have expired, exceeded constraints, or lack seat availability.",
  };
}

export function computeAlternativeGroupCost(
  alt: RecoveryAlternative,
  passengers: number
): number {
  const count = Math.max(1, Math.round(passengers));
  if (alt.pricingModel === "per_vehicle") {
    const cap = alt.vehicleCapacity ?? 4;
    return Math.ceil(count / cap) * alt.additionalCostINR;
  }
  return count * alt.additionalCostINR;
}

function resolveCurrentCheckpoint(
  checkpoints: JourneyCheckpoint[],
  code?: string
): JourneyCheckpoint | null {
  if (checkpoints.length === 0) return null;
  if (!code) return checkpoints[0] ?? null;
  const found = checkpoints.find(
    (cp) => cp.code.toLowerCase() === code.trim().toLowerCase()
  );
  return found ?? checkpoints[0] ?? null;
}

/**
 * Convenience helper returning feasible `RecoveryAlternative` records ranked by lowest group cost.
 */
export function rankRecoveryAlternatives(
  alternatives: RecoveryAlternative[],
  status: ConnectionRiskStatus,
  maxExtraBudgetINR?: number,
  context?: Partial<
    Omit<RecoveryEvaluationParams, "alternatives" | "riskStatus" | "maxExtraBudgetINR">
  >
): RecoveryAlternative[] {
  const summary = evaluateRecoveryOptions({
    alternatives: alternatives.filter((a) =>
      a.applicableWhenStatuses.includes(status)
    ),
    riskStatus: status,
    firstTrainDelayMinutes: context?.firstTrainDelayMinutes ?? 0,
    secondTrainDelayMinutes: context?.secondTrainDelayMinutes ?? 0,
    weatherCondition: context?.weatherCondition ?? "clear",
    dataFreshness: context?.dataFreshness ?? "live",
    checkpoints: context?.checkpoints,
    currentPositionCode: context?.currentPositionCode,
    currentClockMinutes: context?.currentClockMinutes,
    passengers: context?.passengers ?? 1,
    maxExtraBudgetINR,
    destinationArrivalDeadlineMinutes: context?.destinationArrivalDeadlineMinutes,
  });

  return summary.feasibleAlternatives.map((item) => item.alternative);
}
