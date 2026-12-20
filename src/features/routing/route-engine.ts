import {
  addCalendarDaysISO,
  diffCalendarDaysISO,
  formatDurationMinutes,
  formatINR,
  formatMinutesFromMidnight,
  getDayOfWeekISO,
  parseClockToMinutes,
} from "@/lib/utils";
import type {
  CandidateRoute,
  EvaluatedCandidateRoute,
  EvaluatedLegSchedule,
  InfeasibleCandidateRoute,
  JourneyLeg,
  RouteInfeasibilityCode,
  SearchModeFilter,
  StationHub,
  TravelPreference,
} from "@/types/journey";

export interface RouteSearchEvaluation {
  status: "matched" | "no_feasible_route" | "unsupported_coverage";
  originHub: StationHub | null;
  destinationHub: StationHub | null;
  passengers: number;
  departureDateISO: string;
  resolvedDeadlineSummary: string | null;
  routes: EvaluatedCandidateRoute[];
  infeasibleRoutes: InfeasibleCandidateRoute[];
  coverageMessage?: string;
}

const DEFAULT_DEMO_DATE_ISO = "2026-12-21";

/**
 * Evaluates multi-hop candidate routes against all traveller inputs:
 * - Origin & destination hub resolution
 * - Mode filter
 * - Departure calendar date (operating day-of-week + midnight/year rollovers)
 * - Earliest departure time on departure date
 * - Mandatory intermediate stop / hub (`viaStop`)
 * - Full arrival deadline (explicit deadline date + time, or automatic midnight rollover)
 * - Passenger count with mode-appropriate fare scaling (per-seat vs shared cab/auto capacity)
 *
 * Never silently returns deadline-violating or constraint-violating routes as `matched`.
 * Instead, returns explicit `status: "no_feasible_route"` with `infeasibleRoutes` and exact shortfalls.
 */
