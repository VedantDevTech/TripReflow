import type {
  ConnectionRiskStatus,
  TransportMode,
  WeatherCondition,
} from "@/types/journey";

/**
 * Explicit scenario origin date (Night of 18 Dec 2026 -> Morning of 19 Dec 2026 IST).
 * Kept explicitly separate from current live dates so current weather is never misrepresented
 * as historical Dec 18 weather.
 */
export const HACKATHON_SCENARIO_ORIGIN_DATE_ISO = "2026-12-18";
const ORIGIN_MIDNIGHT_EPOCH_MS = Date.parse("2026-12-18T00:00:00+05:30");

export type RecoveryVehicleCategory = "fixed_schedule" | "on_demand";

export interface HackathonSimulationInput {
  /** Minutes evening event runs past 22:00 (0..120) */
  edmLateMinutes: number;
  /** Overnight express train delay into Pune (0..120) */
  fogTrainDelayMinutes: number;
  /** Simulates missing the scheduled 11:20 PM Thane connection directly */
  forceMissedConnection?: boolean;
  /** Simulates morning alarm delay (+30 minutes) */
  missedAlarm: boolean;
  /** Simulates Pune Metro Aqua Line morning service disruption */
  metroDisruption: boolean;
  /** Traveller's total door-to-door INR travel budget ceiling */
  budgetLimitINR: number;
  /** Required arrival time in minutes from morning midnight (default 525 = 08:45 AM) */
  requiredArrivalMinutesFromMidnight?: number;
  /** Corridor weather condition scenario for visibility & transfer guidance */
  weatherScenario?: WeatherCondition;
  /** Whether the traveller requested applying a recovery option */
  applyRecommendedRecovery?: boolean;
  /** Specific recovery option ID chosen by the traveller */
  selectedRecoveryOptionId?: string;
  /** Explicit traveller approval required before any over-budget recovery can be applied */
  approveOverBudget?: boolean;
}

export interface ComputedHackathonStep {
  id: string;
  sequence: number;
  from: string;
  fromLocationId: string;
  to: string;
  toLocationId: string;
  mode: TransportMode | "rest_window";
  scheduleCategory: "fixed_schedule" | "on_demand" | "personal_rest";
  scheduledDepartureClockLabel?: string;
  departureClockLabel: string;
  arrivalClockLabel: string;
  departureISO: string;
  arrivalISO: string;
  durationMinutes: number;
  costINR: number;
  status: "on_time" | "delayed" | "missed" | "recovered";
  note: string;
  changeReason?: string;
}

export interface BoardingFeasibilityBreakdown {
  passengerArrivalAtHubMinutes: number;
  passengerArrivalAtHubLabel: string;
  stationExitMinutes: number;
  terminalTransferMinutes: number;
  terminalTransferCostINR: number;
  walkingMinutes: number;
  requiredBoardingBufferMinutes: number;
  bookingCutoffMinutes: number;
  earliestReachableBoardingMinutes: number;
  earliestReachableBoardingLabel: string;
  /** Immutable scheduled departure for fixed-schedule services; null for on-demand cabs */
  immutableScheduledDepartureMinutes: number | null;
  immutableScheduledDepartureLabel: string | null;
  immutableScheduledDepartureISO: string | null;
}

export interface HackathonRecoveryOptionEvaluation {
  id: string;
  title: string;
  summary: string;
  category: RecoveryVehicleCategory;
  modes: TransportMode[];
  boardingBreakdown: BoardingFeasibilityBreakdown;
  isReachable: boolean;
  rejectionCode:
    | null
    | "already_departed"
    | "insufficient_transfer_buffer"
    | "booking_cutoff_expired"
    | "misses_reporting_deadline";
  rejectionReason: string | null;
  /** Pre-selection budget & schedule comparison metrics */
  currentJourneyCostINR: number;
  alternativeJourneyCostINR: number;
  additionalExpenseINR: number;
  remainingBudgetINR: number;
  budgetShortfallINR: number;
  exceedsBudget: boolean;
  coditasArrivalMinutes: number;
  coditasArrivalLabel: string;
  meetsReportingDeadline: boolean;
  reportingMarginMinutes: number;
  /** Positive = arrives earlier at Coditas than unrecovered disrupted trajectory */
  arrivalImprovementMinutes: number;
  timeSavedMinutes: number;
  projectedSleepMinutes: number;
  /** Positive = gains more home sleep vs unrecovered disrupted trajectory */
  additionalSleepMinutes: number;
  wakeUpRecommendationLabel: string;
  decisionDeadlineLabel: string;
  /** True ONLY when reachable, meets 08:45 AM reporting deadline, AND stays within budget */
  isStrictlyFeasible: boolean;
  /** True when reachable & meets 08:45 AM deadline, but requires explicit over-budget approval */
  requiresBudgetApproval: boolean;
  segmentChanges: { segment: string; reason: string }[];
  reconstructedSteps: ComputedHackathonStep[];
}

export interface HackathonSimulationResult {
  scenarioOriginDateISO: string;
  weatherScenario: WeatherCondition;
  thaneArrivalClockLabel: string;
  thaneArrivalISO: string;
  missedThaneExpress: boolean;
  thaneTransferMarginMinutes: number;
  homeArrivalClockLabel: string;
  wakeUpRecommendationLabel: string;
  homeSleepMinutes: number;
  reducedSleepWarning: boolean;
  coditasArrivalClockLabel: string;
  /** Positive = minutes early before 08:45 AM reporting; negative = minutes late */
  reportingMarginMinutes: number;
  meetsReportingDeadline: boolean;
  /** Cost of unrecovered disrupted plan before applying recovery */
  unrecoveredJourneyCostINR: number;
  totalCostINR: number;
  withinBudget: boolean;
  budgetDeltaINR: number;
  budgetShortfallINR: number;
  overallRisk: ConnectionRiskStatus;
  headline: string;
  recommendation: string;
  /** True ONLY if a strictly feasible (reachable + on-time + within-budget) recovery exists and is not yet applied */
  canRecover: boolean;
  /** True if no within-budget option works, but a reachable on-time option exists if user approves extra spend */
  canRecoverWithBudgetApproval: boolean;
  /** True when caller requested applyRecommendedRecovery without approveOverBudget and only over-budget recovery existed */
  recoveryBlockedByBudget: boolean;
  appliedRecoveryOptionId: string | null;
  recommendedOption: HackathonRecoveryOptionEvaluation | null;
  overBudgetApprovalOption: HackathonRecoveryOptionEvaluation | null;
  fixedScheduleAlternatives: HackathonRecoveryOptionEvaluation[];
  onDemandAlternatives: HackathonRecoveryOptionEvaluation[];
  allEvaluatedAlternatives: HackathonRecoveryOptionEvaluation[];
  decisionDeadlineLabel: string;
  recoveryLabel: string;
  /** Baseline 0-disruption reference itinerary */
  originalBaselineSteps: ComputedHackathonStep[];
  /** Active (disrupted or explicitly recovered) itinerary */
  steps: ComputedHackathonStep[];
  segmentChangeReasons: { segment: string; reason: string }[];
}

export const DEFAULT_HACKATHON_SIM_INPUT: HackathonSimulationInput = {
  edmLateMinutes: 0,
  fogTrainDelayMinutes: 0,
  missedAlarm: false,
  metroDisruption: false,
  budgetLimitINR: 1500,
  weatherScenario: "clear",
  applyRecommendedRecovery: false,
  approveOverBudget: false,
};

interface FixedIntercityServiceSpec {
  id: string;
  title: string;
  mode: "indian_railways" | "bus_private" | "bus_govt";
  fromLabel: string;
  fromLocationId: string;
  /** Immutable scheduled departure in minutes from 2026-12-18 00:00 IST */
  immutableScheduledDepartureMinutes: number;
  baseTravelDurationMinutes: number;
  fogSensitivityFactor: number;
  fareINR: number;
  stationExitMinutes: number;
  terminalTransferMinutes: number;
  terminalTransferCostINR: number;
  walkingMinutes: number;
  requiredBoardingBufferMinutes: number;
  bookingCutoffMinutes: number;
}

