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
  clear: "Normal corridor visibility. Standard station transfer pacing applies.",
  light_mist:
    "Light winter mist along suburban approach. Minor caution speed restrictions possible (+5m recommended buffer).",
  moderate_fog:
    "Moderate winter fog active. Signalling caution orders can widen arrival variance (+15m recommended buffer).",
  dense_fog:
    "Dense fog advisory active. High corridor drift risk and slower platform dispersal (+25m recommended buffer).",
};

const DATA_CONFIDENCE_METADATA: Record<
  DataFreshness,
  { label: string; description: string; extraCautionMinutes: number }
> = {
  live: {
    label: "High — Live Feed (< 2 min)",
    description:
      "Recent section-control checkpoint reported within the last 2 minutes.",
    extraCautionMinutes: 0,
  },
  recent: {
    label: "Moderate — Recent Update (8 min ago)",
    description:
      "Last intermediate station timestamp is 8 minutes old; minor drift possible.",
    extraCautionMinutes: 5,
  },
  stale: {
    label: "Low — Stale Telemetry (25+ min ago)",
    description:
      "Upstream train has not reported since the previous block section. Treat thin margins with caution.",
    extraCautionMinutes: 12,
  },
  insufficient: {
    label: "Insufficient Data — Feed Unavailable",
    description:
      "Live running telemetry is currently incomplete or unreported. Nominal schedule arithmetic is shown below, but connection safety cannot be verified automatically.",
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
      ? "Insufficient Data (Schedule Shortfall)"
      : "Insufficient Telemetry — Verify Live";
  } else if (remainingBufferMinutes < 0) {
    riskStatus = "missed";
    riskLabel = "Connection Missed";
  } else if (
    remainingBufferMinutes < Math.max(8, Math.floor(weatherCushion * 0.5))
  ) {
    riskStatus = "high_risk";
    riskLabel = "High Connection Risk";
  } else if (remainingBufferMinutes < recommendedSafetyMarginMinutes) {
    riskStatus = "tight";
    riskLabel = "Tight Transfer Window";
  } else {
    riskStatus = "safe";
    riskLabel = "Comfortable Connection";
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
        "Hold irreversible rebooking; verify station telemetry before decision cutoff",
      actionType: "verify_live_board",
      explanation:
        remainingBufferMinutes < 0
          ? `Reported inputs indicate a ${shortfallMinutes} min shortfall, and live train updates are currently incomplete.${
              primaryAlternative
                ? ` Keep "${primaryAlternative.alternative.title}" (+${formatINR(
                    primaryAlternative.totalAdditionalCostINR
                  )}) on standby.`
                : " All preloaded backup windows have passed or lack seats."
            }`
          : `Nominal arithmetic leaves ${formatDurationMinutes(
              remainingBufferMinutes
            )} above minimum transfer time, but live position data is incomplete. Re-verify station boards before committing.`,
      lastSafeDecisionNote,
    };
  }

  if (riskStatus === "missed") {
    if (!primaryAlternative) {
      return {
        headline:
          "Primary connection missed and preloaded recovery options unavailable",
        actionType: "no_viable_recovery",
        explanation: `Train 1 arrives ${shortfallMinutes} min after the boarding cutoff for Train 2, and all candidate recovery routes have either departed, become unreachable from your current position, or exceeded constraints.`,
        lastSafeDecisionNote,
      };
    }

    const isIntermediate =
      primaryAlternative.alternative.strategyType === "intermediate_intercept";

    return {
      headline: isIntermediate
        ? `Connection missed at terminal — switch early via ${primaryAlternative.alternative.switchingPoint}`
        : `Connection missed — rebook onto ${primaryAlternative.alternative.title}`,
      actionType: isIntermediate ? "switch_intermediate" : "rebook_onward",
      explanation: `Train 1 misses the primary transfer by ${shortfallMinutes} min. Best feasible recovery: ${
        primaryAlternative.alternative.title
      } (departs ${
        primaryAlternative.effectiveAlternativeDepartureFormatted
      }, +${formatINR(primaryAlternative.totalAdditionalCostINR)}).`,
      lastSafeDecisionNote,
    };
  }

  if (riskStatus === "high_risk") {
    if (!primaryAlternative) {
      return {
        headline:
          "Critical buffer with no remaining standby alternatives — rush platform transfer",
        actionType: "prepare_fast_transfer",
        explanation: `Only ${remainingBufferMinutes} min remains after platform transfer and backup departures are no longer feasible.`,
        lastSafeDecisionNote,
      };
    }

    return {
      headline:
        "Critical buffer — pre-stage recovery before Last Safe Decision Window",
      actionType:
        primaryAlternative.alternative.strategyType === "intermediate_intercept"
          ? "switch_intermediate"
          : "prepare_fast_transfer",
      explanation: `Only ${remainingBufferMinutes} min remains after platform transfer${
        weatherCondition !== "clear"
          ? " under winter visibility caution"
          : ""
      }. Primary standby: ${primaryAlternative.alternative.title} (+${formatINR(
        primaryAlternative.totalAdditionalCostINR
      )}).`,
      lastSafeDecisionNote,
    };
  }

  if (riskStatus === "tight") {
    return {
      headline:
        "Connection achievable with brisk transfer — monitor standby cutoff",
      actionType: "prepare_fast_transfer",
      explanation: `You have ${remainingBufferMinutes} min above minimum platform walk time, tighter than the recommended ${
        weatherCondition !== "clear" ? "winter-adjusted " : ""
      }cushion.${
        primaryAlternative
          ? ` Backup "${primaryAlternative.alternative.title}" remains viable if delay grows.`
          : ""
      }`,
      lastSafeDecisionNote,
    };
  }

  return {
    headline: "Stay on planned itinerary — transfer buffer is healthy",
    actionType: "continue_planned",
    explanation: `After accounting for the required transfer duration, ${remainingBufferMinutes} min of buffer remains. Continue monitoring corridor telemetry.`,
    lastSafeDecisionNote,
  };
}
