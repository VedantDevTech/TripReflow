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
  OriginalJourneyBaselineComparison,
  OvernightWaitingOption,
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

  const passengersCount = Math.max(1, Math.round(input.passengers ?? 1));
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
    passengers: passengersCount,
    maxExtraBudgetINR: input.maxExtraBudgetINR,
    destinationArrivalDeadlineMinutes: input.destinationArrivalDeadlineMinutes,
  });

  const transferBufferDeficitMinutes = isShortfall ? shortfallMinutes : 0;
  const connectingTrainAlreadyDeparted =
    effectiveArrivalMinutes > effectiveDepartureMinutes ||
    recoverySummary.currentClockMinutes >= effectiveDepartureMinutes;

  const riskExplanationReasons = buildRiskExplanationReasons({
    firstDelay,
    secondDelay,
    requiredTransfer,
    remainingBufferMinutes,
    transferBufferDeficitMinutes,
    weatherCondition: input.weatherCondition,
    weatherCushion,
    dataFreshness: input.dataFreshness,
    scheduledArrivalFormatted: formatMinutesFromMidnight(scheduledArrivalMinutes)
      .time12h,
    effectiveArrivalFormatted: formattedArrival.time12h,
    effectiveDepartureFormatted: formattedDeparture.time12h,
  });

  const originalJourneyComparison: OriginalJourneyBaselineComparison = {
    corridorLabel: `${OFFICIAL_FOG_MODE_JOURNEY.leg1.from} → ${OFFICIAL_FOG_MODE_JOURNEY.leg1.to} → ${OFFICIAL_FOG_MODE_JOURNEY.leg2.to}`,
    scheduledInterchangeArrivalFormatted:
      formatMinutesFromMidnight(scheduledArrivalMinutes).fullLabel,
    scheduledOnwardDepartureFormatted:
      formatMinutesFromMidnight(scheduledDepartureMinutes).fullLabel,
    originalDestinationArrivalFormatted: "04:20 AM (+1 day)",
    originalBaseGroupCostINR: 2890 * passengersCount,
    statusSummary: isShortfall
      ? `Missed by ${transferBufferDeficitMinutes}m (arrives ${formattedArrival.time12h} vs ${formattedDeparture.time12h} departure)`
      : `Feasible with ${remainingBufferMinutes}m remaining buffer`,
  };

  const overnightWaitingOptions = buildOvernightWaitingOptions({
    riskStatus,
    connectingTrainAlreadyDeparted,
    feasibleCount: recoverySummary.feasibleAlternatives.length,
    effectiveArrivalMinutes,
    passengers: passengersCount,
  });

  const nextActionChecklist = buildNextActionChecklist({
    riskStatus,
    connectingTrainAlreadyDeparted,
    primaryAlternative: recoverySummary.feasibleAlternatives[0] ?? null,
    hasOvernightOptions: overnightWaitingOptions.length > 0,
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
    transferBufferDeficitMinutes,
    isShortfall,
    shortfallMinutes,
    bufferSummaryLabel,
    recommendedSafetyMarginMinutes,
    uncertaintyBufferMinutes,
    riskStatus,
    riskLabel,
    riskExplanationReasons,
    connectingTrainAlreadyDeparted,
    originalJourneyComparison,
    overnightWaitingOptions,
    nextActionChecklist,
    dataConfidenceLabel: confidenceMeta.label,
    dataConfidenceDescription: confidenceMeta.description,
    weatherImpactNote: WEATHER_IMPACT_NOTES[input.weatherCondition],
    decisionWindow: recoverySummary.primaryDecisionWindow,
    evaluatedAlternatives: recoverySummary.allEvaluated,
    recoveryRecommendation,
  };
}

function buildRiskExplanationReasons(params: {
  firstDelay: number;
  secondDelay: number;
  requiredTransfer: number;
  remainingBufferMinutes: number;
  transferBufferDeficitMinutes: number;
  weatherCondition: WeatherCondition;
  weatherCushion: number;
  dataFreshness: DataFreshness;
  scheduledArrivalFormatted: string;
  effectiveArrivalFormatted: string;
  effectiveDepartureFormatted: string;
}): string[] {
  const reasons: string[] = [];

  if (params.firstDelay > 0) {
    reasons.push(
      `First train is delayed by ${params.firstDelay}m, shifting interchange arrival from ${params.scheduledArrivalFormatted} to ${params.effectiveArrivalFormatted}.`
    );
  } else {
    reasons.push(
      `First train is currently running on schedule (${params.scheduledArrivalFormatted} interchange arrival).`
    );
  }

  if (params.secondDelay > 0) {
    reasons.push(
      `Connecting train is also delayed by ${params.secondDelay}m (revised departure ${params.effectiveDepartureFormatted}).`
    );
  }

  if (params.transferBufferDeficitMinutes > 0) {
    reasons.push(
      `Minimum platform/station transfer requires ${params.requiredTransfer}m, creating a ${params.transferBufferDeficitMinutes}m transfer buffer deficit against ${params.effectiveDepartureFormatted} departure.`
    );
  } else {
    reasons.push(
      `After deducting ${params.requiredTransfer}m required platform transfer time, ${params.remainingBufferMinutes}m buffer remains.`
    );
  }

  if (params.weatherCushion > 0) {
    reasons.push(
      `Winter ${params.weatherCondition.replace("_", " ")} adds a +${params.weatherCushion}m safety cushion for slower approaches and crowded foot-overbridges.`
    );
  }

  if (params.dataFreshness === "stale" || params.dataFreshness === "insufficient") {
    reasons.push(
      params.dataFreshness === "insufficient"
        ? "Live train telemetry is currently unavailable; verify platform display boards before cancelling any ticket."
        : "Train position telemetry is older than 25 minutes; allow extra decision margin."
    );
  }

  return reasons;
}

