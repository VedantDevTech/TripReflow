import { OFFICIAL_FOG_MODE_JOURNEY } from "@/data/demo/fog-simulator";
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
  IntermediateBoardingRuleStatus,
  JourneyCheckpoint,
  RecoveryAlternative,
  RecoveryInfeasibilityReasonCode,
  ReliabilityTier,
  StayAboardComparison,
  TrainScheduledStop,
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

const BASE_JOURNEY_COST_PER_PASSENGER_INR = 2890;

export type RecoveryCenterSortFilter =
  | "recommended"
  | "cheapest"
  | "fastest"
  | "most_reliable"
  | "minimum_transfers"
  | "shortest_distance"
  | "maximum_rest";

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
  requiredTransferMinutes?: number;
  scheduledPrimaryArrival24?: string;
  scheduledPrimaryDeparture24?: string;
  weatherCondition: WeatherCondition;
  dataFreshness: DataFreshness;
  checkpoints?: JourneyCheckpoint[];
  currentPositionCode?: string;
  currentClockMinutes?: number;
  passengers?: number;
  baseJourneyCostPerPassengerINR?: number;
  maxExtraBudgetINR?: number;
  destinationArrivalDeadlineMinutes?: number;
  /** Scheduled stops & commercial boarding rules for Leg 2 when validating intermediate intercepts */
  leg2ScheduledStops?: TrainScheduledStop[];
  /**
   * Optional verified road-routing overrides keyed by recovery alternative `id`
   * (or `<mode>:<fromCode>-><toCode>`). Unconfirmed snap adjustments (> 350 m) are
   * NEVER silently applied unless `allowUnconfirmedSnap` is explicitly true.
   */
  verifiedRoadTransfers?: Record<
    string,
    {
      durationMinutes: number;
      distanceKm: number;
      source: string;
      requiresUserConfirmation?: boolean;
    }
  >;
  allowUnconfirmedSnap?: boolean;
}

export interface RecoveryEvaluationSummary {
  currentPosition: JourneyCheckpoint | null;
  currentClockMinutes: number;
  uncertaintyBufferMinutes: number;
  feasibleAlternatives: EvaluatedRecoveryAlternative[];
  overBudgetAlternatives: EvaluatedRecoveryAlternative[];
  infeasibleAlternatives: EvaluatedRecoveryAlternative[];
  allEvaluated: EvaluatedRecoveryAlternative[];
  primaryDecisionWindow: DecisionWindowEvaluation;
  stayAboardComparison: StayAboardComparison;
}

/**
 * Module 05, Module 06, Module 24 & Module 26:
 * Validates candidate recovery alternatives across operational constraints,
 * detects shared failure / correlated feeder dependencies across backup routes,
 * enforces strict pre-selection budget validation, and computes Stay Aboard vs Switch Early.
 */
