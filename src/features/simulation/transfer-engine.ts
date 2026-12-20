import {
  FOG_MODE_RECOVERY_ALTERNATIVES,
  OFFICIAL_FOG_MODE_JOURNEY,
} from "@/data/demo/fog-simulator";
import {
  computeUncertaintyBufferMinutes,
  evaluateRecoveryOptions,
} from "@/features/recovery";
import {
  formatDurationMinutes,
  formatINR,
  formatMinutesFromMidnight,
  parseClockToMinutes,
} from "@/lib/utils";
import type {
  ConnectionRiskStatus,
  DataFreshness,
  DecisionWindowEvaluation,
  EvaluatedRecoveryAlternative,
  TransferSimulationInput,
  TransferSimulationResult,
  WeatherCondition,
} from "@/types/journey";

const WEATHER_SAFETY_CUSHION_MINUTES: Record<WeatherCondition, number> = {
  clear: 0,
  light_mist: 5,
  moderate_fog: 15,
  dense_fog: 25,
};

const WEATHER_IMPACT_NOTES: Record<WeatherCondition, string> = {
  clear: "Clear weather along the route. Normal walking time between platforms applies.",
  light_mist:
    "Light morning mist ahead. Trains may slow slightly—allowing 5 extra minutes is helpful.",
  moderate_fog:
    "Winter fog reported along the route. Trains often run slower in low visibility (+15m extra cushion recommended).",
  dense_fog:
    "Heavy winter fog alert. Expect slower train speeds and busier platforms (+25m extra cushion recommended).",
};

const DATA_CONFIDENCE_METADATA: Record<
  DataFreshness,
  { label: string; description: string; extraCautionMinutes: number }
> = {
  live: {
    label: "Live update (< 2 mins ago)",
    description:
      "Train location was updated within the last 2 minutes.",
    extraCautionMinutes: 0,
  },
  recent: {
    label: "Updated 8 mins ago",
    description:
      "Last station update was 8 minutes ago; minor timing shifts are possible.",
    extraCautionMinutes: 5,
  },
  stale: {
    label: "Older update (25+ mins ago)",
    description:
      "Location has not updated for over 25 minutes. Leave extra room if your connection is close.",
    extraCautionMinutes: 12,
  },
  insufficient: {
    label: "Live updates unavailable",
    description:
      "Real-time train location is currently unavailable. Scheduled times are shown below—please check station display boards.",
    extraCautionMinutes: 0,
  },
};

/**
 * Pure deterministic calculation engine for TripReflow's Official Fog Mode What-If Simulator,
 * Predictive Connection Risk Engine, and Dynamic Last Safe Decision Window (Modules 04, 05, 06, 09, 10, 11).
 *
 * Exact core arithmetic:
 * - Effective Arrival   = Scheduled Arrival + First Train Delay
 * - Effective Departure = Scheduled Departure + Second Train Delay
 * - Available Transfer  = Effective Departure - Effective Arrival
 * - Remaining Margin    = Effective Departure - Effective Arrival - Required Transfer Duration
 *
 * Last Safe Decision Window is calculated dynamically per candidate recovery alternative from:
 * alternative departure, transfer duration, booking cutoff, reporting lead, uncertainty buffer,
 * and current journey position (handling expired and unavailable options explicitly).
 */