export function searchAndRankDemoRoutes(params: {
  stations: StationHub[];
  catalog: CandidateRoute[];
  fromInput: string;
  toInput: string;
  modeFilter: SearchModeFilter;
  preference: TravelPreference;
  departureDateISO?: string;
  departureTime24?: string;
  arrivalDeadlineDateISO?: string;
  arrivalDeadline24?: string;
  viaStop?: string;
  passengers?: number;
}): RouteSearchEvaluation {
  const {
    stations,
    catalog,
    fromInput,
    toInput,
    modeFilter,
    preference,
    departureDateISO = DEFAULT_DEMO_DATE_ISO,
    departureTime24,
    arrivalDeadlineDateISO,
    arrivalDeadline24,
    viaStop,
    passengers: rawPassengers = 1,
  } = params;

  const passengers = Math.max(1, Math.round(rawPassengers));
  const safeDepartureDateISO = /^\d{4}-\d{2}-\d{2}$/.test(departureDateISO)
    ? departureDateISO
    : DEFAULT_DEMO_DATE_ISO;

  const originHub = resolveStationHub(stations, fromInput);
  const destinationHub = resolveStationHub(stations, toInput);

  if (
    !originHub ||
    !destinationHub ||
    !originHub.isDemoSupported ||
    !destinationHub.isDemoSupported
  ) {
    return {
      status: "unsupported_coverage",
      originHub,
      destinationHub,
      passengers,
      departureDateISO: safeDepartureDateISO,
      resolvedDeadlineSummary: null,
      routes: [],
      infeasibleRoutes: [],
      coverageMessage:
        "Live provider coverage for this city pair is pending Phase 2 authorized transit integration. Try demonstrated corridors such as Pune → Delhi, Mumbai → Pune, Nashik → Bengaluru, or Pune → Goa.",
    };
  }

  const corridorMatches = catalog.filter(
    (route) =>
      route.originCity.toLowerCase() === originHub.city.toLowerCase() &&
      route.destinationCity.toLowerCase() === destinationHub.city.toLowerCase()
  );

  if (corridorMatches.length === 0) {
    return {
      status: "unsupported_coverage",
      originHub,
      destinationHub,
      passengers,
      departureDateISO: safeDepartureDateISO,
      resolvedDeadlineSummary: null,
      routes: [],
      infeasibleRoutes: [],
      coverageMessage: `Demonstration schedules between ${originHub.city} and ${destinationHub.city} are not preloaded in the local Phase 1 dataset. Authorized live route aggregation is scheduled for Phase 2. Try Pune → Delhi, Mumbai → Pune, Nashik → Bengaluru, or Pune → Goa.`,
    };
  }

  const requestedDepartureOffset =
    departureTime24 && /^([01]\d|2[0-3]):([0-5]\d)$/.test(departureTime24)
      ? parseClockToMinutes(departureTime24, 0)
      : null;

  const resolvedDeadline = resolveArrivalDeadlineOffset({
    departureDateISO: safeDepartureDateISO,
    requestedDepartureOffset,
    arrivalDeadlineDateISO,
    arrivalDeadline24,
  });

  const normalizedVia = viaStop?.trim() ?? "";
  const dayOfWeek = getDayOfWeekISO(safeDepartureDateISO);

  const feasible: EvaluatedCandidateRoute[] = [];
  const infeasible: InfeasibleCandidateRoute[] = [];

  for (const candidate of corridorMatches) {
    const evaluated = evaluateRouteScheduleAndFares({
      route: candidate,
      departureDateISO: safeDepartureDateISO,
      passengers,
      deadlineOffsetMinutes: resolvedDeadline?.offsetMinutes ?? null,
    });

    const codes: RouteInfeasibilityCode[] = [];
    const reasons: string[] = [];
    let deadlineShortfallMinutes: number | null = null;
    let departureWindowShortfallMinutes: number | null = null;

    // 1. Operating Day Check
    if (
      candidate.operatingDaysOfWeek &&
      !candidate.operatingDaysOfWeek.includes(dayOfWeek)
    ) {
      codes.push("non_operating_day");
      reasons.push(
        `Does not operate on selected departure date (${safeDepartureDateISO}).`
      );
    }

    // 2. Mode Filter Check
    if (
      modeFilter !== "all" &&
      !candidate.primaryFilterCategory.includes(modeFilter)
    ) {
      codes.push("mode_filter_mismatch");
      reasons.push(
        `Mode combination (${candidate.modeCombinationLabel}) does not match "${modeFilter}" filter.`
      );
    }

    // 3. Mandatory Intermediate Stop Check (`viaStop`)
    if (normalizedVia.length > 0 && !routeMatchesViaStop(candidate, normalizedVia)) {
      codes.push("missing_intermediate_stop");
      reasons.push(
        `Does not pass through requested intermediate stop "${normalizedVia}".`
      );
    }

    // 4. Requested Departure Time Check
    if (
      requestedDepartureOffset !== null &&
      evaluated.firstDepartureOffsetMinutes < requestedDepartureOffset
    ) {
      departureWindowShortfallMinutes =
        requestedDepartureOffset - evaluated.firstDepartureOffsetMinutes;
      const firstDepClock = formatMinutesFromMidnight(
        evaluated.firstDepartureOffsetMinutes
      );
      const reqDepClock = formatMinutesFromMidnight(requestedDepartureOffset);
      codes.push("departs_before_requested_time");
      reasons.push(
        `Departs at ${firstDepClock.time12h} (${formatDurationMinutes(
          departureWindowShortfallMinutes
        )} before requested ${reqDepClock.time12h} departure).`
      );
    }

    // 5. Full Date-Aware Arrival Deadline Check
    if (
      resolvedDeadline !== null &&
      evaluated.finalArrivalOffsetMinutes > resolvedDeadline.offsetMinutes
    ) {
      deadlineShortfallMinutes =
        evaluated.finalArrivalOffsetMinutes - resolvedDeadline.offsetMinutes;
      codes.push("missed_arrival_deadline");
      reasons.push(
        `Arrives ${evaluated.arrivalDateISO} at ${
          formatMinutesFromMidnight(evaluated.finalArrivalOffsetMinutes).time12h
        } — misses ${resolvedDeadline.summaryLabel} deadline by ${formatDurationMinutes(
          deadlineShortfallMinutes
        )}.`
      );
    }

    if (codes.length === 0) {
      feasible.push(evaluated);
    } else {
      infeasible.push({
        ...evaluated,
        infeasibilityCodes: codes,
        infeasibilityReasons: reasons,
        deadlineShortfallMinutes,
        departureWindowShortfallMinutes,
      });
    }
  }

  // Sort infeasible options by smallest deadline shortfall first, then preference
  infeasible.sort((a, b) => {
    if (a.deadlineShortfallMinutes !== null && b.deadlineShortfallMinutes !== null) {
      return a.deadlineShortfallMinutes - b.deadlineShortfallMinutes;
    }
    if (a.deadlineShortfallMinutes !== null) return -1;
    if (b.deadlineShortfallMinutes !== null) return 1;
    return computeBalancedScore(a) - computeBalancedScore(b);
  });

  if (feasible.length === 0) {
    return {
      status: "no_feasible_route",
      originHub,
      destinationHub,
      passengers,
      departureDateISO: safeDepartureDateISO,
      resolvedDeadlineSummary: resolvedDeadline?.summaryLabel ?? null,
      routes: [],
      infeasibleRoutes: infeasible,
      coverageMessage: buildNoFeasibleMessage({
        infeasible,
        resolvedDeadlineSummary: resolvedDeadline?.summaryLabel ?? null,
        viaStop: normalizedVia,
        modeFilter,
      }),
    };
  }

  return {
    status: "matched",
    originHub,
    destinationHub,
    passengers,
    departureDateISO: safeDepartureDateISO,
    resolvedDeadlineSummary: resolvedDeadline?.summaryLabel ?? null,
    routes: sortRoutesByPreference(feasible, preference),
    infeasibleRoutes: infeasible,
  };
}