/**
 * Immutable fixed-schedule overnight departures from Thane to Pune (Simulated timetable).
 * Scheduled departure times NEVER mutate based on when a delayed passenger reaches Thane.
 */
const FIXED_THANE_TO_PUNE_TIMETABLE: readonly FixedIntercityServiceSpec[] = [
  {
    id: "svc-thane-1210-ac-coach",
    title: "12:10 AM Teen Hath Naka AC Sleeper Coach",
    mode: "bus_private",
    fromLabel: "Thane Teen Hath Naka Bus Stop",
    fromLocationId: "mumbai-thane-station",
    immutableScheduledDepartureMinutes: 1440 + 10, // 12:10 AM (2026-12-19T00:10+05:30)
    baseTravelDurationMinutes: 200,
    fogSensitivityFactor: 0.6,
    fareINR: 755,
    stationExitMinutes: 5,
    terminalTransferMinutes: 10,
    terminalTransferCostINR: 65,
    walkingMinutes: 3,
    requiredBoardingBufferMinutes: 7,
    bookingCutoffMinutes: 15,
  },
  {
    id: "svc-thane-0105-night-mail",
    title: "01:05 AM Thane–Pune Night Mail Express",
    mode: "indian_railways",
    fromLabel: "Thane Railway Station",
    fromLocationId: "mumbai-thane-station",
    immutableScheduledDepartureMinutes: 1440 + 65, // 01:05 AM (2026-12-19T01:05+05:30)
    baseTravelDurationMinutes: 210,
    fogSensitivityFactor: 1.0,
    fareINR: 740,
    stationExitMinutes: 0,
    terminalTransferMinutes: 0,
    terminalTransferCostINR: 0,
    walkingMinutes: 5,
    requiredBoardingBufferMinutes: 10,
    bookingCutoffMinutes: 15,
  },
  {
    id: "svc-thane-0200-msrtc-shivneri",
    title: "02:00 AM Thane Vandana MSRTC Shivneri Coach",
    mode: "bus_govt",
    fromLabel: "Thane Vandana ST Bus Terminal",
    fromLocationId: "mumbai-thane-station",
    immutableScheduledDepartureMinutes: 1440 + 120, // 02:00 AM (2026-12-19T02:00+05:30)
    baseTravelDurationMinutes: 205,
    fogSensitivityFactor: 0.5,
    fareINR: 550,
    stationExitMinutes: 5,
    terminalTransferMinutes: 8,
    terminalTransferCostINR: 45,
    walkingMinutes: 4,
    requiredBoardingBufferMinutes: 8,
    bookingCutoffMinutes: 10,
  },
] as const;

function toScenarioEpochMs(totalMinutes: number): number {
  return ORIGIN_MIDNIGHT_EPOCH_MS + Math.round(totalMinutes) * 60_000;
}

