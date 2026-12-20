import type { ConnectionRiskStatus, TransportMode } from "@/types/journey";

export interface HackathonSimulationInput {
  /** Minutes EDM night runs past 22:00 (0..90) */
  edmLateMinutes: number;
  /** Overnight express train fog delay into Pune (0..90) */
  fogTrainDelayMinutes: number;
  /** Simulates oversleeping morning alarm by 30 minutes */
  missedAlarm: boolean;
  /** Simulates Pune Metro Aqua Line morning service suspension */
  metroDisruption: boolean;
  /** Traveller's total door-to-door INR budget ceiling */
  budgetLimitINR: number;
  /** Whether the traveller has applied TripReflow's recommended recovery */
  applyRecommendedRecovery?: boolean;
}

export interface ComputedHackathonStep {
  id: string;
  sequence: number;
  from: string;
  to: string;
  mode: TransportMode | "rest_window";
  departureClockLabel: string;
  arrivalClockLabel: string;
  durationMinutes: number;
  costINR: number;
  status: "on_time" | "delayed" | "missed" | "recovered";
  note: string;
}

export interface HackathonSimulationResult {
  missedThaneExpress: boolean;
  thaneTransferMarginMinutes: number;
  homeSleepMinutes: number;
  reducedSleepWarning: boolean;
  coditasArrivalClockLabel: string;
  /** Positive = minutes early before 08:45 AM reporting; negative = minutes late */
  reportingMarginMinutes: number;
  meetsReportingDeadline: boolean;
  totalCostINR: number;
  withinBudget: boolean;
  budgetDeltaINR: number;
  overallRisk: ConnectionRiskStatus;
  headline: string;
  recommendation: string;
  canRecover: boolean;
  recoveryLabel: string;
  steps: ComputedHackathonStep[];
}

export const DEFAULT_HACKATHON_SIM_INPUT: HackathonSimulationInput = {
  edmLateMinutes: 0,
  fogTrainDelayMinutes: 0,
  missedAlarm: false,
  metroDisruption: false,
  budgetLimitINR: 1500,
  applyRecommendedRecovery: false,
};

/**
 * Formats minutes since Day-1 00:00 (where Day-1 22:00 = 1320 and Day-2 08:45 = 1965)
 * into a crisp 12-hour Indian clock label (`10:05 PM`, `08:31 AM`).
 */