function resolveArrivalDeadlineOffset(params: {
  departureDateISO: string;
  requestedDepartureOffset: number | null;
  arrivalDeadlineDateISO?: string;
  arrivalDeadline24?: string;
}): { offsetMinutes: number; deadlineDateISO: string; summaryLabel: string } | null {
  const {
    departureDateISO,
    requestedDepartureOffset,
    arrivalDeadlineDateISO,
    arrivalDeadline24,
  } = params;

  if (!arrivalDeadline24 || !/^([01]\d|2[0-3]):([0-5]\d)$/.test(arrivalDeadline24)) {
    return null;
  }

  let dayOffset = 0;
  let deadlineDateISO = departureDateISO;

  if (arrivalDeadlineDateISO && /^\d{4}-\d{2}-\d{2}$/.test(arrivalDeadlineDateISO)) {
    dayOffset = diffCalendarDaysISO(arrivalDeadlineDateISO, departureDateISO);
    deadlineDateISO = arrivalDeadlineDateISO;
  } else {
    // If no explicit deadline date was given and the deadline clock is earlier than
    // the requested departure time (e.g. depart 22:00, arrive by 08:45), roll to +1 day.
    const rawClock = parseClockToMinutes(arrivalDeadline24, 0);
    if (requestedDepartureOffset !== null && rawClock < requestedDepartureOffset) {
      dayOffset = 1;
      deadlineDateISO = addCalendarDaysISO(departureDateISO, 1);
    }
  }

  const offsetMinutes = parseClockToMinutes(arrivalDeadline24, dayOffset);
  const formattedClock = formatMinutesFromMidnight(offsetMinutes);

  return {
    offsetMinutes,
    deadlineDateISO,
    summaryLabel: `${deadlineDateISO} ${formattedClock.time12h}`,
  };
}

/**
 * Computes monotonic multi-day leg timestamps (handling midnight rollovers even when
 * explicit day offsets are omitted) and calculates accurate passenger group fares.
 */