function buildOvernightWaitingOptions(params: {
  riskStatus: ConnectionRiskStatus;
  connectingTrainAlreadyDeparted: boolean;
  feasibleCount: number;
  effectiveArrivalMinutes: number;
  passengers: number;
}): OvernightWaitingOption[] {
  const {
    riskStatus,
    connectingTrainAlreadyDeparted,
    feasibleCount,
    effectiveArrivalMinutes,
    passengers,
  } = params;

  if (
    riskStatus !== "missed" &&
    !connectingTrainAlreadyDeparted
  ) {
    return [];
  }

  // Surface overnight waiting options when same-day options are exhausted or arrival is late afternoon/evening
  if (feasibleCount > 0 && effectiveArrivalMinutes < 15 * 60) {
    return [];
  }

  const roomsNeeded = Math.ceil(passengers / 2);

  return [
    {
      id: "wait-mmct-retiring-pod",
      hubName: "Mumbai Central Station",
      hubCode: "MMCT",
      facilityType: "station_retiring_room",
      title: "IRCTC Station Retiring Room / AC Pod Lounge (Advisory)",
      estimatedStayCostINR: 950 * roomsNeeded,
      suggestedNextDepartureLabel: "Next day 06:10 AM / 08:50 AM Northbound Express",
      safetyAndBookingNote:
        "Requires valid PNR and manual availability check on official IRCTC Tourism portal; room availability is not confirmed by TripReflow.",
      dataStatus: "simulated",
    },
    {
      id: "wait-mumbai-transit-hotel",
      hubName: "Mumbai Central / Dadar Transit Precinct",
      hubCode: "MMCT",
      facilityType: "nearby_transit_hotel",
      title: "Overnight Budget Transit Stay + Next-Morning Rail/Flight",
      estimatedStayCostINR: 2200 * roomsNeeded,
      suggestedNextDepartureLabel: "Next morning trunk train or 07:00 AM BOM–DEL flight",
      safetyAndBookingNote:
        "Recommended when all same-day onward connections have departed and winter fog makes late-night highway travel unsafe. Book directly with verified providers.",
      dataStatus: "simulated",
    },
  ];
}

function buildNextActionChecklist(params: {
  riskStatus: ConnectionRiskStatus;
  connectingTrainAlreadyDeparted: boolean;
  primaryAlternative: EvaluatedRecoveryAlternative | null;
  hasOvernightOptions: boolean;
}): string[] {
  const steps: string[] = [];

  if (params.riskStatus === "safe") {
    steps.push(
      "Remain aboard your scheduled train and monitor platform announcements 20 minutes before arrival."
    );
    return steps;
  }

  steps.push(
    "Confirm live running status on station display boards or official railway enquiry before cancelling your onward ticket."
  );

  if (params.primaryAlternative) {
    steps.push(
      `Check real-time seat/fare availability on an authorized booking portal for "${params.primaryAlternative.alternative.title}" before the ${params.primaryAlternative.decisionDeadlineFormatted} decision cutoff (TripReflow does not auto-book or hold inventory).`
    );
    if (
      params.primaryAlternative.boardingRuleStatus ===
      "verified_halt_conditional_boarding"
    ) {
      steps.push(
        "Verify Indian Railways boarding-point rules with the TTE/IRCTC portal before attempting to board an existing PNR at a downstream station."
      );
    }
  }

  if (params.riskStatus === "missed" || params.connectingTrainAlreadyDeparted) {
    steps.push(
      "If your independently booked connecting train is missed due to late arrival, review official TDR / cancellation rules manually within the operator's statutory filing window."
    );
  }

  if (params.hasOvernightOptions) {
    steps.push(
      "Because viable same-day departures have passed, evaluate a station retiring room or nearby transit stay and book next-morning departures directly on an authorized portal (TripReflow does not auto-book or hold inventory)."
    );
  }

  return steps;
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