export function evaluateTransferConnection(
  input: TransferSimulationInput
): TransferSimulationResult {
  const firstDelay = Math.max(0, Math.round(input.firstTrainDelayMinutes));
  const secondDelay = Math.max(0, Math.round(input.secondTrainDelayMinutes));
  const requiredTransfer = Math.max(1, Math.round(input.requiredTransferMinutes));

  const scheduledArrivalMinutes = parseClockToMinutes(
    input.scheduledArrival24,
    input.scheduledArrivalDayOffset ?? 0
  );
  const scheduledDepartureMinutes = parseClockToMinutes(
    input.scheduledDeparture24,
    input.scheduledDepartureDayOffset ?? 0
  );

  const effectiveArrivalMinutes = scheduledArrivalMinutes + firstDelay;
  const effectiveDepartureMinutes = scheduledDepartureMinutes + secondDelay;

  const availableTransferMinutes =
    effectiveDepartureMinutes - effectiveArrivalMinutes;
  const remainingBufferMinutes =
    effectiveDepartureMinutes - effectiveArrivalMinutes - requiredTransfer;

  const isShortfall = remainingBufferMinutes < 0;
  const shortfallMinutes = isShortfall ? Math.abs(remainingBufferMinutes) : 0;

  const bufferSummaryLabel = isShortfall
    ? `${shortfallMinutes} min shortfall`
    : `${remainingBufferMinutes} min remaining buffer`;

  const formattedArrival = formatMinutesFromMidnight(effectiveArrivalMinutes);
  const formattedDeparture = formatMinutesFromMidnight(effectiveDepartureMinutes);

  const weatherCushion = WEATHER_SAFETY_CUSHION_MINUTES[input.weatherCondition];
  const confidenceMeta = DATA_CONFIDENCE_METADATA[input.dataFreshness];
  const uncertaintyBufferMinutes = computeUncertaintyBufferMinutes(
    input.weatherCondition,
    input.dataFreshness
  );

  const recommendedSafetyMarginMinutes =
    20 + weatherCushion + confidenceMeta.extraCautionMinutes;

  let riskStatus: ConnectionRiskStatus;
  let riskLabel: string;

  if (input.dataFreshness === "insufficient") {
    riskStatus = "insufficient_data";
    riskLabel = isShortfall
      ? "No Live Updates (Likely Missed)"
      : "No Live Updates — Check Station Board";
  } else if (remainingBufferMinutes < 0) {
    riskStatus = "missed";
    riskLabel = "Connection Missed";
  } else if (
    remainingBufferMinutes < Math.max(8, Math.floor(weatherCushion * 0.5))
  ) {
    riskStatus = "high_risk";
    riskLabel = "High Risk of Missing";
  } else if (remainingBufferMinutes < recommendedSafetyMarginMinutes) {
    riskStatus = "tight";
    riskLabel = "Tight Connection";
  } else {
    riskStatus = "safe";
    riskLabel = "On Track — Comfortable";
  }

  const alternativesToEvaluate =
    input.candidateAlternatives ?? FOG_MODE_RECOVERY_ALTERNATIVES;
  const checkpointsToUse =
    input.checkpoints ?? OFFICIAL_FOG_MODE_JOURNEY.checkpoints;
  const currentPositionCode =
    input.currentPositionCode ??
    OFFICIAL_FOG_MODE_JOURNEY.defaultCurrentPositionCode;

  const recoverySummary = evaluateRecoveryOptions({
    alternatives: alternativesToEvaluate,
    riskStatus,
    firstTrainDelayMinutes: firstDelay,
    secondTrainDelayMinutes: secondDelay,
    weatherCondition: input.weatherCondition,
    dataFreshness: input.dataFreshness,
    checkpoints: checkpointsToUse,
    currentPositionCode,
    currentClockMinutes: input.currentClockMinutes,
    passengers: input.passengers ?? 1,
    maxExtraBudgetINR: input.maxExtraBudgetINR,
    destinationArrivalDeadlineMinutes: input.destinationArrivalDeadlineMinutes,
  });

  const recoveryRecommendation = buildRecoveryRecommendation({
    riskStatus,
    remainingBufferMinutes,
    shortfallMinutes,
    weatherCondition: input.weatherCondition,
    decisionWindow: recoverySummary.primaryDecisionWindow,
    primaryAlternative: recoverySummary.feasibleAlternatives[0] ?? null,
  });

  return {
    scheduledArrivalMinutes,
    scheduledDepartureMinutes,
    effectiveArrivalMinutes,
    effectiveDepartureMinutes,
    effectiveArrivalFormatted: formattedArrival.time12h,
    effectiveArrivalDayBadge: formattedArrival.dayBadge,
    effectiveDepartureFormatted: formattedDeparture.time12h,
    effectiveDepartureDayBadge: formattedDeparture.dayBadge,
    availableTransferMinutes,
    requiredTransferMinutes: requiredTransfer,
    remainingBufferMinutes,
    isShortfall,
    shortfallMinutes,
    bufferSummaryLabel,
    recommendedSafetyMarginMinutes,
    uncertaintyBufferMinutes,
    riskStatus,
    riskLabel,
    dataConfidenceLabel: confidenceMeta.label,
    dataConfidenceDescription: confidenceMeta.description,
    weatherImpactNote: WEATHER_IMPACT_NOTES[input.weatherCondition],
    decisionWindow: recoverySummary.primaryDecisionWindow,
    evaluatedAlternatives: recoverySummary.allEvaluated,
    recoveryRecommendation,
  };
}