function toScenarioISO(totalMinutes: number): string {
  const epoch = toScenarioEpochMs(totalMinutes);
  // Format with explicit +05:30 IST offset
  const istShifted = new Date(epoch + 330 * 60_000);
  const yyyy = istShifted.getUTCFullYear();
  const mm = String(istShifted.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(istShifted.getUTCDate()).padStart(2, "0");
  const hh = String(istShifted.getUTCHours()).padStart(2, "0");
  const min = String(istShifted.getUTCMinutes()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}T${hh}:${min}:00+05:30`;
}

export function formatTimelineMinutes(totalMinutes: number): string {
  const wrapped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h24 = Math.floor(wrapped / 60);
  const mins = wrapped % 60;
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, "0")}:${String(mins).padStart(2, "0")} ${suffix}`;
}

function buildBaselineZeroDisruptionSteps(): ComputedHackathonStep[] {
  // Exact 0-delay reference itinerary for before/after comparison
  return computeTrajectorySteps({
    leaveIitb: 22 * 60 + 5,
    arriveKanjurmarg: 22 * 60 + 22,
    boardLocal: 22 * 60 + 28,
    arriveThane: 22 * 60 + 53,
    edmLate: 0,
    missedThaneExpress: false,
    thaneTransferMarginMinutes: 17,
    intercitySpec: {
      mode: "indian_railways",
      scheduleCategory: "fixed_schedule",
      fromLabel: "Thane",
      fromLocationId: "mumbai-thane-station",
      scheduledDepMin: 23 * 60 + 20,
      actualDepMin: 23 * 60 + 20,
      arrPuneMin: 1440 + 175, // 02:55 AM
      costINR: 685,
      status: "on_time",
      note: "Scheduled 11:20 PM Overnight Express sleeper berth (Simulated)",
    },
    missedAlarm: false,
    metroDisruption: false,
    morningStrategy: "planned_transit",
    reportingDeadlineMin: 1440 + 525,
  }).steps;
}

function computeTrajectorySteps(params: {
  leaveIitb: number;
  arriveKanjurmarg: number;
  boardLocal: number;
  arriveThane: number;
  edmLate: number;
  missedThaneExpress: boolean;
  thaneTransferMarginMinutes: number;
  terminalTransferStep?: {
    toLabel: string;
    depMin: number;
    arrMin: number;
    costINR: number;
    reason: string;
  };
  intercitySpec: {
    mode: TransportMode;
    scheduleCategory: "fixed_schedule" | "on_demand";
    fromLabel: string;
    fromLocationId: string;
    scheduledDepMin: number | null;
    actualDepMin: number;
    arrPuneMin: number;
    costINR: number;
    status: ComputedHackathonStep["status"];
    note: string;
    changeReason?: string;
  };
  missedAlarm: boolean;
  metroDisruption: boolean;
  morningStrategy: "planned_transit" | "express_bus_auto" | "direct_morning_cab";
  reportingDeadlineMin: number;
}): {
  steps: ComputedHackathonStep[];
  homeArrivalMin: number;
  wakeUpMin: number;
  morningLeaveMin: number;
  homeSleepMinutes: number;
  coditasArrivalMin: number;
  totalCostINR: number;
  segmentChanges: { segment: string; reason: string }[];
} {
  const {
    leaveIitb,
    arriveKanjurmarg,
    boardLocal,
    arriveThane,
    edmLate,
    missedThaneExpress,
    thaneTransferMarginMinutes,
    terminalTransferStep,
    intercitySpec,
    missedAlarm,
    metroDisruption,
    morningStrategy,
    reportingDeadlineMin,
  } = params;

  const steps: ComputedHackathonStep[] = [];
  const segmentChanges: { segment: string; reason: string }[] = [];
  let seq = 1;

  // Step 1: Event Venue, Powai -> Kanjurmarg Railway Station
  steps.push({
    id: "step-iitb-kanjurmarg",
    sequence: seq++,
    from: "Event Venue, Powai",
    fromLocationId: "mumbai-iit-bombay",
    to: "Kanjurmarg Railway Station",
    toLocationId: "mumbai-kanjurmarg",
    mode: "auto_rickshaw",
    scheduleCategory: "on_demand",
    departureClockLabel: formatTimelineMinutes(leaveIitb),
    arrivalClockLabel: formatTimelineMinutes(arriveKanjurmarg),
    departureISO: toScenarioISO(leaveIitb),
    arrivalISO: toScenarioISO(arriveKanjurmarg),
    durationMinutes: arriveKanjurmarg - leaveIitb,
    costINR: 95,
    status: edmLate > 0 ? "delayed" : "on_time",
    note:
      edmLate > 0
        ? `Departed ${edmLate}m later due to evening event delay`
        : "On-demand metered auto from Event Venue, Powai",
  });

  // Step 2: Kanjurmarg Railway Station -> Thane Railway Station
  steps.push({
    id: "step-local-thane",
    sequence: seq++,
    from: "Kanjurmarg Railway Station",
    fromLocationId: "mumbai-kanjurmarg",
    to: "Thane Railway Station",
    toLocationId: "mumbai-thane-station",
    mode: "mumbai_local",
    scheduleCategory: "fixed_schedule",
    scheduledDepartureClockLabel: formatTimelineMinutes(boardLocal),
    departureClockLabel: formatTimelineMinutes(boardLocal),
    arrivalClockLabel: formatTimelineMinutes(arriveThane),
    departureISO: toScenarioISO(boardLocal),
    arrivalISO: toScenarioISO(arriveThane),
    durationMinutes: arriveThane - boardLocal,
    costINR: 15,
    status: missedThaneExpress ? "missed" : edmLate > 0 ? "delayed" : "on_time",
    note: missedThaneExpress
      ? `Reaches Thane at ${formatTimelineMinutes(arriveThane)} — misses 11:20 PM Express by ${Math.abs(
          thaneTransferMarginMinutes
        )}m`
      : `${thaneTransferMarginMinutes}m transfer margin before 11:20 PM Pune Express`,
  });

  // Optional Thane Station -> Bus Terminal transfer leg when switching to highway coach
  if (terminalTransferStep && terminalTransferStep.costINR > 0) {
    const reason = terminalTransferStep.reason;
    segmentChanges.push({
      segment: `Thane Station → ${terminalTransferStep.toLabel}`,
      reason,
    });
    steps.push({
      id: "step-thane-bus-stand-hop",
      sequence: seq++,
      from: "Thane Railway Station",
      fromLocationId: "mumbai-thane-station",
      to: terminalTransferStep.toLabel,
      toLocationId: "mumbai-thane-station",
      mode: "auto_rickshaw",
      scheduleCategory: "on_demand",
      departureClockLabel: formatTimelineMinutes(terminalTransferStep.depMin),
      arrivalClockLabel: formatTimelineMinutes(terminalTransferStep.arrMin),
      departureISO: toScenarioISO(terminalTransferStep.depMin),
      arrivalISO: toScenarioISO(terminalTransferStep.arrMin),
      durationMinutes:
        terminalTransferStep.arrMin - terminalTransferStep.depMin,
      costINR: terminalTransferStep.costINR,
      status: "recovered",
      note: "Station exit + short auto transfer to highway coach boarding point",
      changeReason: reason,
    });
  }

  // Step 3: Intercity Thane -> Pune Junction
  if (intercitySpec.changeReason) {
    segmentChanges.push({
      segment: `${intercitySpec.fromLabel} → Pune Junction`,
      reason: intercitySpec.changeReason,
    });
  }
  steps.push({
    id: "step-thane-pune-intercity",
    sequence: seq++,
    from: intercitySpec.fromLabel,
    fromLocationId: intercitySpec.fromLocationId,
    to: "Pune Junction",
    toLocationId: "pune-junction",
    mode: intercitySpec.mode,
    scheduleCategory: intercitySpec.scheduleCategory,
    scheduledDepartureClockLabel:
      intercitySpec.scheduledDepMin !== null
        ? formatTimelineMinutes(intercitySpec.scheduledDepMin)
        : undefined,
    departureClockLabel: formatTimelineMinutes(intercitySpec.actualDepMin),
    arrivalClockLabel: formatTimelineMinutes(intercitySpec.arrPuneMin),
    departureISO: toScenarioISO(intercitySpec.actualDepMin),
    arrivalISO: toScenarioISO(intercitySpec.arrPuneMin),
    durationMinutes: intercitySpec.arrPuneMin - intercitySpec.actualDepMin,
    costINR: intercitySpec.costINR,
    status: intercitySpec.status,
    note: intercitySpec.note,
    changeReason: intercitySpec.changeReason,
  });

  // Step 4: Pune Junction -> Home (Approximate Demo Location)
  const homeAutoDep = intercitySpec.arrPuneMin + 7;
  const homeAutoArr = homeAutoDep + 18;
  steps.push({
    id: "step-pune-home",
    sequence: seq++,
    from: "Pune Junction",
    fromLocationId: "pune-junction",
    to: "Home",
    toLocationId: "pune-home-approx",
    mode: "auto_rickshaw",
    scheduleCategory: "on_demand",
    departureClockLabel: formatTimelineMinutes(homeAutoDep),
    arrivalClockLabel: formatTimelineMinutes(homeAutoArr),
    departureISO: toScenarioISO(homeAutoDep),
    arrivalISO: toScenarioISO(homeAutoArr),
    durationMinutes: 18,
    costINR: 160,
    status:
      intercitySpec.status === "recovered"
        ? "recovered"
        : intercitySpec.status === "delayed" || intercitySpec.status === "missed"
          ? "delayed"
          : "on_time",
    note: "Prepaid station auto to Home (approximate Pune demo location)",
  });

  // Step 5: Rest & Personal Preparation
  // Normal morning leave = 07:10 AM (1870); Express Bus + Auto leaves 06:58 AM (1858) if not overslept
  const baseMorningLeave =
    morningStrategy === "express_bus_auto" && !missedAlarm
      ? 1440 + 6 * 60 + 58
      : 1440 + 7 * 60 + 10 + (missedAlarm ? 30 : 0);
  const actualMorningLeave = Math.max(homeAutoArr + 45, baseMorningLeave);
  const wakeUpMin = Math.max(homeAutoArr, actualMorningLeave - 25);
  const homeSleepMinutes = Math.max(0, actualMorningLeave - homeAutoArr);

  steps.push({
    id: "step-home-sleep",
    sequence: seq++,
    from: "Home",
    fromLocationId: "pune-home-approx",
    to: "Rest & Personal Preparation",
    toLocationId: "pune-home-approx",
    mode: "rest_window",
    scheduleCategory: "personal_rest",
    departureClockLabel: formatTimelineMinutes(homeAutoArr),
    arrivalClockLabel: formatTimelineMinutes(actualMorningLeave),
    departureISO: toScenarioISO(homeAutoArr),
    arrivalISO: toScenarioISO(actualMorningLeave),
    durationMinutes: homeSleepMinutes,
    costINR: 0,
    status: homeSleepMinutes < 180 ? "delayed" : "on_time",
    note: missedAlarm
      ? `Morning alarm delay of 30m (${Math.floor(homeSleepMinutes / 60)}h ${homeSleepMinutes % 60}m available rest)`
      : `Wake-up target ${formatTimelineMinutes(wakeUpMin)} (${Math.floor(homeSleepMinutes / 60)}h ${homeSleepMinutes % 60}m rest & personal preparation)`,
  });

  let coditasArrivalMin = actualMorningLeave;

  // Morning Transit Strategies
  if (morningStrategy === "direct_morning_cab") {
    const cabArr = actualMorningLeave + 36;
    coditasArrivalMin = cabArr;
    const reason = metroDisruption
      ? "Replaced disrupted Pune Metro + PMPML bus connection with on-demand direct cab to meet required arrival time"
      : "Replaced 3-leg morning bus/metro chain with direct on-demand cab to recover time lost after late arrival or alarm delay";
    segmentChanges.push({
      segment: "Home → Office, Pune",
      reason,
    });
    steps.push({
      id: "step-direct-morning-cab",
      sequence: seq++,
      from: "Home",
      fromLocationId: "pune-home-approx",
      to: "Office, Pune",
      toLocationId: "pune-coditas-wadgaon-sheri",
      mode: "taxi",
      scheduleCategory: "on_demand",
      departureClockLabel: formatTimelineMinutes(actualMorningLeave),
      arrivalClockLabel: formatTimelineMinutes(cabArr),
      departureISO: toScenarioISO(actualMorningLeave),
      arrivalISO: toScenarioISO(cabArr),
      durationMinutes: 36,
      costINR: 305,
      status: "recovered",
      note: "On-demand direct cab bypasses bus/metro transfers (₹305 metered fare)",
      changeReason: reason,
    });
  } else if (morningStrategy === "express_bus_auto") {
    // Affordable fixed-schedule PMPML Airport/Nagar Road BRT Express + short auto (₹30 + ₹95 = ₹125!)
    const brtDep = actualMorningLeave;
    const brtArr = brtDep + 50;
    const autoDep = brtArr + 6;
    const autoArr = autoDep + 12;
    coditasArrivalMin = autoArr;
    const reason =
      "Switched from disrupted Pune Metro to Nagar Road PMPML BRT Express + short auto within travel budget";
    segmentChanges.push({
      segment: "Home → Nagar Road BRT → Office, Pune",
      reason,
    });
    steps.push({
      id: "step-nagar-brt-bus",
      sequence: seq++,
      from: "Home",
      fromLocationId: "pune-home-approx",
      to: "PMPML Bus Connection (Nagar Road BRT)",
      toLocationId: "pune-kalyani-nagar-metro",
      mode: "bus_govt",
      scheduleCategory: "fixed_schedule",
      scheduledDepartureClockLabel: formatTimelineMinutes(brtDep),
      departureClockLabel: formatTimelineMinutes(brtDep),
      arrivalClockLabel: formatTimelineMinutes(brtArr),
      departureISO: toScenarioISO(brtDep),
      arrivalISO: toScenarioISO(brtArr),
      durationMinutes: 50,
      costINR: 30,
      status: "recovered",
      note: "Scheduled PMPML Nagar Road BRT corridor bus (bypasses Metro disruption affordably)",
      changeReason: reason,
    });
    steps.push({
      id: "step-coditas-short-auto",
      sequence: seq++,
      from: "Kalyani Nagar / BRT Stop",
      fromLocationId: "pune-kalyani-nagar-metro",
      to: "Office, Pune",
      toLocationId: "pune-coditas-wadgaon-sheri",
      mode: "auto_rickshaw",
      scheduleCategory: "on_demand",
      departureClockLabel: formatTimelineMinutes(autoDep),
      arrivalClockLabel: formatTimelineMinutes(autoArr),
      departureISO: toScenarioISO(autoDep),
      arrivalISO: toScenarioISO(autoArr),
      durationMinutes: 12,
      costINR: 95,
      status: autoArr > reportingDeadlineMin ? "missed" : "recovered",
      note: "Last-mile auto to Office, Pune",
    });
  } else {
    // Planned PMPML Bus Connection -> Pune Metro -> Kalyani Nagar -> Office, Pune
    const busDep = actualMorningLeave;
    const busArr = busDep + 22;
    steps.push({
      id: "step-pmpml-bus",
      sequence: seq++,
      from: "Home",
      fromLocationId: "pune-home-approx",
      to: "PMPML Bus Connection (Pune Metro)",
      toLocationId: "pune-civil-court-metro",
      mode: "bus_govt",
      scheduleCategory: "fixed_schedule",
      scheduledDepartureClockLabel: formatTimelineMinutes(busDep),
      departureClockLabel: formatTimelineMinutes(busDep),
      arrivalClockLabel: formatTimelineMinutes(busArr),
      departureISO: toScenarioISO(busDep),
      arrivalISO: toScenarioISO(busArr),
      durationMinutes: 22,
      costINR: 20,
      status: missedAlarm ? "delayed" : "on_time",
      note: "Scheduled PMPML bus connection to Pune Metro interchange",
    });

    if (metroDisruption) {
      const fallbackDep = busArr + 10;
      const fallbackArr = fallbackDep + 49;
      const lastAutoDep = fallbackArr + 4;
      const lastAutoArr = lastAutoDep + 11;
      coditasArrivalMin = lastAutoArr;

      steps.push({
        id: "step-metro-disrupted",
        sequence: seq++,
        from: "Pune Metro (Disrupted)",
        fromLocationId: "pune-civil-court-metro",
        to: "Kalyani Nagar",
        toLocationId: "pune-kalyani-nagar-metro",
        mode: "bus_govt",
        scheduleCategory: "fixed_schedule",
        scheduledDepartureClockLabel: formatTimelineMinutes(fallbackDep),
        departureClockLabel: formatTimelineMinutes(fallbackDep),
        arrivalClockLabel: formatTimelineMinutes(fallbackArr),
        departureISO: toScenarioISO(fallbackDep),
        arrivalISO: toScenarioISO(fallbackArr),
        durationMinutes: 49,
        costINR: 25,
        status: "delayed",
        note: "Pune Metro service disrupted — replacement shuttle adds +25m",
      });

      steps.push({
        id: "step-coditas-auto",
        sequence: seq++,
        from: "Kalyani Nagar",
        fromLocationId: "pune-kalyani-nagar-metro",
        to: "Office, Pune",
        toLocationId: "pune-coditas-wadgaon-sheri",
        mode: "auto_rickshaw",
        scheduleCategory: "on_demand",
        departureClockLabel: formatTimelineMinutes(lastAutoDep),
        arrivalClockLabel: formatTimelineMinutes(lastAutoArr),
        departureISO: toScenarioISO(lastAutoDep),
        arrivalISO: toScenarioISO(lastAutoArr),
        durationMinutes: 11,
        costINR: 115,
        status: lastAutoArr > reportingDeadlineMin ? "missed" : "delayed",
        note: "Last-mile auto to Office, Pune",
      });
    } else {
      const metroDep = busArr + 6;
      const metroArr = metroDep + 24;
      const autoDep = metroArr + 4;
      const autoArr = autoDep + 15;
      coditasArrivalMin = autoArr;

      steps.push({
        id: "step-pune-metro",
        sequence: seq++,
        from: "Pune Metro",
        fromLocationId: "pune-civil-court-metro",
        to: "Kalyani Nagar",
        toLocationId: "pune-kalyani-nagar-metro",
        mode: "metro",
        scheduleCategory: "fixed_schedule",
        scheduledDepartureClockLabel: formatTimelineMinutes(metroDep),
        departureClockLabel: formatTimelineMinutes(metroDep),
        arrivalClockLabel: formatTimelineMinutes(metroArr),
        departureISO: toScenarioISO(metroDep),
        arrivalISO: toScenarioISO(metroArr),
        durationMinutes: 24,
        costINR: 35,
        status: missedAlarm ? "delayed" : "on_time",
        note: "Scheduled Pune Metro Aqua Line to Kalyani Nagar",
      });

      steps.push({
        id: "step-coditas-auto",
        sequence: seq++,
        from: "Kalyani Nagar",
        fromLocationId: "pune-kalyani-nagar-metro",
        to: "Office, Pune",
        toLocationId: "pune-coditas-wadgaon-sheri",
        mode: "auto_rickshaw",
        scheduleCategory: "on_demand",
        departureClockLabel: formatTimelineMinutes(autoDep),
        arrivalClockLabel: formatTimelineMinutes(autoArr),
        departureISO: toScenarioISO(autoDep),
        arrivalISO: toScenarioISO(autoArr),
        durationMinutes: 15,
        costINR: 115,
        status: autoArr > reportingDeadlineMin ? "missed" : "on_time",
        note: "Last-mile auto to Office, Pune",
      });
    }
  }

  const totalCostINR = steps.reduce((sum, s) => sum + s.costINR, 0);
  return {
    steps,
    homeArrivalMin: homeAutoArr,
    wakeUpMin,
    morningLeaveMin: actualMorningLeave,
    homeSleepMinutes,
    coditasArrivalMin,
    totalCostINR,
    segmentChanges,
  };
}

/**
 * Pure deterministic schedule, reachability, sleep, and pre-selection budget validation engine
 * for Scenario B: Smart Journey Simulator — Mumbai to Pune Overnight Journey.
 */
export function simulateHackathonMission(
  input: HackathonSimulationInput
): HackathonSimulationResult {
  const baseEventDelay = Math.max(
    0,
    Math.min(180, Math.round(input.edmLateMinutes))
  );
  const edmLate = input.forceMissedConnection
    ? Math.max(baseEventDelay, 35)
    : baseEventDelay;
  const fogBaseDelay = Math.max(
    0,
    Math.min(180, Math.round(input.fogTrainDelayMinutes))
  );
  const weatherScenario = input.weatherScenario ?? "clear";
  const weatherExtraRailPenalty =
    weatherScenario === "dense_fog"
      ? 15
      : weatherScenario === "moderate_fog"
        ? 8
        : 0;
  const fogDelay = fogBaseDelay + (fogBaseDelay > 0 ? 0 : weatherExtraRailPenalty);

  const budgetLimit = Math.max(500, Math.round(input.budgetLimitINR));
  const requestedApply = Boolean(input.applyRecommendedRecovery);
  const approveOverBudget = Boolean(input.approveOverBudget);

  const requiredArrivalMinOfDay = Math.max(
    450,
    Math.min(660, Math.round(input.requiredArrivalMinutesFromMidnight ?? 8 * 60 + 45))
  );
  const REPORTING_DEADLINE_MIN = 1440 + requiredArrivalMinOfDay;
  const requiredArrivalLabel = formatTimelineMinutes(REPORTING_DEADLINE_MIN);
  const THANE_EXPRESS_DEP_MIN = 23 * 60 + 20; // 1400 (2026-12-18 11:20 PM IST)
  const REQUIRED_THANE_TRANSFER_MIN = 10;

  const leaveIitb = 22 * 60 + 5 + edmLate;
  const arriveKanjurmarg = leaveIitb + 17;
  const boardLocal = arriveKanjurmarg + 6;
  const arriveThane = boardLocal + 25;

  const thaneTransferMarginMinutes =
    THANE_EXPRESS_DEP_MIN - arriveThane - REQUIRED_THANE_TRANSFER_MIN;
  const missedThaneExpress =
    toScenarioEpochMs(arriveThane + REQUIRED_THANE_TRANSFER_MIN) >
    toScenarioEpochMs(THANE_EXPRESS_DEP_MIN);

  const originalBaselineSteps = buildBaselineZeroDisruptionSteps();

  // 1. Compute the unrecovered disrupted trajectory (what happens if no recovery is selected)
  const unrecoveredIntercity = missedThaneExpress
    ? {
        // Unrecovered passenger waits at Thane station for the late 02:35 AM general/sleeper train
        mode: "indian_railways" as const,
        scheduleCategory: "fixed_schedule" as const,
        fromLabel: "Thane Railway Station",
        fromLocationId: "mumbai-thane-station",
        scheduledDepMin: 1440 + 155, // 02:35 AM immutable fallback
        actualDepMin: 1440 + 155,
        arrPuneMin: 1440 + 385 + fogDelay, // 06:25 AM + fogDelay
        costINR: 685,
        status: "missed" as const,
        note: "Missed 11:20 PM Express — unrecovered wait until 02:35 AM train severely cuts sleep & risks 08:45 AM deadline",
      }
    : {
        mode: "indian_railways" as const,
        scheduleCategory: "fixed_schedule" as const,
        fromLabel: "Thane Railway Station",
        fromLocationId: "mumbai-thane-station",
        scheduledDepMin: THANE_EXPRESS_DEP_MIN,
        actualDepMin: THANE_EXPRESS_DEP_MIN,
        arrPuneMin: 1440 + 175 + fogDelay, // 02:55 AM + fogDelay
        costINR: 685,
        status: (fogDelay > 0 ? "delayed" : "on_time") as
          | "delayed"
          | "on_time",
        note:
          fogDelay > 0
            ? `Scheduled 11:20 PM Express slowed ${fogDelay}m by winter ghat fog`
            : "Scheduled 11:20 PM Overnight Express sleeper berth",
      };

  const unrecoveredTrajectory = computeTrajectorySteps({
    leaveIitb,
    arriveKanjurmarg,
    boardLocal,
    arriveThane,
    edmLate,
    missedThaneExpress,
    thaneTransferMarginMinutes,
    intercitySpec: unrecoveredIntercity,
    missedAlarm: input.missedAlarm,
    metroDisruption: input.metroDisruption,
    morningStrategy: "planned_transit",
    reportingDeadlineMin: REPORTING_DEADLINE_MIN,
  });

  // 2. Build and evaluate all candidate recovery options with IMMUTABLE scheduled departures
  //    and explicit separation of fixed_schedule vs on_demand vehicles!
  const evaluatedOptions: HackathonRecoveryOptionEvaluation[] = [];

  const evaluateCandidate = (spec: {
    id: string;
    title: string;
    summary: string;
    category: RecoveryVehicleCategory;
    modes: TransportMode[];
    boarding: BoardingFeasibilityBreakdown;
    isReachable: boolean;
    rejectionCode: HackathonRecoveryOptionEvaluation["rejectionCode"];
    rejectionReason: string | null;
    decisionDeadlineMin: number;
    terminalTransferStep?: {
      toLabel: string;
      depMin: number;
      arrMin: number;
      costINR: number;
      reason: string;
    };
    intercitySpec: Parameters<typeof computeTrajectorySteps>[0]["intercitySpec"];
    morningStrategy: "planned_transit" | "express_bus_auto" | "direct_morning_cab";
  }) => {
    const traj = computeTrajectorySteps({
      leaveIitb,
      arriveKanjurmarg,
      boardLocal,
      arriveThane,
      edmLate,
      missedThaneExpress,
      thaneTransferMarginMinutes,
      terminalTransferStep: spec.terminalTransferStep,
      intercitySpec: spec.intercitySpec,
      missedAlarm: input.missedAlarm,
      metroDisruption: input.metroDisruption,
      morningStrategy: spec.morningStrategy,
      reportingDeadlineMin: REPORTING_DEADLINE_MIN,
    });

    const currentCost = unrecoveredTrajectory.totalCostINR;
    const altCost = traj.totalCostINR;
    const additionalExpenseINR = altCost - currentCost;
    const remainingBudgetINR = Math.max(0, budgetLimit - altCost);
    const budgetShortfallINR = Math.max(0, altCost - budgetLimit);
    const exceedsBudget = altCost > budgetLimit;

    const reportingMarginMinutes = REPORTING_DEADLINE_MIN - traj.coditasArrivalMin;
    const meetsReportingDeadline = reportingMarginMinutes >= 0;

    let rejectionCode = spec.rejectionCode;
    let rejectionReason = spec.rejectionReason;
    if (spec.isReachable && !meetsReportingDeadline) {
      rejectionCode = "misses_reporting_deadline";
      rejectionReason = `Arrives at Office, Pune at ${formatTimelineMinutes(
        traj.coditasArrivalMin
      )}, missing the ${requiredArrivalLabel} required arrival time by ${Math.abs(
        reportingMarginMinutes
      )}m.`;
    }

    const arrivalImprovementMinutes =
      unrecoveredTrajectory.coditasArrivalMin - traj.coditasArrivalMin;
    const timeSavedMinutes = Math.max(0, arrivalImprovementMinutes);
    const additionalSleepMinutes =
      traj.homeSleepMinutes - unrecoveredTrajectory.homeSleepMinutes;

    const isStrictlyFeasible =
      spec.isReachable && meetsReportingDeadline && !exceedsBudget;
    const requiresBudgetApproval =
      spec.isReachable && meetsReportingDeadline && exceedsBudget;

    evaluatedOptions.push({
      id: spec.id,
      title: spec.title,
      summary: spec.summary,
      category: spec.category,
      modes: spec.modes,
      boardingBreakdown: spec.boarding,
      isReachable: spec.isReachable,
      rejectionCode,
      rejectionReason,
      currentJourneyCostINR: currentCost,
      alternativeJourneyCostINR: altCost,
      additionalExpenseINR,
      remainingBudgetINR,
      budgetShortfallINR,
      exceedsBudget,
      coditasArrivalMinutes: traj.coditasArrivalMin,
      coditasArrivalLabel: formatTimelineMinutes(traj.coditasArrivalMin),
      meetsReportingDeadline,
      reportingMarginMinutes,
      arrivalImprovementMinutes,
      timeSavedMinutes,
      projectedSleepMinutes: traj.homeSleepMinutes,
      additionalSleepMinutes,
      wakeUpRecommendationLabel: formatTimelineMinutes(traj.wakeUpMin),
      decisionDeadlineLabel: formatTimelineMinutes(spec.decisionDeadlineMin),
      isStrictlyFeasible,
      requiresBudgetApproval,
      segmentChanges: traj.segmentChanges,
      reconstructedSteps: traj.steps,
    });
  };

  // A) Evaluate Fixed-Schedule Overnight Thane -> Pune Alternatives when 11:20 PM Express is missed
  if (missedThaneExpress) {
    for (const svc of FIXED_THANE_TO_PUNE_TIMETABLE) {
      const immutableDep = svc.immutableScheduledDepartureMinutes;
      const earliestReachable =
        arriveThane +
        svc.stationExitMinutes +
        svc.terminalTransferMinutes +
        svc.walkingMinutes +
        svc.requiredBoardingBufferMinutes;
      const bookingCutoffMin = immutableDep - svc.bookingCutoffMinutes;

      // Absolute epoch comparison: never mutate immutableDep!
      const alreadyDeparted =
        toScenarioEpochMs(immutableDep) <= toScenarioEpochMs(arriveThane);
      const insufficientBuffer =
        !alreadyDeparted &&
        toScenarioEpochMs(earliestReachable) > toScenarioEpochMs(immutableDep);
      // Booking can be placed while riding suburban local (arriveKanjurmarg) before Thane arrival
      const bookingExpired =
        !alreadyDeparted &&
        !insufficientBuffer &&
        toScenarioEpochMs(boardLocal) > toScenarioEpochMs(bookingCutoffMin);

      const isReachable =
        !alreadyDeparted && !insufficientBuffer && !bookingExpired;

      let rejectionCode: HackathonRecoveryOptionEvaluation["rejectionCode"] =
        null;
      let rejectionReason: string | null = null;

      if (alreadyDeparted) {
        rejectionCode = "already_departed";
        rejectionReason = `Scheduled departure (${formatTimelineMinutes(
          immutableDep
        )}) already left before you reach Thane (${formatTimelineMinutes(
          arriveThane
        )}). Fixed-schedule services never wait or shift departure.`;
      } else if (insufficientBuffer) {
        rejectionCode = "insufficient_transfer_buffer";
        rejectionReason = `Reaches Thane at ${formatTimelineMinutes(
          arriveThane
        )}, and station exit (${svc.stationExitMinutes}m) + transfer (${
          svc.terminalTransferMinutes
        }m) + walk (${svc.walkingMinutes}m) + boarding buffer (${
          svc.requiredBoardingBufferMinutes
        }m) needs until ${formatTimelineMinutes(
          earliestReachable
        )}—missing the immutable ${formatTimelineMinutes(
          immutableDep
        )} departure.`;
      } else if (bookingExpired) {
        rejectionCode = "booking_cutoff_expired";
        rejectionReason = `Ticket booking cutoff (${formatTimelineMinutes(
          bookingCutoffMin
        )}) passed before boarding suburban train.`;
      }

      const effectiveDuration =
        svc.baseTravelDurationMinutes +
        Math.round(fogDelay * svc.fogSensitivityFactor);
      const arrPuneMin = immutableDep + effectiveDuration;

      // Pair with planned morning transit, OR if morning also has alarm/metro disruption, pair with morning cab too
      const morningModesToGenerate: (
        | "planned_transit"
        | "express_bus_auto"
        | "direct_morning_cab"
      )[] =
        input.missedAlarm || input.metroDisruption
          ? ["express_bus_auto", "direct_morning_cab"]
          : ["planned_transit"];

      for (const mStrat of morningModesToGenerate) {
        const suffix =
          mStrat === "direct_morning_cab"
            ? " + Morning Direct Cab"
            : mStrat === "express_bus_auto"
              ? " + Nagar Rd BRT Express"
              : "";
        const idSuffix =
          mStrat === "planned_transit" ? "" : `-${mStrat}`;

        evaluateCandidate({
          id: `${svc.id}${idSuffix}`,
          title: `${svc.title}${suffix}`,
          summary:
            mStrat === "direct_morning_cab"
              ? `Fixed-schedule ${formatTimelineMinutes(immutableDep)} departure to Pune + on-demand morning cab to beat 08:45 AM.`
              : `Fixed-schedule ${formatTimelineMinutes(immutableDep)} departure from ${svc.fromLabel} (Simulated schedule).`,
          category:
            mStrat === "direct_morning_cab" ? "on_demand" : "fixed_schedule",
          modes:
            mStrat === "direct_morning_cab"
              ? [svc.mode, "taxi"]
              : [svc.mode, "bus_govt", "auto_rickshaw"],
          boarding: {
            passengerArrivalAtHubMinutes: arriveThane,
            passengerArrivalAtHubLabel: formatTimelineMinutes(arriveThane),
            stationExitMinutes: svc.stationExitMinutes,
            terminalTransferMinutes: svc.terminalTransferMinutes,
            terminalTransferCostINR: svc.terminalTransferCostINR,
            walkingMinutes: svc.walkingMinutes,
            requiredBoardingBufferMinutes: svc.requiredBoardingBufferMinutes,
            bookingCutoffMinutes: svc.bookingCutoffMinutes,
            earliestReachableBoardingMinutes: earliestReachable,
            earliestReachableBoardingLabel:
              formatTimelineMinutes(earliestReachable),
            immutableScheduledDepartureMinutes: immutableDep,
            immutableScheduledDepartureLabel:
              formatTimelineMinutes(immutableDep),
            immutableScheduledDepartureISO: toScenarioISO(immutableDep),
          },
          isReachable,
          rejectionCode,
          rejectionReason,
          decisionDeadlineMin: Math.min(
            bookingCutoffMin,
            immutableDep -
              svc.stationExitMinutes -
              svc.terminalTransferMinutes -
              svc.walkingMinutes -
              svc.requiredBoardingBufferMinutes
          ),
          terminalTransferStep:
            svc.terminalTransferMinutes > 0
              ? {
                  toLabel: svc.fromLabel,
                  depMin: arriveThane + svc.stationExitMinutes,
                  arrMin:
                    arriveThane +
                    svc.stationExitMinutes +
                    svc.terminalTransferMinutes,
                  costINR: svc.terminalTransferCostINR,
                  reason: `Missed 11:20 PM Thane Express; transferring ${svc.terminalTransferMinutes}m to ${svc.fromLabel} for ${formatTimelineMinutes(
                    immutableDep
                  )} scheduled departure`,
                }
              : undefined,
          intercitySpec: {
            mode: svc.mode,
            scheduleCategory: "fixed_schedule",
            fromLabel: svc.fromLabel,
            fromLocationId: svc.fromLocationId,
            scheduledDepMin: immutableDep,
            actualDepMin: immutableDep, // STRICTLY IMMUTABLE!
            arrPuneMin,
            costINR: svc.fareINR,
            status: isReachable ? "recovered" : "missed",
            note: `${svc.title} (Immutable ${formatTimelineMinutes(
              immutableDep
            )} departure, Simulated)`,
            changeReason: `Replaced missed 11:20 PM Express with reachable ${formatTimelineMinutes(
              immutableDep
            )} ${svc.title}`,
          },
          morningStrategy: mStrat,
        });
      }
    }

    // Separate On-Demand Intercity Cab option (explicitly categorized as `on_demand`)
    const cabPickupDep = arriveThane + 10;
    const cabArrPune = cabPickupDep + 155 + Math.round(fogDelay * 0.4);
    evaluateCandidate({
      id: "ondemand-thane-pune-cab",
      title: "On-Demand Intercity Cab: Thane → Pune Direct",
      summary:
        "Point-to-point highway taxi (separated from fixed-schedule public transport; departs 10m after Thane arrival).",
      category: "on_demand",
      modes: ["taxi"],
      boarding: {
        passengerArrivalAtHubMinutes: arriveThane,
        passengerArrivalAtHubLabel: formatTimelineMinutes(arriveThane),
        stationExitMinutes: 5,
        terminalTransferMinutes: 0,
        terminalTransferCostINR: 0,
        walkingMinutes: 2,
        requiredBoardingBufferMinutes: 3,
        bookingCutoffMinutes: 0,
        earliestReachableBoardingMinutes: cabPickupDep,
        earliestReachableBoardingLabel: formatTimelineMinutes(cabPickupDep),
        immutableScheduledDepartureMinutes: null,
        immutableScheduledDepartureLabel: null,
        immutableScheduledDepartureISO: null,
      },
      isReachable: true,
      rejectionCode: null,
      rejectionReason: null,
      decisionDeadlineMin: arriveThane,
      intercitySpec: {
        mode: "taxi",
        scheduleCategory: "on_demand",
        fromLabel: "Thane Station East Pickup",
        fromLocationId: "mumbai-thane-station",
        scheduledDepMin: null,
        actualDepMin: cabPickupDep,
        arrPuneMin: cabArrPune,
        costINR: 2250,
        status: "recovered",
        note: "On-demand expressway cab directly from Thane pickup zone",
        changeReason:
          "On-demand private cab selected after missing fixed-schedule rail connection",
      },
      morningStrategy: input.metroDisruption
        ? "direct_morning_cab"
        : "planned_transit",
    });
  }

  // B) Evaluate Morning-Only Recovery Options when 11:20 PM Thane Express was caught,
  //    or when morning disruption / late fog arrival threatens 08:45 AM reporting!
  if (
    !missedThaneExpress &&
    (input.missedAlarm ||
      input.metroDisruption ||
      unrecoveredTrajectory.coditasArrivalMin > REPORTING_DEADLINE_MIN)
  ) {
    // 1) Fixed-schedule affordable Nagar Road BRT Express + short auto
    const brtLeaveMin =
      !input.missedAlarm
        ? Math.max(unrecoveredTrajectory.homeArrivalMin + 45, 1440 + 6 * 60 + 58)
        : unrecoveredTrajectory.morningLeaveMin;

    evaluateCandidate({
      id: "morning-fixed-nagar-brt",
      title: "Scheduled PMPML Nagar Road BRT Express + Auto",
      summary:
        "Fixed-schedule BRT feeder bypassing Pune Metro disruption within travel budget (₹1,100 total).",
      category: "fixed_schedule",
      modes: ["bus_govt", "auto_rickshaw"],
      boarding: {
        passengerArrivalAtHubMinutes: unrecoveredTrajectory.homeArrivalMin,
        passengerArrivalAtHubLabel: formatTimelineMinutes(
          unrecoveredTrajectory.homeArrivalMin
        ),
        stationExitMinutes: 0,
        terminalTransferMinutes: 0,
        terminalTransferCostINR: 0,
        walkingMinutes: 5,
        requiredBoardingBufferMinutes: 5,
        bookingCutoffMinutes: 0,
        earliestReachableBoardingMinutes:
          unrecoveredTrajectory.homeArrivalMin + 45,
        earliestReachableBoardingLabel: formatTimelineMinutes(
          unrecoveredTrajectory.homeArrivalMin + 45
        ),
        immutableScheduledDepartureMinutes: brtLeaveMin,
        immutableScheduledDepartureLabel: formatTimelineMinutes(brtLeaveMin),
        immutableScheduledDepartureISO: toScenarioISO(brtLeaveMin),
      },
      isReachable: brtLeaveMin >= unrecoveredTrajectory.homeArrivalMin + 45,
      rejectionCode:
        brtLeaveMin >= unrecoveredTrajectory.homeArrivalMin + 45
          ? null
          : "insufficient_transfer_buffer",
      rejectionReason:
        brtLeaveMin >= unrecoveredTrajectory.homeArrivalMin + 45
          ? null
          : "Arrives home too late for the scheduled morning BRT departure.",
      decisionDeadlineMin: brtLeaveMin - 10,
      intercitySpec: {
        ...unrecoveredIntercity,
      },
      morningStrategy: "express_bus_auto",
    });

    // 2) On-Demand Direct Morning Cab (Home -> Office, Pune, ₹305 -> total ₹1,260!)
    evaluateCandidate({
      id: "morning-ondemand-direct-cab",
      title: "On-Demand Morning Cab: Home → Office, Pune Direct",
      summary: `Point-to-point morning cab (36 mins, ₹305) bypassing bus & metro transfers to reach Office, Pune before ${requiredArrivalLabel}.`,
      category: "on_demand",
      modes: ["taxi"],
      boarding: {
        passengerArrivalAtHubMinutes: unrecoveredTrajectory.homeArrivalMin,
        passengerArrivalAtHubLabel: formatTimelineMinutes(
          unrecoveredTrajectory.homeArrivalMin
        ),
        stationExitMinutes: 0,
        terminalTransferMinutes: 0,
        terminalTransferCostINR: 0,
        walkingMinutes: 2,
        requiredBoardingBufferMinutes: 5,
        bookingCutoffMinutes: 5,
        earliestReachableBoardingMinutes:
          unrecoveredTrajectory.morningLeaveMin,
        earliestReachableBoardingLabel: formatTimelineMinutes(
          unrecoveredTrajectory.morningLeaveMin
        ),
        immutableScheduledDepartureMinutes: null,
        immutableScheduledDepartureLabel: null,
        immutableScheduledDepartureISO: null,
      },
      isReachable: true,
      rejectionCode: null,
      rejectionReason: null,
      decisionDeadlineMin: unrecoveredTrajectory.morningLeaveMin - 10,
      intercitySpec: {
        ...unrecoveredIntercity,
      },
      morningStrategy: "direct_morning_cab",
    });
  }

  // Sort strictly feasible options: prefer fixed_schedule first when feasible & within budget,
  // then lowest total cost, then more sleep!
  const strictlyFeasible = evaluatedOptions
    .filter((o) => o.isStrictlyFeasible)
    .sort(
      (a, b) =>
        Number(a.category === "on_demand") -
          Number(b.category === "on_demand") ||
        a.alternativeJourneyCostINR - b.alternativeJourneyCostINR ||
        b.projectedSleepMinutes - a.projectedSleepMinutes
    );

  const overBudgetFeasible = evaluatedOptions
    .filter((o) => o.requiresBudgetApproval)
    .sort(
      (a, b) =>
        a.budgetShortfallINR - b.budgetShortfallINR ||
        a.coditasArrivalMinutes - b.coditasArrivalMinutes
    );

  const recommendedOption = strictlyFeasible[0] ?? null;
  const overBudgetApprovalOption =
    recommendedOption === null ? (overBudgetFeasible[0] ?? null) : null;

  // Determine whether a recovery option should actually be applied:
  // NEVER apply an unreachable option, and NEVER apply an over-budget option unless `approveOverBudget === true`!
  let appliedOption: HackathonRecoveryOptionEvaluation | null = null;
  let recoveryBlockedByBudget = false;

  if (requestedApply) {
    const explicitTarget = input.selectedRecoveryOptionId
      ? evaluatedOptions.find((o) => o.id === input.selectedRecoveryOptionId) ??
        null
      : null;

    if (explicitTarget) {
      if (explicitTarget.isReachable && explicitTarget.meetsReportingDeadline) {
        if (!explicitTarget.exceedsBudget || approveOverBudget) {
          appliedOption = explicitTarget;
        } else {
          recoveryBlockedByBudget = true;
        }
      }
    } else if (recommendedOption) {
      appliedOption = recommendedOption;
    } else if (overBudgetApprovalOption) {
      if (approveOverBudget) {
        appliedOption = overBudgetApprovalOption;
      } else {
        recoveryBlockedByBudget = true;
      }
    }
  }

  const activeSteps = appliedOption
    ? appliedOption.reconstructedSteps
    : unrecoveredTrajectory.steps;
  const activeCoditasArrivalMin = appliedOption
    ? appliedOption.coditasArrivalMinutes
    : unrecoveredTrajectory.coditasArrivalMin;
  const activeSleepMinutes = appliedOption
    ? appliedOption.projectedSleepMinutes
    : unrecoveredTrajectory.homeSleepMinutes;
  const activeTotalCost = appliedOption
    ? appliedOption.alternativeJourneyCostINR
    : unrecoveredTrajectory.totalCostINR;
  const activeWakeUpLabel = appliedOption
    ? appliedOption.wakeUpRecommendationLabel
    : formatTimelineMinutes(unrecoveredTrajectory.wakeUpMin);
  const activeHomeArrivalLabel =
    activeSteps.find((s) => s.id === "step-pune-home")?.arrivalClockLabel ??
    formatTimelineMinutes(unrecoveredTrajectory.homeArrivalMin);

  const reportingMarginMinutes = REPORTING_DEADLINE_MIN - activeCoditasArrivalMin;
  const meetsReportingDeadline = reportingMarginMinutes >= 0;
  const budgetDeltaINR = budgetLimit - activeTotalCost;
  const withinBudget = budgetDeltaINR >= 0;
  const budgetShortfallINR = Math.max(0, activeTotalCost - budgetLimit);
  const reducedSleepWarning = activeSleepMinutes < 180;

  let overallRisk: ConnectionRiskStatus = "safe";
  if (!meetsReportingDeadline || (missedThaneExpress && !appliedOption)) {
    overallRisk = "missed";
  } else if (
    reportingMarginMinutes < 15 ||
    reducedSleepWarning ||
    !withinBudget
  ) {
    overallRisk = "high_risk";
  } else if (
    reportingMarginMinutes < 25 ||
    edmLate > 0 ||
    fogDelay > 0 ||
    input.missedAlarm ||
    input.metroDisruption
  ) {
    overallRisk = "tight";
  }

  const needsIntervention =
    missedThaneExpress ||
    !unrecoveredTrajectory.steps.every((s) => s.status === "on_time") &&
      (unrecoveredTrajectory.coditasArrivalMin > REPORTING_DEADLINE_MIN ||
        input.metroDisruption);

  const canRecover =
    !appliedOption && needsIntervention && recommendedOption !== null;
  const canRecoverWithBudgetApproval =
    !appliedOption &&
    needsIntervention &&
    recommendedOption === null &&
    overBudgetApprovalOption !== null;

  const recoveryLabel = recommendedOption
    ? `Apply: ${recommendedOption.title} (${
        recommendedOption.additionalExpenseINR >= 0
          ? `+₹${recommendedOption.additionalExpenseINR}`
          : `-₹${Math.abs(recommendedOption.additionalExpenseINR)}`
      })`
    : overBudgetApprovalOption
      ? `Approve +₹${overBudgetApprovalOption.budgetShortfallINR} Over-Budget: ${overBudgetApprovalOption.title}`
      : "No Reachable On-Time Alternative Available";

  let headline = `Reaches Office, Pune at ${formatTimelineMinutes(
    activeCoditasArrivalMin
  )} (${reportingMarginMinutes}m before ${requiredArrivalLabel} required arrival time)`;
  if (!meetsReportingDeadline) {
    headline = `Arrives ${Math.abs(
      reportingMarginMinutes
    )}m after the ${requiredArrivalLabel} required arrival time`;
  }

  let recommendation =
    "Schedule is balanced: you catch the 11:20 PM Thane Express, get 3h 57m of home rest, and reach Office, Pune comfortably within budget.";

  if (recoveryBlockedByBudget && overBudgetApprovalOption) {
    recommendation = `Budget protection active: "${overBudgetApprovalOption.title}" costs ₹${overBudgetApprovalOption.alternativeJourneyCostINR.toLocaleString(
      "en-IN"
    )}, exceeding your ₹${budgetLimit.toLocaleString(
      "en-IN"
    )} budget by ₹${overBudgetApprovalOption.budgetShortfallINR.toLocaleString(
      "en-IN"
    )}. Review the cost breakdown and explicitly approve extra spending if you want to apply it.`;
  } else if (appliedOption) {
    recommendation = withinBudget
      ? `Recovery active (${appliedOption.title}): arrives at ${appliedOption.coditasArrivalLabel} within your ₹${budgetLimit.toLocaleString(
          "en-IN"
        )} budget (₹${budgetDeltaINR.toLocaleString("en-IN")} remaining).`
      : `User-approved over-budget recovery active (${appliedOption.title}): meets your ${requiredArrivalLabel} required arrival time with ₹${budgetShortfallINR.toLocaleString(
          "en-IN"
        )} approved extra spend.`;
  } else if (canRecover && recommendedOption) {
    recommendation = `Recommended within-budget recovery: "${recommendedOption.title}" reaches Office, Pune at ${recommendedOption.coditasArrivalLabel} for ₹${recommendedOption.alternativeJourneyCostINR.toLocaleString(
      "en-IN"
    )} (₹${recommendedOption.remainingBudgetINR.toLocaleString(
      "en-IN"
    )} under your budget).`;
  } else if (canRecoverWithBudgetApproval && overBudgetApprovalOption) {
    recommendation = `No within-budget option satisfies all constraints. "${overBudgetApprovalOption.title}" reaches Office, Pune at ${overBudgetApprovalOption.coditasArrivalLabel} (saving ${overBudgetApprovalOption.timeSavedMinutes}m), but requires ₹${overBudgetApprovalOption.budgetShortfallINR.toLocaleString(
      "en-IN"
    )} above your ₹${budgetLimit.toLocaleString("en-IN")} budget.`;
  } else if (!meetsReportingDeadline && evaluatedOptions.length > 0) {
    recommendation = `All fixed-schedule departures that could meet the ${requiredArrivalLabel} required arrival time have already departed before you reach Thane.`;
  } else if (!withinBudget) {
    recommendation = `Planned itinerary arrives on time, but exceeds your ₹${budgetLimit.toLocaleString(
      "en-IN"
    )} budget by ₹${budgetShortfallINR.toLocaleString("en-IN")}.`;
  } else if (reducedSleepWarning) {
    recommendation = `You still meet the ${requiredArrivalLabel} required arrival time, though night delays trim home rest to ${Math.floor(
      activeSleepMinutes / 60
    )}h ${activeSleepMinutes % 60}m.`;
  }

  const fixedScheduleAlternatives = evaluatedOptions.filter(
    (o) => o.category === "fixed_schedule"
  );
  const onDemandAlternatives = evaluatedOptions.filter(
    (o) => o.category === "on_demand"
  );

  const decisionDeadlineLabel =
    recommendedOption?.decisionDeadlineLabel ??
    overBudgetApprovalOption?.decisionDeadlineLabel ??
    formatTimelineMinutes(THANE_EXPRESS_DEP_MIN - REQUIRED_THANE_TRANSFER_MIN);

  return {
    scenarioOriginDateISO: HACKATHON_SCENARIO_ORIGIN_DATE_ISO,
    weatherScenario,
    thaneArrivalClockLabel: formatTimelineMinutes(arriveThane),
    thaneArrivalISO: toScenarioISO(arriveThane),
    missedThaneExpress,
    thaneTransferMarginMinutes,
    homeArrivalClockLabel: activeHomeArrivalLabel,
    wakeUpRecommendationLabel: activeWakeUpLabel,
    homeSleepMinutes: activeSleepMinutes,
    reducedSleepWarning,
    coditasArrivalClockLabel: formatTimelineMinutes(activeCoditasArrivalMin),
    reportingMarginMinutes,
    meetsReportingDeadline,
    unrecoveredJourneyCostINR: unrecoveredTrajectory.totalCostINR,
    totalCostINR: activeTotalCost,
    withinBudget,
    budgetDeltaINR,
    budgetShortfallINR,
    overallRisk,
    headline,
    recommendation,
    canRecover,
    canRecoverWithBudgetApproval,
    recoveryBlockedByBudget,
    appliedRecoveryOptionId: appliedOption?.id ?? null,
    recommendedOption,
    overBudgetApprovalOption,
    fixedScheduleAlternatives,
    onDemandAlternatives,
    allEvaluatedAlternatives: evaluatedOptions,
    decisionDeadlineLabel,
    recoveryLabel,
    originalBaselineSteps,
    steps: activeSteps,
    segmentChangeReasons: appliedOption?.segmentChanges ?? [],
  };
}