function formatTimelineMinutes(totalMinutes: number): string {
  const wrapped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h24 = Math.floor(wrapped / 60);
  const mins = wrapped % 60;
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, "0")}:${String(mins).padStart(2, "0")} ${suffix}`;
}

/**
 * Pure deterministic schedule, sleep, connection, alarm, metro, and budget simulator
 * for Scenario B: IIT Bombay (10 PM) -> Home -> Google Hackathon at Coditas, Pune (08:45 AM reporting).
 */
export function simulateHackathonMission(
  input: HackathonSimulationInput
): HackathonSimulationResult {
  const edmLate = Math.max(0, Math.min(120, Math.round(input.edmLateMinutes)));
  const fogDelay = Math.max(
    0,
    Math.min(120, Math.round(input.fogTrainDelayMinutes))
  );
  const budgetLimit = Math.max(500, Math.round(input.budgetLimitINR));
  const recovered = Boolean(input.applyRecommendedRecovery);

  // Baseline anchors (minutes from Day 1 00:00):
  // Day 1 22:00 = 1320
  // Thane Express scheduled departure = Day 1 23:20 = 1400 (requires 10m platform transfer)
  // Reporting deadline at Coditas = Day 2 08:45 AM = 1440 + 525 = 1965
  const REPORTING_DEADLINE_MIN = 1440 + 8 * 60 + 45; // 1965 (08:45 AM)
  const THANE_EXPRESS_DEP_MIN = 23 * 60 + 20; // 1400 (11:20 PM)
  const REQUIRED_THANE_TRANSFER_MIN = 10;

  // Step 1: Leave IIT Bombay Campus (scheduled 22:05 = 1325)
  const leaveIitb = 22 * 60 + 5 + edmLate;
  const arriveKanjurmarg = leaveIitb + 17; // 17m auto ride (₹95)

  // Step 2: Suburban Local Kanjurmarg -> Thane
  // Trains run every 12 minutes; board after 6m footbridge walk
  const boardLocal = arriveKanjurmarg + 6;
  const arriveThane = boardLocal + 25;

  const thaneTransferMarginMinutes =
    THANE_EXPRESS_DEP_MIN - arriveThane - REQUIRED_THANE_TRANSFER_MIN;
  const missedThaneExpress = thaneTransferMarginMinutes < 0;

  const steps: ComputedHackathonStep[] = [
    {
      id: "step-1-iitb-kanjurmarg",
      sequence: 1,
      from: "IIT Bombay Campus",
      to: "Kanjurmarg Station",
      mode: "auto_rickshaw",
      departureClockLabel: formatTimelineMinutes(leaveIitb),
      arrivalClockLabel: formatTimelineMinutes(arriveKanjurmarg),
      durationMinutes: 17,
      costINR: 95,
      status: edmLate > 0 ? "delayed" : "on_time",
      note:
        edmLate > 0
          ? `Left campus ${edmLate}m later after EDM encore`
          : "Metered auto from IITB Main Gate",
    },
    {
      id: "step-2-local-thane",
      sequence: 2,
      from: "Kanjurmarg",
      to: "Thane",
      mode: "mumbai_local",
      departureClockLabel: formatTimelineMinutes(boardLocal),
      arrivalClockLabel: formatTimelineMinutes(arriveThane),
      durationMinutes: 25,
      costINR: 15,
      status: missedThaneExpress ? "missed" : edmLate > 0 ? "delayed" : "on_time",
      note: missedThaneExpress
        ? `Reaches Thane ${Math.abs(thaneTransferMarginMinutes)}m too late for the 11:20 PM Pune Express`
        : `${thaneTransferMarginMinutes}m safe buffer before 11:20 PM Pune Express`,
    },
  ];

  // Step 3: Intercity Thane -> Pune Junction
  let intercityDep = THANE_EXPRESS_DEP_MIN;
  let intercityArr = 1440 + 2 * 60 + 55 + fogDelay; // 02:55 AM + fogDelay
  let intercityMode: TransportMode = "indian_railways";
  let intercityCost = 685;
  let intercityStatus: ComputedHackathonStep["status"] =
    fogDelay > 0 ? "delayed" : "on_time";
  let intercityNote =
    fogDelay > 0
      ? `Overnight Express slowed ${fogDelay}m by Lonavala winter fog`
      : "Overnight Express sleeper berth";

  if (missedThaneExpress) {
    if (recovered) {
      // Recovery: 12:10 AM Intercity AC Sleeper Coach from Thane Teen Hath Naka (₹820)
      intercityDep = Math.max(arriveThane + 18, 1440 + 10); // 12:10 AM or +18m auto hop
      intercityArr = intercityDep + 205 + Math.round(fogDelay * 0.6);
      intercityMode = "bus_private";
      intercityCost = 820;
      intercityStatus = "recovered";
      intercityNote =
        "Recovered via Thane Highway AC Sleeper Coach after missed 11:20 PM train";
    } else {
      // Unrecovered: waits for 01:35 AM late express -> arrives 05:25 AM + fogDelay
      intercityDep = 1440 + 95; // 01:35 AM
      intercityArr = 1440 + 325 + fogDelay; // 05:25 AM + fogDelay
      intercityCost = 740;
      intercityStatus = "missed";
      intercityNote =
        "Missed 11:20 PM Express — waiting 2h+ at Thane for next train cuts into home sleep";
    }
  }

  steps.push({
    id: "step-3-thane-pune",
    sequence: 3,
    from: "Thane",
    to: "Pune Junction",
    mode: intercityMode,
    departureClockLabel: formatTimelineMinutes(intercityDep),
    arrivalClockLabel: formatTimelineMinutes(intercityArr),
    durationMinutes: intercityArr - intercityDep,
    costINR: intercityCost,
    status: intercityStatus,
    note: intercityNote,
  });

  // Step 4: Pune Junction -> Home (18m night auto, ₹160)
  const homeAutoDep = intercityArr + 7;
  const homeAutoArr = homeAutoDep + 18;
  steps.push({
    id: "step-4-pune-home",
    sequence: 4,
    from: "Pune Junction",
    to: "Home (Kothrud / Deccan)",
    mode: "auto_rickshaw",
    departureClockLabel: formatTimelineMinutes(homeAutoDep),
    arrivalClockLabel: formatTimelineMinutes(homeAutoArr),
    durationMinutes: 18,
    costINR: 160,
    status: intercityStatus === "recovered" ? "recovered" : fogDelay > 0 || missedThaneExpress ? "delayed" : "on_time",
    note: "Prepaid station auto to home",
  });

  // Step 5: Home Sleep & Freshen Up
  // Normal morning departure from home is 07:10 AM (1440 + 430 = 1870)
  // If missed alarm (+30m), morning departure slips to 07:40 AM (1900)
  // Minimum 45m freshen-up block if arriving very late
  const targetMorningLeave =
    1440 + 7 * 60 + 10 + (input.missedAlarm ? 30 : 0);
  const actualMorningLeave = Math.max(homeAutoArr + 45, targetMorningLeave);
  const homeSleepMinutes = Math.max(0, actualMorningLeave - homeAutoArr);
  const reducedSleepWarning = homeSleepMinutes < 180; // Less than 3 hours

  steps.push({
    id: "step-5-sleep-prep",
    sequence: 5,
    from: "Home",
    to: "Sleep & Preparation",
    mode: "rest_window",
    departureClockLabel: formatTimelineMinutes(homeAutoArr),
    arrivalClockLabel: formatTimelineMinutes(actualMorningLeave),
    durationMinutes: homeSleepMinutes,
    costINR: 0,
    status: reducedSleepWarning ? "delayed" : "on_time",
    note: input.missedAlarm
      ? `Overslept morning alarm by 30m (${Math.floor(homeSleepMinutes / 60)}h ${homeSleepMinutes % 60}m home block)`
      : `${Math.floor(homeSleepMinutes / 60)}h ${homeSleepMinutes % 60}m uninterrupted sleep & shower`,
  });

  // Morning legs (Steps 6, 7, 8): PMPML Bus -> Pune Metro -> Auto to Coditas
  // Check whether normal transit beats 08:45 AM or if morning direct cab recovery is needed
  const normalTransitDuration = input.metroDisruption ? 96 : 81; // Bus (22m) + wait + Metro/alt (34m/49m) + Auto (15m) + transfers
  const projectedTransitArrival = actualMorningLeave + normalTransitDuration;
  const needsMorningFastCab =
    projectedTransitArrival > REPORTING_DEADLINE_MIN || input.metroDisruption;

  if (recovered && needsMorningFastCab) {
    // Direct app cab from Home -> Coditas (36 mins, ₹340) bypasses PMPML wait & Metro disruption
    const cabArr = actualMorningLeave + 36;
    steps.push({
      id: "step-6-direct-cab-recovery",
      sequence: 6,
      from: "Home",
      to: "Coditas, Viman Nagar",
      mode: "taxi",
      departureClockLabel: formatTimelineMinutes(actualMorningLeave),
      arrivalClockLabel: formatTimelineMinutes(cabArr),
      durationMinutes: 36,
      costINR: 340,
      status: "recovered",
      note: "Direct morning cab bypasses bus/metro transfers to save 08:45 AM reporting",
    });
  } else {
    // Step 6: PMPML Bus Home -> Civil Court Metro Interchange
    const busDep = actualMorningLeave;
    const busArr = busDep + 22;
    steps.push({
      id: "step-6-pmpml-bus",
      sequence: 6,
      from: "Home Stop",
      to: "Metro Interchange",
      mode: "bus_govt",
      departureClockLabel: formatTimelineMinutes(busDep),
      arrivalClockLabel: formatTimelineMinutes(busArr),
      durationMinutes: 22,
      costINR: 20,
      status: input.missedAlarm ? "delayed" : "on_time",
      note: "PMPML morning feeder bus",
    });

    if (input.metroDisruption) {
      // Unrecovered metro disruption -> slow morning replacement bus (+49m)
      const fallbackDep = busArr + 10;
      const fallbackArr = fallbackDep + 49;
      steps.push({
        id: "step-7-metro-disrupted",
        sequence: 7,
        from: "Metro Interchange",
        to: "Kalyani Nagar",
        mode: "bus_govt",
        departureClockLabel: formatTimelineMinutes(fallbackDep),
        arrivalClockLabel: formatTimelineMinutes(fallbackArr),
        durationMinutes: 49,
        costINR: 25,
        status: "delayed",
        note: "Pune Metro service paused — slow morning shuttle bus adds +25m",
      });

      const lastAutoDep = fallbackArr + 4;
      const lastAutoArr = lastAutoDep + 11;
      steps.push({
        id: "step-8-coditas-auto",
        sequence: 8,
        from: "Kalyani Nagar",
        to: "Coditas (Google Hackathon)",
        mode: "auto_rickshaw",
        departureClockLabel: formatTimelineMinutes(lastAutoDep),
        arrivalClockLabel: formatTimelineMinutes(lastAutoArr),
        durationMinutes: 11,
        costINR: 115,
        status: lastAutoArr > REPORTING_DEADLINE_MIN ? "missed" : "delayed",
        note: "Last-mile auto to Coditas reporting desk",
      });
    } else {
      const metroDep = busArr + 6;
      const metroArr = metroDep + 24;
      steps.push({
        id: "step-7-pune-metro",
        sequence: 7,
        from: "Metro Interchange",
        to: "Kalyani Nagar Metro",
        mode: "metro",
        departureClockLabel: formatTimelineMinutes(metroDep),
        arrivalClockLabel: formatTimelineMinutes(metroArr),
        durationMinutes: 24,
        costINR: 35,
        status: input.missedAlarm ? "delayed" : "on_time",
        note: "Pune Metro Aqua Line toward Ramwadi",
      });

      const autoDep = metroArr + 4;
      const autoArr = autoDep + 15;
      steps.push({
        id: "step-8-coditas-auto",
        sequence: 8,
        from: "Kalyani Nagar Metro",
        to: "Coditas (Google Hackathon)",
        mode: "auto_rickshaw",
        departureClockLabel: formatTimelineMinutes(autoDep),
        arrivalClockLabel: formatTimelineMinutes(autoArr),
        durationMinutes: 15,
        costINR: 115,
        status: autoArr > REPORTING_DEADLINE_MIN ? "missed" : "on_time",
        note: "Last-mile auto to Coditas reporting desk",
      });
    }
  }

  // Compute exact arrival minute from last step
  const coditasArrivalMin = (() => {
    if (recovered && needsMorningFastCab) {
      return actualMorningLeave + 36;
    }
    if (input.metroDisruption) {
      return actualMorningLeave + 22 + 10 + 49 + 4 + 11; // 96m
    }
    return actualMorningLeave + 22 + 6 + 24 + 4 + 15; // 71m
  })();

  const reportingMarginMinutes = REPORTING_DEADLINE_MIN - coditasArrivalMin;
  const meetsReportingDeadline = reportingMarginMinutes >= 0;
  const totalCostINR = steps.reduce((sum, s) => sum + s.costINR, 0);
  const budgetDeltaINR = budgetLimit - totalCostINR;
  const withinBudget = budgetDeltaINR >= 0;

  let overallRisk: ConnectionRiskStatus = "safe";
  if (!meetsReportingDeadline || (missedThaneExpress && !recovered)) {
    overallRisk = "missed";
  } else if (reportingMarginMinutes < 15 || reducedSleepWarning || !withinBudget) {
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

  const canRecover =
    !recovered && (missedThaneExpress || !meetsReportingDeadline || input.metroDisruption);

  const recoveryLabel =
    missedThaneExpress && needsMorningFastCab
      ? "Switch to Thane AC Coach + Morning Direct Cab"
      : missedThaneExpress
        ? "Switch to Thane 12:10 AM AC Sleeper Coach"
        : "Switch Morning Bus/Metro to Direct Home → Coditas Cab";

  let headline = `Reaches Coditas at ${formatTimelineMinutes(
    coditasArrivalMin
  )} (${reportingMarginMinutes}m before 08:45 AM reporting)`;
  if (!meetsReportingDeadline) {
    headline = `Arrives ${Math.abs(
      reportingMarginMinutes
    )}m after the 08:45 AM hackathon reporting deadline`;
  }

  let recommendation =
    "Schedule is balanced: you catch the 11:20 PM Thane Express, get 3h 50m of home rest, and reach Coditas comfortably within budget.";
  if (!meetsReportingDeadline && canRecover) {
    recommendation = `Your current transfers arrive ${Math.abs(
      reportingMarginMinutes
    )}m late. Apply "${recoveryLabel}" to recover on-time arrival before 08:45 AM.`;
  } else if (missedThaneExpress && !recovered) {
    recommendation =
      "Late EDM exit misses the 11:20 PM Thane Express. Switch to the 12:10 AM Thane Highway AC Coach to protect your home sleep block.";
  } else if (recovered) {
    recommendation = withinBudget
      ? "TripReflow recovery active: on-time 08:45 AM hackathon check-in protected within your budget."
      : `TripReflow recovery saves your 08:45 AM check-in, exceeding your ₹${budgetLimit.toLocaleString("en-IN")} cap by ₹${Math.abs(budgetDeltaINR).toLocaleString("en-IN")}.`;
  } else if (!withinBudget) {
    recommendation = `Journey arrives on time, but exceeds your ₹${budgetLimit.toLocaleString("en-IN")} cap by ₹${Math.abs(budgetDeltaINR).toLocaleString("en-IN")}.`;
  } else if (reducedSleepWarning) {
    recommendation = `You still make the 08:45 AM deadline, though night delays trim home rest to ${Math.floor(homeSleepMinutes / 60)}h ${homeSleepMinutes % 60}m.`;
  }

  return {
    missedThaneExpress,
    thaneTransferMarginMinutes,
    homeSleepMinutes,
    reducedSleepWarning,
    coditasArrivalClockLabel: formatTimelineMinutes(coditasArrivalMin),
    reportingMarginMinutes,
    meetsReportingDeadline,
    totalCostINR,
    withinBudget,
    budgetDeltaINR,
    overallRisk,
    headline,
    recommendation,
    canRecover,
    recoveryLabel,
    steps,
  };
}
