import {
  formatDurationMinutes,
  formatMinutesFromMidnight,
  parseClockToMinutes,
} from "@/lib/utils";
import type {
  ConnectionRiskStatus,
  DataFreshness,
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
    description: "Recent section-control checkpoint reported within the last 2 minutes.",
    extraCautionMinutes: 0,
  },
  recent: {
    label: "Moderate — Recent Update (8 min ago)",
    description: "Last intermediate station timestamp is 8 minutes old; minor drift possible.",
    extraCautionMinutes: 5,
  },
  stale: {
    label: "Low — Stale Telemetry (25+ min ago)",
    description: "Upstream train has not reported since the previous block section. Treat thin margins with caution.",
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
 * Pure deterministic calculation engine for TripReflow's Official Fog Mode What-If Simulator
 * and Predictive Connection Risk Engine (Modules 04, 06, 09, 10, 11).
 *
 * Exact core arithmetic:
 * - Effective Arrival   = Scheduled Arrival + First Train Delay
 * - Effective Departure = Scheduled Departure + Second Train Delay
 * - Available Transfer  = Effective Departure - Effective Arrival
 * - Remaining Margin    = Effective Departure - Effective Arrival - Required Transfer Duration
 *
 * Zero fabricated probability percentages are ever emitted.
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

  const availableTransferMinutes = effectiveDepartureMinutes - effectiveArrivalMinutes;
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

  // Baseline comfortable buffer above minimum physical walk time is 20 minutes,
  // expanded deterministically under winter fog or stale telemetry.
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
  } else if (remainingBufferMinutes < Math.max(8, Math.floor(weatherCushion * 0.5))) {
    riskStatus = "high_risk";
    riskLabel = "High Connection Risk";
  } else if (remainingBufferMinutes < recommendedSafetyMarginMinutes) {
    riskStatus = "tight";
    riskLabel = "Tight Transfer Window";
  } else {
    riskStatus = "safe";
    riskLabel = "Comfortable Connection";
  }

  const recoveryRecommendation = buildRecoveryRecommendation({
    riskStatus,
    remainingBufferMinutes,
    shortfallMinutes,
    effectiveArrivalMinutes,
    weatherCondition: input.weatherCondition,
    dataFreshness: input.dataFreshness,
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
    riskStatus,
    riskLabel,
    dataConfidenceLabel: confidenceMeta.label,
    dataConfidenceDescription: confidenceMeta.description,
    weatherImpactNote: WEATHER_IMPACT_NOTES[input.weatherCondition],
    recoveryRecommendation,
  };
}

function buildRecoveryRecommendation(params: {
  riskStatus: ConnectionRiskStatus;
  remainingBufferMinutes: number;
  shortfallMinutes: number;
  effectiveArrivalMinutes: number;
  weatherCondition: WeatherCondition;
  dataFreshness: DataFreshness;
}): TransferSimulationResult["recoveryRecommendation"] {
  const {
    riskStatus,
    remainingBufferMinutes,
    shortfallMinutes,
    effectiveArrivalMinutes,
    weatherCondition,
  } = params;

  // Last Safe Decision Window is modeled 45 minutes prior to interchange arrival (approaching Kalyan/Thane outer hub)
  const decisionWindowClock = formatMinutesFromMidnight(effectiveArrivalMinutes - 45);

  if (riskStatus === "insufficient_data") {
    return {
      headline: "Hold irreversible rebooking; verify station telemetry at approach hub",
      actionType: "verify_live_board",
      explanation:
        remainingBufferMinutes < 0
          ? `Reported inputs indicate a ${shortfallMinutes} min shortfall, and live train updates are currently incomplete. Confirm live crossing status before Kalyan/Thane and review standby onward options below.`
          : `Nominal arithmetic leaves ${formatDurationMinutes(remainingBufferMinutes)} above minimum transfer time, but live position data is incomplete. Re-verify live station announcements before committing to platform transfer.`,
      lastSafeDecisionNote: `Re-evaluate by ${decisionWindowClock.fullLabel} (approaching intermediate junction).`,
    };
  }

  if (riskStatus === "missed") {
    return {
      headline: "Connection unviable — activate onward or intermediate-station recovery",
      actionType: "rebook_onward",
      explanation: `Train 1 arrives ${shortfallMinutes} minutes after the minimum boarding cut-off for Train 2. Compare alighting early at Thane/Kalyan to intercept the Western/Northern corridor or switching to the next confirmed departure from Mumbai.`,
      lastSafeDecisionNote: `Commit to recovery route before ${decisionWindowClock.fullLabel} to preserve intermediate-station alighting options.`,
    };
  }

  if (riskStatus === "high_risk") {
    return {
      headline: "Critical buffer — pre-select backup and evaluate intermediate-station switch",
      actionType: "switch_intermediate",
      explanation: `Only ${remainingBufferMinutes} min remains after platform transfer. Even minor yard congestion${
        weatherCondition !== "clear" ? " or winter fog caution speeds" : ""
      } can break this connection. Keep coach exit ready and review the standby recovery options below.`,
      lastSafeDecisionNote: `Last safe decision point: ${decisionWindowClock.fullLabel} prior to terminal approach.`,
    };
  }

  if (riskStatus === "tight") {
    return {
      headline: "Connection achievable with brisk transfer — monitor upstream drift",
      actionType: "prepare_fast_transfer",
      explanation: `You have ${remainingBufferMinutes} min above minimum platform walk time, which is tighter than the recommended ${
        weatherCondition !== "clear" ? "winter-adjusted " : ""
      }cushion. Position near the foot-overbridge coach before arrival and keep backup departures bookmarked.`,
      lastSafeDecisionNote: `Monitor next checkpoint update before ${decisionWindowClock.fullLabel}.`,
    };
  }

  return {
    headline: "Stay on planned itinerary — transfer buffer is healthy",
    actionType: "continue_planned",
    explanation: `After accounting for the required transfer duration, ${remainingBufferMinutes} min of buffer remains. Continue monitoring in case downstream corridor conditions shift.`,
    lastSafeDecisionNote: `Routine check scheduled at ${decisionWindowClock.fullLabel}.`,
  };
}