export function evaluateRouteScheduleAndFares(params: {
  route: CandidateRoute;
  departureDateISO: string;
  passengers: number;
  deadlineOffsetMinutes: number | null;
}): EvaluatedCandidateRoute {
  const { route, departureDateISO, passengers, deadlineOffsetMinutes } = params;

  let cursorMinutes = 0;
  let totalGroupCostINR = 0;
  const legSchedules: EvaluatedLegSchedule[] = [];

  for (const leg of route.legs) {
    let depOffset = parseClockToMinutes(
      leg.departureTime24,
      leg.departureDayOffset ?? 0
    );
    while (depOffset < cursorMinutes) {
      depOffset += 1440;
    }

    let arrOffset = parseClockToMinutes(
      leg.arrivalTime24,
      leg.arrivalDayOffset ?? 0
    );
    while (arrOffset < depOffset) {
      arrOffset += 1440;
    }

    cursorMinutes = arrOffset;

    const depDayShift = Math.floor(depOffset / 1440);
    const arrDayShift = Math.floor(arrOffset / 1440);

    const legDepDateISO = addCalendarDaysISO(departureDateISO, depDayShift);
    const legArrDateISO = addCalendarDaysISO(departureDateISO, arrDayShift);

    const { groupLegFareINR, pricingAllocationNote } = calculateLegGroupFare(
      leg,
      passengers
    );
    totalGroupCostINR += groupLegFareINR;

    legSchedules.push({
      leg,
      departureDateISO: legDepDateISO,
      departureFormatted: formatMinutesFromMidnight(depOffset).fullLabel,
      arrivalDateISO: legArrDateISO,
      arrivalFormatted: formatMinutesFromMidnight(arrOffset).fullLabel,
      departureOffsetMinutes: depOffset,
      arrivalOffsetMinutes: arrOffset,
      groupLegFareINR,
      pricingAllocationNote,
    });
  }

  const firstLegSchedule = legSchedules[0];
  const lastLegSchedule = legSchedules[legSchedules.length - 1];

  const firstDepartureOffsetMinutes =
    firstLegSchedule?.departureOffsetMinutes ?? 0;
  const finalArrivalOffsetMinutes =
    lastLegSchedule?.arrivalOffsetMinutes ?? 0;
  const arrivalDateISO =
    lastLegSchedule?.arrivalDateISO ?? departureDateISO;
  const finalArrivalFormatted =
    lastLegSchedule?.arrivalFormatted ?? "00:00 AM";

  const deadlineBufferMinutes =
    deadlineOffsetMinutes !== null
      ? deadlineOffsetMinutes - finalArrivalOffsetMinutes
      : null;

  return {
    ...route,
    passengers,
    departureDateISO,
    arrivalDateISO,
    firstDepartureOffsetMinutes,
    finalArrivalOffsetMinutes,
    finalArrivalFormatted,
    totalGroupCostINR,
    averageCostPerPassengerINR: Math.round(totalGroupCostINR / passengers),
    deadlineBufferMinutes,
    legSchedules,
  };
}

export function calculateLegGroupFare(
  leg: JourneyLeg,
  passengers: number
): { groupLegFareINR: number; pricingAllocationNote: string } {
  const count = Math.max(1, Math.round(passengers));
  const isSharedVehicle =
    leg.pricingModel === "per_vehicle" ||
    leg.mode === "taxi" ||
    leg.mode === "auto_rickshaw" ||
    leg.mode === "personal_vehicle";

  if (isSharedVehicle) {
    const capacity =
      leg.vehicleCapacity ?? (leg.mode === "auto_rickshaw" ? 3 : 4);
    const vehiclesRequired = Math.ceil(count / capacity);
    const groupLegFareINR = vehiclesRequired * leg.estimatedFareINR;
    return {
      groupLegFareINR,
      pricingAllocationNote:
        vehiclesRequired === 1
          ? `1 shared vehicle (up to ${capacity} pax)`
          : `${vehiclesRequired} vehicles (${formatINR(leg.estimatedFareINR)} each)`,
    };
  }

  const groupLegFareINR = count * leg.estimatedFareINR;
  return {
    groupLegFareINR,
    pricingAllocationNote:
      count === 1
        ? "1 passenger ticket"
        : `${count} × ${formatINR(leg.estimatedFareINR)} tickets`,
  };
}