function buildRecoveryRecommendation(params: {
  riskStatus: ConnectionRiskStatus;
  remainingBufferMinutes: number;
  shortfallMinutes: number;
  weatherCondition: WeatherCondition;
  decisionWindow: DecisionWindowEvaluation;
  primaryAlternative: EvaluatedRecoveryAlternative | null;
}): TransferSimulationResult["recoveryRecommendation"] {
  const {
    riskStatus,
    remainingBufferMinutes,
    shortfallMinutes,
    weatherCondition,
    decisionWindow,
    primaryAlternative,
  } = params;

  const lastSafeDecisionNote = decisionWindow.summaryNote;

  if (riskStatus === "insufficient_data") {
    return {
      headline:
        "Wait before rebooking — check live station boards first",
      actionType: "verify_live_board",
      explanation:
        remainingBufferMinutes < 0
          ? `With this delay, you would miss your connection by ${shortfallMinutes} minutes, and live updates are currently offline.${
              primaryAlternative
                ? ` Keep "${primaryAlternative.alternative.title}" (+${formatINR(
                    primaryAlternative.totalAdditionalCostINR
                  )}) ready as a backup.`
                : " Earlier backup departures have already passed or are full."
            }`
          : `Schedule times leave ${formatDurationMinutes(
              remainingBufferMinutes
            )} to spare after changing platforms, but live train updates are offline. Confirm announcements at the station.`,
      lastSafeDecisionNote,
    };
  }

  if (riskStatus === "missed") {
    if (!primaryAlternative) {
      return {
        headline:
          "Connection missed — sample backup options are no longer available",
        actionType: "no_viable_recovery",
        explanation: `Your first train arrives ${shortfallMinutes} minutes too late to make the transfer, and all listed backup departures have either already left, passed your current stop, or run out of seats.`,
        lastSafeDecisionNote,
      };
    }

    const isIntermediate =
      primaryAlternative.alternative.strategyType === "intermediate_intercept";

    return {
      headline: isIntermediate
        ? `You will miss the Mumbai transfer — switch early at ${primaryAlternative.alternative.switchingPoint}`
        : `You will miss Train 2 — switch to ${primaryAlternative.alternative.title}`,
      actionType: isIntermediate ? "switch_intermediate" : "rebook_onward",
      explanation: `You would miss your planned connection by ${shortfallMinutes} minutes. Recommended alternative: ${
        primaryAlternative.alternative.title
      } (leaves ${
        primaryAlternative.effectiveAlternativeDepartureFormatted
      }, +${formatINR(primaryAlternative.totalAdditionalCostINR)}).`,
      lastSafeDecisionNote,
    };
  }

  if (riskStatus === "high_risk") {
    if (!primaryAlternative) {
      return {
        headline:
          "Very tight transfer with no remaining backups — head straight to platform",
        actionType: "prepare_fast_transfer",
        explanation: `Only ${remainingBufferMinutes} minutes remain after walking between platforms, and later sample backups are unavailable.`,
        lastSafeDecisionNote,
      };
    }

    return {
      headline:
        "Very close connection — keep your backup option ready before the cutoff",
      actionType:
        primaryAlternative.alternative.strategyType === "intermediate_intercept"
          ? "switch_intermediate"
          : "prepare_fast_transfer",
      explanation: `Only ${remainingBufferMinutes} minutes remain after changing platforms${
        weatherCondition !== "clear"
          ? " in winter fog conditions"
          : ""
      }. Best backup if delayed further: ${primaryAlternative.alternative.title} (+${formatINR(
        primaryAlternative.totalAdditionalCostINR
      )}).`,
      lastSafeDecisionNote,
    };
  }

  if (riskStatus === "tight") {
    return {
      headline:
        "Connection is doable with a brisk walk — watch for further delays",
      actionType: "prepare_fast_transfer",
      explanation: `You have ${remainingBufferMinutes} extra minutes after platform walking time, which is tighter than our ${
        weatherCondition !== "clear" ? "winter-weather " : ""
      }comfort cushion.${
        primaryAlternative
          ? ` "${primaryAlternative.alternative.title}" stays available if needed.`
          : ""
      }`,
      lastSafeDecisionNote,
    };
  }

  return {
    headline: "Stay on your planned trains — plenty of time to transfer",
    actionType: "continue_planned",
    explanation: `After the ${formatDurationMinutes(
      remainingBufferMinutes
    )} extra cushion beyond platform walking time, your connection looks comfortable. We will alert you if delays build up.`,
    lastSafeDecisionNote,
  };
}