export function evaluateRecoveryOptions(
  params: RecoveryEvaluationParams
): RecoveryEvaluationSummary {
  const {
    alternatives,
    firstTrainDelayMinutes,
    secondTrainDelayMinutes = 0,
    requiredTransferMinutes = 20,
    scheduledPrimaryArrival24 = "09:30",
    scheduledPrimaryDeparture24 = "10:30",
    weatherCondition,
    dataFreshness,
    checkpoints = [],
    currentPositionCode,
    currentClockMinutes: explicitClockMinutes,
    passengers: rawPassengers = 1,
    baseJourneyCostPerPassengerINR = BASE_JOURNEY_COST_PER_PASSENGER_INR,
    maxExtraBudgetINR,
    destinationArrivalDeadlineMinutes,
    leg2ScheduledStops = OFFICIAL_FOG_MODE_JOURNEY.leg2.scheduledStops ?? [],
    verifiedRoadTransfers,
    allowUnconfirmedSnap = false,
  } = params;

  const passengers = Math.max(1, Math.round(rawPassengers));
  const firstDelay = Math.max(0, Math.round(firstTrainDelayMinutes));
  const secondDelay = Math.max(0, Math.round(secondTrainDelayMinutes));
  const uncertaintyBufferMinutes = computeUncertaintyBufferMinutes(
    weatherCondition,
    dataFreshness
  );
  const baseJourneyGroupCostINR = baseJourneyCostPerPassengerINR * passengers;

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

  // Count how many candidate alternatives share each corridorDependencyGroup
  const groupCounts = new Map<string, RecoveryAlternative[]>();
  for (const alt of alternatives) {
    if (alt.corridorDependencyGroup) {
      const existing = groupCounts.get(alt.corridorDependencyGroup) ?? [];
      existing.push(alt);
      groupCounts.set(alt.corridorDependencyGroup, existing);
    }
  }

  const rawEvaluated: EvaluatedRecoveryAlternative[] = alternatives.map(
    (alt) => {
      const arrivalAtSwitchMinutes =
        parseClockToMinutes(
          alt.stationScheduledArrival24,
          alt.stationScheduledDayOffset ?? 0
        ) + firstDelay;

      const downstreamDelay = alt.tracksSecondTrainDelay ? secondDelay : 0;

      // Immutable scheduled departure unless shifted by downstream Train 2 delay when intercepting Train 2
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
      const alternativeTotalGroupCostINR =
        baseJourneyGroupCostINR + totalAdditionalCostINR;

      const roadOverride = verifiedRoadTransfers?.[alt.id];
      const canApplyRoadOverride =
        roadOverride &&
        (!roadOverride.requiresUserConfirmation || allowUnconfirmedSnap) &&
        alt.modes.some(
          (m) =>
            m === "taxi" ||
            m === "shared_cab" ||
            m === "auto_rickshaw" ||
            m === "bus_govt" ||
            m === "bus_private" ||
            m === "walking"
        );

      const effectiveTransferDurationMinutes = canApplyRoadOverride
        ? Math.max(1, Math.round(roadOverride.durationMinutes))
        : alt.transferDurationMinutes;

      const requiredSwitchDepartureMinutes =
        effectiveAlternativeDepartureMinutes -
        effectiveTransferDurationMinutes -
        alt.reportingLeadMinutes;

      const transferSlackMinutes =
        requiredSwitchDepartureMinutes - arrivalAtSwitchMinutes;

      const bookingClock =
        effectiveAlternativeDepartureMinutes -
        alt.bookingCutoffMinutes -
        uncertaintyBufferMinutes;
      const transferClock =
        requiredSwitchDepartureMinutes - uncertaintyBufferMinutes;
      const isIntermediateStation =
        alt.switchingStationSequence < terminalSequence;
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
      let boardingRuleStatus: IntermediateBoardingRuleStatus = "not_applicable";
      let boardingRuleWarning: string | null = null;

      // Validate intermediate station scheduled stops & boarding restrictions
      if (alt.interceptBoardingStationCode) {
        const targetCode = alt.interceptBoardingStationCode.trim().toUpperCase();
        const matchingStop = leg2ScheduledStops.find(
          (st) => st.code.trim().toUpperCase() === targetCode
        );

        if (!matchingStop) {
          boardingRuleStatus = "rejected_no_scheduled_halt";
          infeasibilityCodes.push("unscheduled_or_restricted_boarding_stop");
          infeasibilityNotes.push(
            `Downstream boarding blocked: onward train has no scheduled stop at ${targetCode}.`
          );
        } else if (!matchingStop.commercialBoardingAllowed) {
          boardingRuleStatus = "rejected_boarding_prohibited";
          infeasibilityCodes.push("unscheduled_or_restricted_boarding_stop");
          infeasibilityNotes.push(
            `Downstream boarding blocked: ${matchingStop.name} (${matchingStop.code}) is a technical/alighting-only stop where passenger boarding is not permitted.`
          );
        } else if (
          matchingStop.requiresBoardingPointChangeFromOrigin ||
          alt.requiresBoardingPointVerification
        ) {
          boardingRuleStatus = "verified_halt_conditional_boarding";
          boardingRuleWarning = `Scheduled halt verified at ${matchingStop.name} (${matchingStop.code}), but boarding eligibility is conditional: Indian Railways TTE rules may mark unboarded origin berths as no-show unless your boarding station was officially changed before chart preparation or a fresh ticket is booked.`;
        }
      }

      if (alt.switchingStationSequence < currentSequence) {
        infeasibilityCodes.push("unreachable_station");
        infeasibilityNotes.push(
          `Train has already passed ${alt.switchingPoint}${
            currentCheckpoint ? ` (currently at ${currentCheckpoint.name})` : ""
          }.`
        );
      }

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

      if (
        infeasibilityCodes.includes("unavailable_inventory") ||
        infeasibilityCodes.includes("unscheduled_or_restricted_boarding_stop")
      ) {
        bindingConstraint = "unavailable";
      } else if (
        infeasibilityCodes.includes("already_departed") ||
        infeasibilityCodes.includes("decision_cutoff_passed") ||
        infeasibilityCodes.includes("unreachable_station") ||
        infeasibilityCodes.includes("insufficient_transfer_or_reporting_time")
      ) {
        bindingConstraint = "expired";
      }

      // Shared Failure Detection (Module 24):
      // Flag if another alternative shares the exact same corridorDependencyGroup AND switches earlier,
      // OR if this alternative stays on the disrupted feeder longer while sharing a target corridor.
      const siblings = alt.corridorDependencyGroup
        ? (groupCounts.get(alt.corridorDependencyGroup) ?? [])
        : [];
      const hasEarlierSiblingOnSameCorridor = siblings.some(
        (other) =>
          other.id !== alt.id &&
          other.switchingStationSequence < alt.switchingStationSequence
      );
      const isSharedCorridorDuplicate = siblings.length > 1;
      const isDependentAlternative =
        hasEarlierSiblingOnSameCorridor ||
        (Boolean(alt.usesDisruptedFeeder) && isSharedCorridorDuplicate);

      let sharedFailureWarning: string | null = null;
      if (hasEarlierSiblingOnSameCorridor) {
        const earlier = siblings.find(
          (o) => o.switchingStationSequence < alt.switchingStationSequence
        );
        sharedFailureWarning = `Correlated failure risk: shares ${
          alt.corridorDependencyGroup
        } with "${
          earlier?.title ?? "an earlier switch"
        }" while staying longer on the delayed feeder train.`;
      } else if (alt.usesDisruptedFeeder && firstDelay >= 45) {
        sharedFailureWarning =
          "Rides the delayed feeder train all the way to the terminal—vulnerable if ghat/suburban congestion worsens.";
      }

      const isFeasible = infeasibilityCodes.length === 0;
      const onlyOverBudget =
        infeasibilityCodes.length === 1 &&
        infeasibilityCodes[0] === "exceeds_budget";

      const inventoryDisclosureLabel =
        alt.seatAvailabilityStatus === "sold_out"
          ? "Unavailable (Demo chart closed)"
          : `Unverified live seats (Demo cap: ${alt.availableSeatsCount})`;

      return {
        alternative: alt,
        isFeasible,
        isRecommendedPrimary: false,
        passengers,
        baseJourneyGroupCostINR,
        alternativeTotalGroupCostINR,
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
        timeSavedVsNextBestMinutes: 0,
        additionalDistanceKm: canApplyRoadOverride
          ? roadOverride.distanceKm
          : (alt.additionalDistanceKm ?? 0),
        transfersCount: alt.transfersCount ?? Math.max(1, alt.modes.length - 1),
        restOpportunityMinutes: alt.restOpportunityMinutes ?? 360,
        reliability: alt.reliability ?? "moderate",
        isDependentAlternative,
        sharedFailureGroup: alt.corridorDependencyGroup ?? null,
        sharedFailureWarning,
        boardingRuleStatus,
        boardingRuleWarning,
        inventoryDisclosureLabel,
        requiresExplicitBudgetApproval: onlyOverBudget,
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

  // Compute timeSavedVsNextBestMinutes relative to the slowest feasible arrival
  const feasibleRaw = rawEvaluated.filter((item) => item.isFeasible);
  const latestFeasibleArrival =
    feasibleRaw.length > 0
      ? Math.max(...feasibleRaw.map((f) => f.effectiveDestinationArrivalMinutes))
      : 0;
  for (const item of rawEvaluated) {
    if (item.isFeasible && latestFeasibleArrival > 0) {
      item.timeSavedVsNextBestMinutes = Math.max(
        0,
        latestFeasibleArrival - item.effectiveDestinationArrivalMinutes
      );
    }
  }

  // Prioritize genuinely independent options ahead of correlated dependent duplicates,
  // then lowest additional cost, then earliest destination arrival.
  const feasibleAlternatives = feasibleRaw.sort(
    (a, b) =>
      Number(a.isDependentAlternative) - Number(b.isDependentAlternative) ||
      a.totalAdditionalCostINR - b.totalAdditionalCostINR ||
      a.effectiveDestinationArrivalMinutes -
        b.effectiveDestinationArrivalMinutes
  );

  if (feasibleAlternatives[0]) {
    feasibleAlternatives[0].isRecommendedPrimary = true;
  }

  const infeasibleAlternatives = rawEvaluated.filter((item) => !item.isFeasible);
  const overBudgetAlternatives = infeasibleAlternatives.filter(
    (item) => item.requiresExplicitBudgetApproval
  );

  const primaryDecisionWindow = buildPrimaryDecisionWindow({
    primaryFeasible: feasibleAlternatives[0] ?? null,
    infeasibleAlternatives,
    currentClockMinutes,
    uncertaintyBufferMinutes,
  });

  // Stay Aboard vs Switch Early comparison (Module 26)
  const primaryArrivalMin =
    parseClockToMinutes(scheduledPrimaryArrival24, 0) + firstDelay;
  const primaryDepartureMin =
    parseClockToMinutes(scheduledPrimaryDeparture24, 0) + secondDelay;
  const stayAboardMargin =
    primaryDepartureMin - primaryArrivalMin - requiredTransferMinutes;
  const stayAboardFeasible = stayAboardMargin >= 0;

  const earlySwitchCandidate =
    feasibleAlternatives.find(
      (f) => f.alternative.switchingStationSequence < terminalSequence
    ) ?? null;

  let recommendedStrategy: StayAboardComparison["recommendedStrategy"] =
    "stay_aboard";
  let rationale = `Staying aboard reaches Mumbai Terminal with ${stayAboardMargin}m beyond platform transfer time—no paid switch needed.`;

  if (!stayAboardFeasible) {
    if (earlySwitchCandidate) {
      recommendedStrategy = "switch_early";
      rationale = `Staying aboard reaches Mumbai Terminal at ${
        formatMinutesFromMidnight(primaryArrivalMin).time12h
      } and misses Train 2 by ${Math.abs(
        stayAboardMargin
      )}m. Switching early at ${
        earlySwitchCandidate.alternative.switchingPoint
      } (+${formatINR(
        earlySwitchCandidate.totalAdditionalCostINR
      )}) reaches New Delhi at ${
        earlySwitchCandidate.effectiveDestinationArrivalFormatted
      }.`;
    } else {
      recommendedStrategy = "rebook_from_terminal";
      rationale = `Original connection is missed by ${Math.abs(
        stayAboardMargin
      )}m and intermediate switches have passed—rebook the next independent departure from Mumbai Terminal.`;
    }
  } else if (stayAboardMargin < 12 && earlySwitchCandidate) {
    recommendedStrategy = "switch_early";
    rationale = `Staying aboard leaves only ${stayAboardMargin}m buffer in ${weatherCondition.replace(
      "_",
      " "
    )} conditions; switching early at ${
      earlySwitchCandidate.alternative.switchingPoint
    } provides a safer ${earlySwitchCandidate.transferSlackMinutes}m transfer margin.`;
  }

  const stayAboardComparison: StayAboardComparison = {
    stayAboardStationName: "Mumbai Terminal (MMCT)",
    stayAboardArrivalFormatted:
      formatMinutesFromMidnight(primaryArrivalMin).fullLabel,
    stayAboardTransferMarginMinutes: stayAboardMargin,
    stayAboardFeasibleForOriginalConnection: stayAboardFeasible,
    stayAboardSummary: stayAboardFeasible
      ? `${stayAboardMargin}m transfer margin remaining at Mumbai Terminal`
      : `Misses Mumbai Terminal connection by ${Math.abs(stayAboardMargin)}m`,
    switchEarlyAlternativeId: earlySwitchCandidate?.alternative.id ?? null,
    switchEarlyStationName:
      earlySwitchCandidate?.alternative.switchingPoint ?? null,
    switchEarlyArrivalAtDestinationFormatted:
      earlySwitchCandidate?.effectiveDestinationArrivalFormatted ?? null,
    switchEarlyExtraCostINR:
      earlySwitchCandidate?.totalAdditionalCostINR ?? null,
    recommendedStrategy,
    rationale,
  };

  return {
    currentPosition: currentCheckpoint,
    currentClockMinutes,
    uncertaintyBufferMinutes,
    feasibleAlternatives,
    overBudgetAlternatives,
    infeasibleAlternatives,
    allEvaluated: [...feasibleAlternatives, ...infeasibleAlternatives],
    primaryDecisionWindow,
    stayAboardComparison,
  };
}

const RELIABILITY_RANK: Record<ReliabilityTier, number> = {
  high: 3,
  moderate: 2,
  variable: 1,
};

/**
 * Filters and sorts evaluated recovery options for `/recovery` across all 8 required criteria:
 * Cheapest, Fastest, Most reliable, Minimum transfers, Shortest distance, Maximum rest,
 * Within budget, and Before deadline.
 */
export function filterAndSortRecoveryAlternatives(params: {
  evaluated: EvaluatedRecoveryAlternative[];
  sortBy: RecoveryCenterSortFilter;
  withinBudgetOnly?: boolean;
  beforeDeadlineOnly?: boolean;
  independentOnly?: boolean;
}): EvaluatedRecoveryAlternative[] {
  const {
    evaluated,
    sortBy,
    withinBudgetOnly = false,
    beforeDeadlineOnly = false,
    independentOnly = false,
  } = params;

  const filtered = evaluated.filter((item) => {
    if (
      withinBudgetOnly &&
      item.infeasibilityCodes.includes("exceeds_budget")
    ) {
      return false;
    }
    if (
      beforeDeadlineOnly &&
      item.infeasibilityCodes.includes("exceeds_arrival_deadline")
    ) {
      return false;
    }
    if (independentOnly && item.isDependentAlternative) {
      return false;
    }
    return true;
  });

  return [...filtered].sort((a, b) => {
    // Always keep feasible options ahead of expired/unreachable options unless user is inspecting infeasible ones
    if (a.isFeasible !== b.isFeasible) {
      return a.isFeasible ? -1 : 1;
    }

    switch (sortBy) {
      case "cheapest":
        return (
          a.totalAdditionalCostINR - b.totalAdditionalCostINR ||
          Number(a.isDependentAlternative) - Number(b.isDependentAlternative)
        );
      case "fastest":
        return (
          a.effectiveDestinationArrivalMinutes -
            b.effectiveDestinationArrivalMinutes ||
          Number(a.isDependentAlternative) - Number(b.isDependentAlternative)
        );
      case "most_reliable":
        return (
          Number(a.isDependentAlternative) - Number(b.isDependentAlternative) ||
          RELIABILITY_RANK[b.reliability] - RELIABILITY_RANK[a.reliability] ||
          b.transferSlackMinutes - a.transferSlackMinutes
        );
      case "minimum_transfers":
        return (
          a.transfersCount - b.transfersCount ||
          a.totalAdditionalCostINR - b.totalAdditionalCostINR
        );
      case "shortest_distance":
        return (
          a.additionalDistanceKm - b.additionalDistanceKm ||
          a.effectiveDestinationArrivalMinutes -
            b.effectiveDestinationArrivalMinutes
        );
      case "maximum_rest":
        return (
          b.restOpportunityMinutes - a.restOpportunityMinutes ||
          a.totalAdditionalCostINR - b.totalAdditionalCostINR
        );
      case "recommended":
      default:
        return (
          Number(a.isDependentAlternative) - Number(b.isDependentAlternative) ||
          a.totalAdditionalCostINR - b.totalAdditionalCostINR ||
          a.effectiveDestinationArrivalMinutes -
            b.effectiveDestinationArrivalMinutes
        );
    }
  });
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
      summaryNote: `Decide by ${formatted.fullLabel} (${remainingLabel} left; based on ${constraintText}${
        uncertaintyBufferMinutes > 0
          ? ` + ${uncertaintyBufferMinutes}m weather/update cushion`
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
        ? "No backup routes listed for this journey."
        : "Listed backup options have already departed, passed your current stop, exceeded your budget, or run out of seats.",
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

export function rankRecoveryAlternatives(
  alternatives: RecoveryAlternative[],
  status: ConnectionRiskStatus,
  maxExtraBudgetINR?: number,
  context?: Partial<
    Omit<
      RecoveryEvaluationParams,
      "alternatives" | "riskStatus" | "maxExtraBudgetINR"
    >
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
    destinationArrivalDeadlineMinutes:
      context?.destinationArrivalDeadlineMinutes,
  });

  return summary.feasibleAlternatives.map((item) => item.alternative);
}