export function routeMatchesViaStop(
  route: CandidateRoute,
  viaQuery: string
): boolean {
  const q = viaQuery.trim().toLowerCase();
  if (!q) return true;

  if (
    route.intermediateHubs?.some(
      (hub) =>
        hub.toLowerCase() === q ||
        hub.toLowerCase().includes(q) ||
        q.includes(hub.toLowerCase())
    )
  ) {
    return true;
  }

  // Also check intermediate leg endpoints (excluding initial origin and final destination)
  for (let i = 0; i < route.legs.length; i += 1) {
    const leg = route.legs[i]!;
    if (i > 0) {
      if (
        leg.fromStation.toLowerCase().includes(q) ||
        leg.fromCode.toLowerCase() === q
      ) {
        return true;
      }
    }
    if (i < route.legs.length - 1) {
      if (
        leg.toStation.toLowerCase().includes(q) ||
        leg.toCode.toLowerCase() === q
      ) {
        return true;
      }
    }
  }

  return false;
}

function buildNoFeasibleMessage(params: {
  infeasible: InfeasibleCandidateRoute[];
  resolvedDeadlineSummary: string | null;
  viaStop: string;
  modeFilter: SearchModeFilter;
}): string {
  const { infeasible, resolvedDeadlineSummary, viaStop, modeFilter } = params;
  const closestDeadlineMiss = infeasible.find(
    (r) => r.deadlineShortfallMinutes !== null
  );

  if (resolvedDeadlineSummary && closestDeadlineMiss?.deadlineShortfallMinutes) {
    return `No connected route arrives by ${resolvedDeadlineSummary}. The earliest option misses your deadline by ${formatDurationMinutes(
      closestDeadlineMiss.deadlineShortfallMinutes
    )}. See infeasible alternatives and exact shortfalls below.`;
  }

  if (viaStop) {
    return `No connected route on this corridor passes through "${viaStop}" within your requested window. Review corridor alternatives and constraint mismatches below.`;
  }

  if (modeFilter !== "all") {
    return `No "${modeFilter}" route satisfied your departure/schedule constraints on this corridor. Review available multimodal alternatives below.`;
  }

  return "No demonstration route satisfied all requested departure and schedule constraints. Review the closest corridor options and shortfalls below.";
}

export function resolveStationHub(
  stations: StationHub[],
  rawQuery: string
): StationHub | null {
  const normalized = rawQuery.trim().toLowerCase();
  if (!normalized) return null;

  const exact = stations.find(
    (s) =>
      s.city.toLowerCase() === normalized ||
      s.code.toLowerCase() === normalized ||
      s.name.toLowerCase() === normalized ||
      `${s.city} (${s.code})`.toLowerCase() === normalized
  );
  if (exact) return exact;

  return (
    stations.find(
      (s) =>
        normalized.includes(s.city.toLowerCase()) ||
        s.city.toLowerCase().includes(normalized) ||
        s.name.toLowerCase().includes(normalized) ||
        normalized.includes(s.code.toLowerCase())
    ) ?? null
  );
}

export function sortRoutesByPreference(
  routes: EvaluatedCandidateRoute[],
  preference: TravelPreference
): EvaluatedCandidateRoute[] {
  const copy = [...routes];

  switch (preference) {
    case "cheapest":
      return copy.sort((a, b) => a.totalGroupCostINR - b.totalGroupCostINR);
    case "fastest":
      return copy.sort(
        (a, b) => a.totalDurationMinutes - b.totalDurationMinutes
      );
    case "minimum_transfers":
      return copy.sort(
        (a, b) =>
          a.transferCount - b.transferCount ||
          a.totalDurationMinutes - b.totalDurationMinutes
      );
    case "shortest_distance":
      return copy.sort((a, b) => a.totalDistanceKm - b.totalDistanceKm);
    case "maximum_rest":
      return copy.sort(
        (a, b) =>
          b.restOpportunityMinutes - a.restOpportunityMinutes ||
          a.transferCount - b.transferCount
      );
    case "best_overall":
    default:
      return copy.sort((a, b) => computeBalancedScore(a) - computeBalancedScore(b));
  }
}

function computeBalancedScore(route: EvaluatedCandidateRoute): number {
  const reliabilityBonus =
    route.reliability === "high" ? -60 : route.reliability === "moderate" ? 0 : 75;
  return (
    route.totalDurationMinutes * 0.55 +
    route.averageCostPerPassengerINR * 0.08 +
    route.transferCount * 45 +
    reliabilityBonus
  );
}
