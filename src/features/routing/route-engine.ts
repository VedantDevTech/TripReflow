import {
  OBJECTIVE_CATEGORY_LABELS,
  calculateRouteEmissionsKgCo2,
  discoverMultimodalGraphRoutes,
} from "@/features/routing/multimodal-graph";
import {
  addCalendarDaysISO,
  diffCalendarDaysISO,
  formatDurationMinutes,
  formatINR,
  formatMinutesFromMidnight,
  getDayOfWeekISO,
  parseClockToMinutes,
} from "@/lib/utils";
import type { AccessibilityPreferences } from "@/types/account";
import type {
  CandidateRoute,
  ConnectingTerminalTransfer,
  EvaluatedCandidateRoute,
  EvaluatedLegSchedule,
  InfeasibleCandidateRoute,
  JourneyLeg,
  NearbyStationRouteAlternative,
  NearbyTerminalConnector,
  ReliabilityTier,
  RouteInfeasibilityCode,
  RouteObjectiveCategory,
  SearchModeFilter,
  StationHub,
  TravelPreference,
} from "@/types/journey";

export {
  OBJECTIVE_CATEGORY_LABELS,
  calculateRouteEmissionsKgCo2,
  discoverMultimodalGraphRoutes,
};

export type RouteSearchStatus =
  | "matched"
  | "nearby_alternatives_only"
  | "no_feasible_route"
  | "unknown_location"
  | "unsupported_coverage";

export interface RouteSearchEvaluation {
  status: RouteSearchStatus;
  originHub: StationHub | null;
  destinationHub: StationHub | null;
  unrecognizedInputs: string[];
  passengers: number;
  departureDateISO: string;
  resolvedDeadlineSummary: string | null;
  routes: EvaluatedCandidateRoute[];
  objectiveWinners?: Partial<Record<RouteObjectiveCategory, string>>;
  nearbyAlternatives: NearbyStationRouteAlternative[];
  infeasibleRoutes: InfeasibleCandidateRoute[];
  coverageMessage?: string;
}

const DEFAULT_DEMO_DATE_ISO = "2026-12-21";

/**
 * Normalizes a location string for deterministic matching (lowercase, collapsed whitespace,
 * trimmed punctuation). Never performs fuzzy substring guessing.
 */
export function normalizeLocationText(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[.,/#!$%^&*;:{}=\-_~()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Resolves a user query (or explicit location ID) strictly against structured location records:
 * 1. Explicit `locationId` exact match
 * 2. Exact `id` match
 * 3. Exact `city` normalized name / city alias match (so "Pune" resolves to city-level `city-pune`)
 * 4. Exact station/airport/terminal `normalizedName` or `"Name (CODE)"` match
 * 5. Exact station/airport `code` match (e.g. "PNQ" -> Pune Airport, "PUNE" -> Pune Junction, "SWGT" -> Swargate)
 * 6. Exact curated `aliases` match
 *
 * Partial/substring matching is strictly prohibited here so unknown strings like "Puneville"
 * never silently resolve to "Pune", and "Pune Airport" never resolves to "Pune Junction".
 */
export function resolveStationHub(
  stations: StationHub[],
  rawQuery: string,
  explicitLocationId?: string
): StationHub | null {
  if (explicitLocationId) {
    const byExplicitId = stations.find((s) => s.id === explicitLocationId);
    if (byExplicitId) return byExplicitId;
  }

  const trimmed = rawQuery.trim();
  if (!trimmed) return null;

  const lowerRaw = trimmed.toLowerCase();
  const normalized = normalizeLocationText(trimmed);
  if (!normalized) return null;

  // 1. Exact ID match
  const byId = stations.find((s) => s.id.toLowerCase() === lowerRaw);
  if (byId) return byId;

  // 2. If user entered an uppercase/explicit code or "Name (CODE)" format, check exact formatted display strings first
  const byFormattedDisplay = stations.find(
    (s) =>
      `${s.name} (${s.code})`.toLowerCase() === lowerRaw ||
      `${s.city} (${s.code})`.toLowerCase() === lowerRaw
  );
  if (byFormattedDisplay) return byFormattedDisplay;

  // 3. Exact match on City-category normalizedName (so "Pune" -> city-pune)
  const exactCity = stations.find(
    (s) =>
      s.category === "city" &&
      (s.normalizedName === normalized ||
        normalizeLocationText(s.city) === normalized)
  );
  if (exactCity && trimmed !== trimmed.toUpperCase()) {
    return exactCity;
  }

  // 4. Exact match on non-city station/terminal/airport code (e.g. "PUNE" uppercase -> rail-pune-jn, "PNQ" -> air-pune-pnq)
  const byNonCityCode = stations.find(
    (s) => s.category !== "city" && s.code.toLowerCase() === lowerRaw
  );
  if (byNonCityCode) {
    // Special case: if user typed lowercase/Mixed "Pune", prefer `city-pune` over code "PUNE"
    if (
      exactCity &&
      lowerRaw === exactCity.normalizedName &&
      trimmed !== trimmed.toUpperCase()
    ) {
      return exactCity;
    }
    return byNonCityCode;
  }

  if (exactCity) return exactCity;

  // 5. Exact match on any location's normalizedName or full name
  const byExactName = stations.find(
    (s) =>
      s.normalizedName === normalized ||
      normalizeLocationText(s.name) === normalized
  );
  if (byExactName) return byExactName;

  // 6. Exact match on city-level code (e.g. "PUNE-ALL")
  const byAnyCode = stations.find((s) => s.code.toLowerCase() === lowerRaw);
  if (byAnyCode) return byAnyCode;

  // 7. Exact match on curated aliases
  const byAlias = stations.find((s) =>
    s.aliases.some((alias) => normalizeLocationText(alias) === normalized)
  );
  if (byAlias) return byAlias;

  return null;
}

/**
 * Autocomplete-only suggestion matcher.
 * Uses prefix and substring scoring against known names, codes, cities, and aliases,
 * never coercing arbitrary unknown inputs during search submission.
 */
export function suggestLocations(
  stations: StationHub[],
  rawQuery: string,
  limit = 8
): StationHub[] {
  const q = normalizeLocationText(rawQuery);
  if (!q) {
    return stations.slice(0, limit);
  }

  const scored: { station: StationHub; score: number }[] = [];

  for (const station of stations) {
    const normName = station.normalizedName;
    const normFull = normalizeLocationText(station.name);
    const normCity = normalizeLocationText(station.city);
    const normCode = station.code.toLowerCase();
    const normAliases = station.aliases.map(normalizeLocationText);

    let score = 0;

    if (
      normName === q ||
      normCode === q ||
      normFull === q ||
      normAliases.includes(q)
    ) {
      score = 100 + (station.category === "city" ? 5 : 0);
    } else if (
      normName.startsWith(q) ||
      normCode.startsWith(q) ||
      normCity.startsWith(q)
    ) {
      score = 80 + (station.category === "city" ? 4 : 0);
    } else if (
      normFull.startsWith(q) ||
      normAliases.some((a) => a.startsWith(q)) ||
      normFull.split(" ").some((token) => token.startsWith(q))
    ) {
      score = 65;
    } else if (
      normFull.includes(q) ||
      normAliases.some((a) => a.includes(q))
    ) {
      score = 45;
    }

    if (score > 0) {
      scored.push({ station, score });
    }
  }

  return scored
    .sort(
      (a, b) =>
        b.score - a.score ||
        Number(b.station.isDemoSupported) - Number(a.station.isDemoSupported) ||
        a.station.name.localeCompare(b.station.name)
    )
    .slice(0, limit)
    .map((item) => item.station);
}

/**
 * Evaluates multi-hop candidate routes with strict structured location matching:
 * - Unknown inputs ("Puneville") return `status: "unknown_location"` without silent city fallback
 * - City-level queries ("Pune") match all terminals in that city
 * - Station/Airport/Terminal-specific queries ("Pune Junction", "Pune Airport", "Swargate")
 *   match ONLY departures/arrivals serving that specific terminal in `routes`
 * - Routes from other nearby terminals in the same city are separated into `nearbyAlternatives`
 *   with explicit first-mile/last-mile connecting transport time, distance, and INR cost
 */
export function searchAndRankDemoRoutes(params: {
  stations: StationHub[];
  catalog: CandidateRoute[];
  fromInput: string;
  toInput: string;
  fromLocationId?: string;
  toLocationId?: string;
  modeFilter: SearchModeFilter;
  preference: TravelPreference | RouteObjectiveCategory;
  departureDateISO?: string;
  departureTime24?: string;
  arrivalDeadlineDateISO?: string;
  arrivalDeadline24?: string;
  viaStop?: string;
  passengers?: number;
  maxBudgetINR?: number;
  accessibility?: Partial<AccessibilityPreferences>;
  enableGraphDiscovery?: boolean;
}): RouteSearchEvaluation {
  const {
    stations,
    catalog,
    fromInput,
    toInput,
    fromLocationId,
    toLocationId,
    modeFilter,
    preference,
    departureDateISO = DEFAULT_DEMO_DATE_ISO,
    departureTime24,
    arrivalDeadlineDateISO,
    arrivalDeadline24,
    viaStop,
    passengers: rawPassengers = 1,
    maxBudgetINR,
    accessibility,
    enableGraphDiscovery = false,
  } = params;

  const passengers = Math.max(1, Math.round(rawPassengers));
  const safeDepartureDateISO = /^\d{4}-\d{2}-\d{2}$/.test(departureDateISO)
    ? departureDateISO
    : DEFAULT_DEMO_DATE_ISO;

  const originHub = resolveStationHub(stations, fromInput, fromLocationId);
  const destinationHub = resolveStationHub(stations, toInput, toLocationId);

  if (!originHub || !destinationHub) {
    const unrecognizedInputs: string[] = [];
    if (!originHub && fromInput.trim()) unrecognizedInputs.push(fromInput.trim());
    if (!destinationHub && toInput.trim()) unrecognizedInputs.push(toInput.trim());

    return {
      status: "unknown_location",
      originHub,
      destinationHub,
      unrecognizedInputs,
      passengers,
      departureDateISO: safeDepartureDateISO,
      resolvedDeadlineSummary: null,
      routes: [],
      nearbyAlternatives: [],
      infeasibleRoutes: [],
      coverageMessage: `We could not match ${unrecognizedInputs
        .map((u) => `"${u}"`)
        .join(" or ")} to a recognized city, railway station, airport, metro station, or bus terminal. Choose a location from suggestions without spelling guesswork.`,
    };
  }

  if (!originHub.isDemoSupported || !destinationHub.isDemoSupported) {
    return {
      status: "unsupported_coverage",
      originHub,
      destinationHub,
      unrecognizedInputs: [],
      passengers,
      departureDateISO: safeDepartureDateISO,
      resolvedDeadlineSummary: null,
      routes: [],
      nearbyAlternatives: [],
      infeasibleRoutes: [],
      coverageMessage:
        "Live provider coverage for this city pair is pending Phase 2 authorized transit integration. Try demonstrated corridors such as Pune → Delhi, Mumbai → Pune, Nashik → Bengaluru, or Pune → Goa.",
    };
  }

  if (originHub.parentCityId === destinationHub.parentCityId && originHub.city === destinationHub.city) {
    return {
      status: "no_feasible_route",
      originHub,
      destinationHub,
      unrecognizedInputs: [],
      passengers,
      departureDateISO: safeDepartureDateISO,
      resolvedDeadlineSummary: null,
      routes: [],
      nearbyAlternatives: [],
      infeasibleRoutes: [],
      coverageMessage: `${originHub.name} and ${destinationHub.name} are both inside ${originHub.city}. Select an intercity destination to search connected journeys.`,
    };
  }

  const requestedDepartureOffset =
    departureTime24 && /^([01]\d|2[0-3]):([0-5]\d)$/.test(departureTime24)
      ? parseClockToMinutes(departureTime24, 0)
      : null;

  let corridorMatches = catalog.filter(
    (route) =>
      route.originCity.toLowerCase() === originHub.city.toLowerCase() &&
      route.destinationCity.toLowerCase() === destinationHub.city.toLowerCase()
  );

  if (corridorMatches.length === 0 || enableGraphDiscovery) {
    const hubSynthesized =
      corridorMatches.length === 0
        ? synthesizeMultiHopCorridorRoutes({
            stations,
            catalog,
            originCity: originHub.city,
            destinationCity: destinationHub.city,
          })
        : [];

    const shouldRunGraph =
      enableGraphDiscovery ||
      (corridorMatches.length === 0 && hubSynthesized.length === 0);

    const graphDiscovered = shouldRunGraph
      ? discoverMultimodalGraphRoutes({
          stations,
          originHub,
          destinationHub,
          earliestDepartureMinutes: requestedDepartureOffset ?? 6 * 60,
          passengers,
          maxBudgetINR,
          accessibility,
        })
      : [];

    const mergedBySignature = new Map<string, CandidateRoute>();
    for (const item of [
      ...corridorMatches,
      ...hubSynthesized,
      ...graphDiscovered,
    ]) {
      const sig = item.legs
        .map((l) => `${l.mode}:${l.fromCode}->${l.toCode}@${l.departureTime24}`)
        .join("|");
      if (!mergedBySignature.has(sig)) {
        mergedBySignature.set(sig, item);
      }
    }
    corridorMatches = Array.from(mergedBySignature.values());
  }

  if (corridorMatches.length === 0) {
    return {
      status: "unsupported_coverage",
      originHub,
      destinationHub,
      unrecognizedInputs: [],
      passengers,
      departureDateISO: safeDepartureDateISO,
      resolvedDeadlineSummary: null,
      routes: [],
      nearbyAlternatives: [],
      infeasibleRoutes: [],
      coverageMessage: `Sample schedules between ${originHub.city} and ${destinationHub.city} are pending Phase 2 live route integration. Try Pune → Delhi, Mumbai → Pune, Nashik → Delhi, Nashik → Bengaluru, or Pune → Goa.`,
    };
  }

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
  const nearbyAlternatives: NearbyStationRouteAlternative[] = [];

  for (const candidate of corridorMatches) {
    const matchesOriginDirectly = doesRouteMatchLocationDirectly(
      candidate.originLocationIds,
      originHub
    );
    const matchesDestinationDirectly = doesRouteMatchLocationDirectly(
      candidate.destinationLocationIds,
      destinationHub
    );

    const evaluated = evaluateRouteScheduleAndFares({
      route: candidate,
      departureDateISO: safeDepartureDateISO,
      passengers,
      deadlineOffsetMinutes: resolvedDeadline?.offsetMinutes ?? null,
    });

    // If station-specific search does NOT match this route's terminal directly,
    // evaluate whether it is reachable as a separated Nearby Terminal Alternative!
    if (!matchesOriginDirectly || !matchesDestinationDirectly) {
      const originConnector = matchesOriginDirectly
        ? null
        : findBestTerminalConnector({
            selectedHub: originHub,
            routeTerminalIds: candidate.originLocationIds ?? [],
            direction: "origin_access",
            passengers,
          });

      const destinationConnector = matchesDestinationDirectly
        ? null
        : findBestTerminalConnector({
            selectedHub: destinationHub,
            routeTerminalIds: candidate.destinationLocationIds ?? [],
            direction: "destination_egress",
            passengers,
          });

      const canConnectOrigin = matchesOriginDirectly || originConnector !== null;
      const canConnectDestination =
        matchesDestinationDirectly || destinationConnector !== null;

      if (canConnectOrigin && canConnectDestination) {
        // Also respect mode filter, operating day, viaStop, and adjusted departure/arrival constraints
        const passesOperatingDay =
          !candidate.operatingDaysOfWeek ||
          candidate.operatingDaysOfWeek.includes(dayOfWeek);
        const passesMode =
          modeFilter === "all" ||
          candidate.primaryFilterCategory.includes(modeFilter);
        const passesVia =
          normalizedVia.length === 0 ||
          routeMatchesViaStop(candidate, normalizedVia);

        const originAccessDuration = originConnector?.durationMinutes ?? 0;
        const destEgressDuration = destinationConnector?.durationMinutes ?? 0;

        const effectiveLeaveOriginOffset =
          evaluated.firstDepartureOffsetMinutes - originAccessDuration;
        const effectiveReachDestOffset =
          evaluated.finalArrivalOffsetMinutes + destEgressDuration;

        const passesDepTime =
          requestedDepartureOffset === null ||
          effectiveLeaveOriginOffset >= requestedDepartureOffset;
        const passesDeadline =
          resolvedDeadline === null ||
          effectiveReachDestOffset <= resolvedDeadline.offsetMinutes;

        if (
          passesOperatingDay &&
          passesMode &&
          passesVia &&
          passesDepTime &&
          passesDeadline
        ) {
          const connectingDurationMinutes =
            originAccessDuration + destEgressDuration;
          const connectingDistanceKm =
            (originConnector?.distanceKm ?? 0) +
            (destinationConnector?.distanceKm ?? 0);
          const connectingGroupCostINR =
            (originConnector?.groupCostINR ?? 0) +
            (destinationConnector?.groupCostINR ?? 0);
          const extraTransfers =
            (originConnector ? 1 : 0) + (destinationConnector ? 1 : 0);

          const explanationParts: string[] = [];
          if (originConnector) {
            explanationParts.push(originConnector.summary);
          }
          if (destinationConnector) {
            explanationParts.push(destinationConnector.summary);
          }

          nearbyAlternatives.push({
            route: evaluated,
            originConnector,
            destinationConnector,
            connectingDurationMinutes,
            connectingDistanceKm,
            connectingGroupCostINR,
            adjustedTotalDurationMinutes:
              evaluated.totalDurationMinutes + connectingDurationMinutes,
            adjustedTotalDistanceKm:
              evaluated.totalDistanceKm + connectingDistanceKm,
            adjustedTransferCount: evaluated.transferCount + extraTransfers,
            adjustedTotalGroupCostINR:
              evaluated.totalGroupCostINR + connectingGroupCostINR,
            explanation: explanationParts.join(" + "),
          });
        }
      }
      continue;
    }

    // Direct station / city match: validate schedule, mode, via, and deadline constraints
    const codes: RouteInfeasibilityCode[] = [];
    const reasons: string[] = [];
    let deadlineShortfallMinutes: number | null = null;
    let departureWindowShortfallMinutes: number | null = null;

    if (
      candidate.operatingDaysOfWeek &&
      !candidate.operatingDaysOfWeek.includes(dayOfWeek)
    ) {
      codes.push("non_operating_day");
      reasons.push(
        `Does not operate on selected departure date (${safeDepartureDateISO}).`
      );
    }

    if (
      modeFilter !== "all" &&
      !candidate.primaryFilterCategory.includes(modeFilter)
    ) {
      codes.push("mode_filter_mismatch");
      reasons.push(
        `Mode combination (${candidate.modeCombinationLabel}) does not match "${modeFilter}" filter.`
      );
    }

    if (
      normalizedVia.length > 0 &&
      !routeMatchesViaStop(candidate, normalizedVia)
    ) {
      codes.push("missing_intermediate_stop");
      reasons.push(
        `Does not pass through requested intermediate stop "${normalizedVia}".`
      );
    }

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
        } — misses ${
          resolvedDeadline.summaryLabel
        } deadline by ${formatDurationMinutes(deadlineShortfallMinutes)}.`
      );
    }

    if (
      typeof maxBudgetINR === "number" &&
      evaluated.totalGroupCostINR > maxBudgetINR
    ) {
      codes.push("exceeds_budget");
      reasons.push(
        `Total fare ${formatINR(
          evaluated.totalGroupCostINR
        )} exceeds budget cap of ${formatINR(maxBudgetINR)} by ${formatINR(
          evaluated.totalGroupCostINR - maxBudgetINR
        )}.`
      );
    }

    if (
      accessibility?.minimalPlatformChanges &&
      evaluated.transferCount > 2
    ) {
      codes.push("accessibility_mismatch");
      reasons.push(
        `Requires ${evaluated.transferCount} transfers, exceeding minimal platform-change preference.`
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

  const sortedNearbyAlternatives = sortNearbyAlternativesByPreference(
    nearbyAlternatives,
    preference
  );

  infeasible.sort((a, b) => {
    if (
      a.deadlineShortfallMinutes !== null &&
      b.deadlineShortfallMinutes !== null
    ) {
      return a.deadlineShortfallMinutes - b.deadlineShortfallMinutes;
    }
    if (a.deadlineShortfallMinutes !== null) return -1;
    if (b.deadlineShortfallMinutes !== null) return 1;
    return computeBalancedScore(a) - computeBalancedScore(b);
  });

  if (feasible.length > 0) {
    const sortedRoutes = sortRoutesByPreference(feasible, preference);
    const objectiveWinners = assignMultiObjectiveWinners(sortedRoutes);
    return {
      status: "matched",
      originHub,
      destinationHub,
      unrecognizedInputs: [],
      passengers,
      departureDateISO: safeDepartureDateISO,
      resolvedDeadlineSummary: resolvedDeadline?.summaryLabel ?? null,
      routes: sortedRoutes,
      objectiveWinners,
      nearbyAlternatives: sortedNearbyAlternatives,
      infeasibleRoutes: infeasible,
    };
  }

  if (sortedNearbyAlternatives.length > 0 && infeasible.length === 0) {
    return {
      status: "nearby_alternatives_only",
      originHub,
      destinationHub,
      unrecognizedInputs: [],
      passengers,
      departureDateISO: safeDepartureDateISO,
      resolvedDeadlineSummary: resolvedDeadline?.summaryLabel ?? null,
      routes: [],
      nearbyAlternatives: sortedNearbyAlternatives,
      infeasibleRoutes: [],
      coverageMessage: `No sample services depart directly from ${originHub.name} to ${destinationHub.name}. Nearby terminal connections in ${originHub.city}/${destinationHub.city} are listed separately below with connecting ride time and cost.`,
    };
  }

  return {
    status: "no_feasible_route",
    originHub,
    destinationHub,
    unrecognizedInputs: [],
    passengers,
    departureDateISO: safeDepartureDateISO,
    resolvedDeadlineSummary: resolvedDeadline?.summaryLabel ?? null,
    routes: [],
    nearbyAlternatives: sortedNearbyAlternatives,
    infeasibleRoutes: infeasible,
    coverageMessage: buildNoFeasibleMessage({
      infeasible,
      resolvedDeadlineSummary: resolvedDeadline?.summaryLabel ?? null,
      viaStop: normalizedVia,
      modeFilter,
    }),
  };
}

function doesRouteMatchLocationDirectly(
  routeLocationIds: string[] | undefined,
  selectedHub: StationHub
): boolean {
  // City-level searches intentionally cover all stations, airports, and bus terminals in that city
  if (selectedHub.category === "city") {
    return true;
  }
  if (!routeLocationIds || routeLocationIds.length === 0) {
    return false;
  }
  return routeLocationIds.includes(selectedHub.id);
}

function findBestTerminalConnector(params: {
  selectedHub: StationHub;
  routeTerminalIds: string[];
  direction: "origin_access" | "destination_egress";
  passengers: number;
}): ConnectingTerminalTransfer | null {
  const { selectedHub, routeTerminalIds, direction, passengers } = params;
  if (!selectedHub.nearbyConnectors || routeTerminalIds.length === 0) {
    return null;
  }

  const matchingConnectors = selectedHub.nearbyConnectors.filter((conn) =>
    routeTerminalIds.includes(conn.targetLocationId)
  );
  if (matchingConnectors.length === 0) return null;

  matchingConnectors.sort(
    (a, b) => a.durationMinutes - b.durationMinutes || a.estimatedFareINR - b.estimatedFareINR
  );
  const best: NearbyTerminalConnector = matchingConnectors[0]!;
  const groupCostINR =
    best.pricingModel === "per_vehicle"
      ? Math.ceil(passengers / (best.vehicleCapacity ?? 3)) *
        best.estimatedFareINR
      : passengers * best.estimatedFareINR;

  if (direction === "origin_access") {
    return {
      direction,
      fromLocationId: selectedHub.id,
      fromName: selectedHub.name,
      fromCode: selectedHub.code,
      toLocationId: best.targetLocationId,
      toName: best.targetName,
      toCode: best.targetCode,
      mode: best.mode,
      durationMinutes: best.durationMinutes,
      distanceKm: best.distanceKm,
      groupCostINR,
      summary: best.summary,
    };
  }

  return {
    direction,
    fromLocationId: best.targetLocationId,
    fromName: best.targetName,
    fromCode: best.targetCode,
    toLocationId: selectedHub.id,
    toName: selectedHub.name,
    toCode: selectedHub.code,
    mode: best.mode,
    durationMinutes: best.durationMinutes,
    distanceKm: best.distanceKm,
    groupCostINR,
    summary: `Connect from ${best.targetName} to ${selectedHub.name} (${best.durationMinutes}m, ${best.distanceKm} km)`,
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

  const computedTotalDurationMinutes = Math.max(
    0,
    finalArrivalOffsetMinutes - firstDepartureOffsetMinutes
  );
  const computedTotalDistanceKm = route.legs.reduce(
    (sum, leg) => sum + leg.distanceKm,
    0
  );
  const transitLegsCount = route.legs.filter((l) => !l.isPersonalBlock).length;
  const computedTransferCount = Math.max(0, transitLegsCount - 1);

  let computedMinTransferMargin = 0;
  if (legSchedules.length > 1) {
    let minGap = Number.POSITIVE_INFINITY;
    for (let idx = 1; idx < legSchedules.length; idx += 1) {
      const gap =
        legSchedules[idx]!.departureOffsetMinutes -
        legSchedules[idx - 1]!.arrivalOffsetMinutes;
      if (gap < minGap) {
        minGap = gap;
      }
    }
    computedMinTransferMargin = Number.isFinite(minGap)
      ? Math.max(0, minGap)
      : 0;
  }

  const singlePaxCostINR = route.legs.reduce(
    (sum, leg) => sum + calculateLegGroupFare(leg, 1).groupLegFareINR,
    0
  );

  const computedEmissionsKgCo2 =
    typeof route.estimatedEmissionsKgCo2 === "number"
      ? route.estimatedEmissionsKgCo2
      : calculateRouteEmissionsKgCo2(route.legs);

  const transferInstructions: string[] = [];
  for (let idx = 1; idx < legSchedules.length; idx += 1) {
    const prev = legSchedules[idx - 1]!;
    const next = legSchedules[idx]!;
    const waitMin = next.departureOffsetMinutes - prev.arrivalOffsetMinutes;
    if (next.leg.mode === "flight") {
      transferInstructions.push(
        `Airport transfer at ${next.leg.fromStation} (${waitMin}m window): arrive ${prev.arrivalFormatted}, complete security & check-in before ${next.departureFormatted} departure.`
      );
    } else {
      transferInstructions.push(
        `Switch at ${next.leg.fromStation} (${waitMin}m buffer): alight ${prev.leg.operator} at ${prev.arrivalFormatted} and board ${next.leg.operator} at ${next.departureFormatted}.`
      );
    }
  }

  return {
    ...route,
    totalDurationMinutes: computedTotalDurationMinutes,
    totalDistanceKm: computedTotalDistanceKm,
    totalCostINR: singlePaxCostINR,
    transferCount: computedTransferCount,
    minimumTransferMarginMinutes: computedMinTransferMargin,
    estimatedEmissionsKgCo2: computedEmissionsKgCo2,
    passengers,
    departureDateISO,
    arrivalDateISO,
    firstDepartureOffsetMinutes,
    finalArrivalOffsetMinutes,
    finalArrivalFormatted,
    totalGroupCostINR,
    averageCostPerPassengerINR: Math.round(totalGroupCostINR / passengers),
    deadlineBufferMinutes,
    transferInstructions,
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
  const q = normalizeLocationText(viaQuery);
  if (!q) return true;

  if (
    route.intermediateHubs?.some((hub) => {
      const normHub = normalizeLocationText(hub);
      return normHub === q || normHub.includes(q);
    })
  ) {
    return true;
  }

  for (let i = 0; i < route.legs.length; i += 1) {
    const leg = route.legs[i]!;
    if (i > 0) {
      if (
        normalizeLocationText(leg.fromStation) === q ||
        leg.fromCode.toLowerCase() === q
      ) {
        return true;
      }
    }
    if (i < route.legs.length - 1) {
      if (
        normalizeLocationText(leg.toStation) === q ||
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
    return `No connected journey arrives by ${resolvedDeadlineSummary}. The earliest option arrives ${formatDurationMinutes(
      closestDeadlineMiss.deadlineShortfallMinutes
    )} after your deadline. Closest options are listed below.`;
  }

  if (viaStop) {
    return `No connected journey on this route stops at "${viaStop}" after your selected departure time. Closest options are listed below.`;
  }

  if (modeFilter !== "all") {
    return `No "${modeFilter}" option matched your selected times on this route. Other connected options are listed below.`;
  }

  return "No sample route matched all of your selected timing preferences. Closest options are listed below.";
}

const RELIABILITY_SORT_RANK: Record<ReliabilityTier, number> = {
  high: 3,
  moderate: 2,
  variable: 1,
};

export function sortRoutesByPreference(
  routes: EvaluatedCandidateRoute[],
  preference: TravelPreference | RouteObjectiveCategory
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
    case "minimum_distance":
      return copy.sort((a, b) => a.totalDistanceKm - b.totalDistanceKm);
    case "most_reliable":
      return copy.sort(
        (a, b) =>
          RELIABILITY_SORT_RANK[b.reliability] -
            RELIABILITY_SORT_RANK[a.reliability] ||
          b.minimumTransferMarginMinutes - a.minimumTransferMarginMinutes ||
          a.transferCount - b.transferCount
      );
    case "maximum_rest":
      return copy.sort(
        (a, b) =>
          b.restOpportunityMinutes - a.restOpportunityMinutes ||
          a.transferCount - b.transferCount
      );
    case "lowest_emissions":
      return copy.sort(
        (a, b) =>
          a.estimatedEmissionsKgCo2 - b.estimatedEmissionsKgCo2 ||
          a.totalDurationMinutes - b.totalDurationMinutes
      );
    case "recommended":
    case "best_overall":
    default:
      return copy.sort(
        (a, b) => computeBalancedScore(a) - computeBalancedScore(b)
      );
  }
}

function assignMultiObjectiveWinners(
  routes: EvaluatedCandidateRoute[]
): Partial<Record<RouteObjectiveCategory, string>> {
  const winners: Partial<Record<RouteObjectiveCategory, string>> = {};
  if (routes.length === 0) return winners;

  const objectives: RouteObjectiveCategory[] = [
    "recommended",
    "cheapest",
    "fastest",
    "minimum_transfers",
    "minimum_distance",
    "most_reliable",
    "maximum_rest",
    "lowest_emissions",
  ];

  for (const r of routes) {
    r.winningObjectives = [];
  }

  for (const obj of objectives) {
    const top = sortRoutesByPreference(routes, obj)[0];
    if (top) {
      winners[obj] = top.id;
      if (!top.winningObjectives?.includes(obj)) {
        top.winningObjectives = [...(top.winningObjectives ?? []), obj];
      }
    }
  }

  return winners;
}

function computeMaxTransferWaitMinutes(route: EvaluatedCandidateRoute): number {
  if (route.legSchedules.length < 2) return 0;
  let maxWait = 0;
  for (let i = 1; i < route.legSchedules.length; i += 1) {
    const gap = Math.max(
      0,
      route.legSchedules[i]!.departureOffsetMinutes -
        route.legSchedules[i - 1]!.arrivalOffsetMinutes
    );
    if (gap > maxWait) maxWait = gap;
  }
  return maxWait;
}

function computeBalancedScore(route: EvaluatedCandidateRoute): number {
  const reliabilityBonus =
    route.reliability === "high" ? -60 : route.reliability === "moderate" ? 0 : 75;
  const maxWait = computeMaxTransferWaitMinutes(route);
  // Penalize impractical layovers (> 3 hours) so concise transfers & direct routes rank ahead
  const longWaitPenalty = maxWait > 180 ? (maxWait - 180) * 0.45 : 0;
  return (
    route.totalDurationMinutes * 0.55 +
    route.averageCostPerPassengerINR * 0.08 +
    route.transferCount * 45 +
    reliabilityBonus +
    longWaitPenalty
  );
}

function sortNearbyAlternativesByPreference(
  alternatives: NearbyStationRouteAlternative[],
  preference: TravelPreference | RouteObjectiveCategory
): NearbyStationRouteAlternative[] {
  const copy = [...alternatives];
  switch (preference) {
    case "cheapest":
      return copy.sort(
        (a, b) =>
          a.adjustedTotalGroupCostINR - b.adjustedTotalGroupCostINR ||
          a.adjustedTotalDurationMinutes - b.adjustedTotalDurationMinutes
      );
    case "fastest":
      return copy.sort(
        (a, b) =>
          a.adjustedTotalDurationMinutes - b.adjustedTotalDurationMinutes ||
          a.adjustedTotalGroupCostINR - b.adjustedTotalGroupCostINR
      );
    case "minimum_transfers":
      return copy.sort(
        (a, b) =>
          a.adjustedTransferCount - b.adjustedTransferCount ||
          a.adjustedTotalDurationMinutes - b.adjustedTotalDurationMinutes
      );
    case "shortest_distance":
      return copy.sort(
        (a, b) =>
          a.adjustedTotalDistanceKm - b.adjustedTotalDistanceKm ||
          a.adjustedTotalDurationMinutes - b.adjustedTotalDurationMinutes
      );
    case "maximum_rest":
      return copy.sort(
        (a, b) =>
          b.route.restOpportunityMinutes - a.route.restOpportunityMinutes ||
          a.adjustedTransferCount - b.adjustedTransferCount
      );
    case "best_overall":
    default:
      return copy.sort((a, b) => {
        const scoreA =
          a.adjustedTotalDurationMinutes * 0.55 +
          (a.adjustedTotalGroupCostINR / Math.max(1, a.route.passengers)) * 0.08 +
          a.adjustedTransferCount * 45;
        const scoreB =
          b.adjustedTotalDurationMinutes * 0.55 +
          (b.adjustedTotalGroupCostINR / Math.max(1, b.route.passengers)) * 0.08 +
          b.adjustedTransferCount * 45;
        return scoreA - scoreB;
      });
  }
}

/**
 * Synthesizes 2-hop interconnected journeys across intermediate hub cities when no direct
 * corridor exists in the catalog (e.g. Nashik -> Delhi via Mumbai, Nashik -> Pune via Mumbai).
 * Enforces >= 25m transfer cushions (90m before flights), inserts cross-terminal surface
 * connectors from `DEMO_STATIONS` when hub terminals differ, and calculates exact rest windows.
 */
function synthesizeMultiHopCorridorRoutes(params: {
  stations: StationHub[];
  catalog: CandidateRoute[];
  originCity: string;
  destinationCity: string;
}): CandidateRoute[] {
  const { stations, catalog, originCity, destinationCity } = params;
  const fromLower = originCity.toLowerCase();
  const toLower = destinationCity.toLowerCase();

  const firstHopRoutes = catalog.filter(
    (r) =>
      r.originCity.toLowerCase() === fromLower &&
      r.destinationCity.toLowerCase() !== toLower
  );

  const synthesized: CandidateRoute[] = [];

  for (const hop1 of firstHopRoutes) {
    const hubCity = hop1.destinationCity;
    const secondHopRoutes = catalog.filter(
      (r) =>
        r.originCity.toLowerCase() === hubCity.toLowerCase() &&
        r.destinationCity.toLowerCase() === toLower
    );

    for (const hop2 of secondHopRoutes) {
      const hop1Eval = evaluateRouteScheduleAndFares({
        route: hop1,
        departureDateISO: DEFAULT_DEMO_DATE_ISO,
        passengers: 1,
        deadlineOffsetMinutes: null,
      });

      const hop1EndIds = hop1.destinationLocationIds ?? [];
      const hop2StartIds = hop2.originLocationIds ?? [];
      const sharesTerminal = hop1EndIds.some((id) => hop2StartIds.includes(id));

      let bridgeLeg: JourneyLeg | null = null;
      if (!sharesTerminal && hop1EndIds.length > 0 && hop2StartIds.length > 0) {
        for (const endId of hop1EndIds) {
          const endStation = stations.find((s) => s.id === endId);
          if (!endStation?.nearbyConnectors) continue;
          const matchingConn = endStation.nearbyConnectors.find((c) =>
            hop2StartIds.includes(c.targetLocationId)
          );
          if (!matchingConn) continue;

          const bridgeDepMin = hop1Eval.finalArrivalOffsetMinutes + 10;
          const bridgeArrMin = bridgeDepMin + matchingConn.durationMinutes;
          bridgeLeg = {
            id: `synth-bridge-${hop1.id}-${hop2.id}`,
            mode: matchingConn.mode,
            operator: "Inter-Terminal Hub Link (Estimated)",
            fromStation: endStation.name,
            fromCode: endStation.code,
            toStation: matchingConn.targetName,
            toCode: matchingConn.targetCode,
            departureTime24: toClock24(bridgeDepMin),
            departureDayOffset: Math.floor(bridgeDepMin / 1440),
            arrivalTime24: toClock24(bridgeArrMin),
            arrivalDayOffset: Math.floor(bridgeArrMin / 1440),
            durationMinutes: matchingConn.durationMinutes,
            distanceKm: matchingConn.distanceKm,
            estimatedFareINR: matchingConn.estimatedFareINR,
            pricingModel: matchingConn.pricingModel,
            vehicleCapacity: matchingConn.vehicleCapacity,
          };
          break;
        }

        // Also check reverse connector definition on hop2's start station if forward wasn't listed
        if (!bridgeLeg) {
          for (const startId of hop2StartIds) {
            const startStation = stations.find((s) => s.id === startId);
            if (!startStation?.nearbyConnectors) continue;
            const revConn = startStation.nearbyConnectors.find((c) =>
              hop1EndIds.includes(c.targetLocationId)
            );
            if (!revConn) continue;
            const endStation = stations.find((s) => s.id === revConn.targetLocationId);
            if (!endStation) continue;

            const bridgeDepMin = hop1Eval.finalArrivalOffsetMinutes + 10;
            const bridgeArrMin = bridgeDepMin + revConn.durationMinutes;
            bridgeLeg = {
              id: `synth-bridge-${hop1.id}-${hop2.id}`,
              mode: revConn.mode,
              operator: "Inter-Terminal Hub Link (Estimated)",
              fromStation: endStation.name,
              fromCode: endStation.code,
              toStation: startStation.name,
              toCode: startStation.code,
              departureTime24: toClock24(bridgeDepMin),
              departureDayOffset: Math.floor(bridgeDepMin / 1440),
              arrivalTime24: toClock24(bridgeArrMin),
              arrivalDayOffset: Math.floor(bridgeArrMin / 1440),
              durationMinutes: revConn.durationMinutes,
              distanceKm: revConn.distanceKm,
              estimatedFareINR: revConn.estimatedFareINR,
              pricingModel: revConn.pricingModel,
              vehicleCapacity: revConn.vehicleCapacity,
            };
            break;
          }
        }

        if (!bridgeLeg) {
          continue;
        }
      }

      const readyAtHubMin = bridgeLeg
        ? parseClockToMinutes(
            bridgeLeg.arrivalTime24,
            bridgeLeg.arrivalDayOffset ?? 0
          )
        : hop1Eval.finalArrivalOffsetMinutes;

      const hop2FirstLeg = hop2.legs[0];
      if (!hop2FirstLeg) continue;

      const requiredHubCushion = hop2FirstLeg.mode === "flight" ? 75 : 25;
      let hop2DepMin = parseClockToMinutes(
        hop2FirstLeg.departureTime24,
        hop2FirstLeg.departureDayOffset ?? 0
      );
      while (hop2DepMin < readyAtHubMin + requiredHubCushion) {
        hop2DepMin += 1440;
      }

      const waitAtHubMinutes = hop2DepMin - readyAtHubMin;
      // Reject unreasonable layovers > 14 hours
      if (waitAtHubMinutes > 840) {
        continue;
      }

      const dayShiftForHop2 =
        Math.floor(hop2DepMin / 1440) - (hop2FirstLeg.departureDayOffset ?? 0);
      const shiftedHop2Legs: JourneyLeg[] = hop2.legs.map((l) => ({
        ...l,
        id: `synth-${hop1.id}-${l.id}`,
        departureDayOffset: (l.departureDayOffset ?? 0) + dayShiftForHop2,
        arrivalDayOffset: (l.arrivalDayOffset ?? 0) + dayShiftForHop2,
      }));

      const combinedLegs: JourneyLeg[] = [
        ...hop1.legs.map((l) => ({ ...l, id: `synth-${hop2.id}-${l.id}` })),
        ...(bridgeLeg ? [bridgeLeg] : []),
        ...shiftedHop2Legs,
      ];

      const filterSet = new Set<SearchModeFilter>([
        "all",
        ...hop1.primaryFilterCategory,
        ...hop2.primaryFilterCategory,
      ]);

      const modeLabels = Array.from(
        new Set([hop1.modeCombinationLabel, hop2.modeCombinationLabel])
      ).join(" + ");

      const candidateDraft: CandidateRoute = {
        id: `multihop-${hop1.id}-via-${hubCity.toLowerCase()}-${hop2.id}`,
        originCity,
        destinationCity,
        originLocationIds: hop1.originLocationIds,
        destinationLocationIds: hop2.destinationLocationIds,
        viaSummary: `No Direct Route — Connected via ${hubCity} (${waitAtHubMinutes}m hub buffer)`,
        intermediateHubs: Array.from(
          new Set([
            hubCity,
            ...(hop1.intermediateHubs ?? []),
            ...(hop2.intermediateHubs ?? []),
          ])
        ),
        isDirectAvailable: false,
        modeCombinationLabel: modeLabels,
        primaryFilterCategory: Array.from(filterSet),
        legs: combinedLegs,
        totalDurationMinutes: 0,
        totalCostINR: 0,
        totalDistanceKm: 0,
        transferCount: 0,
        minimumTransferMarginMinutes: 0,
        restOpportunityMinutes: estimateRestOpportunityFromLegs(combinedLegs),
        reliability:
          hop1.reliability === "high" && hop2.reliability === "high"
            ? "high"
            : "moderate",
        reliabilityReason: `Multi-hop connection via ${hubCity} with ${waitAtHubMinutes}m transfer margin between services.`,
        recommendedFor: ["best_overall"],
        recommendedBadge: `Multi-Hop via ${hubCity}`,
        isIllustrativeDemo: true,
      };

      const normalizedCandidate = evaluateRouteScheduleAndFares({
        route: candidateDraft,
        departureDateISO: DEFAULT_DEMO_DATE_ISO,
        passengers: 1,
        deadlineOffsetMinutes: null,
      });

      synthesized.push({
        ...candidateDraft,
        totalDurationMinutes: normalizedCandidate.totalDurationMinutes,
        totalCostINR: normalizedCandidate.totalCostINR,
        totalDistanceKm: normalizedCandidate.totalDistanceKm,
        transferCount: normalizedCandidate.transferCount,
        minimumTransferMarginMinutes:
          normalizedCandidate.minimumTransferMarginMinutes,
      });
    }
  }

  return synthesized;
}

function toClock24(totalMinutes: number): string {
  const wrapped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const hh = String(Math.floor(wrapped / 60)).padStart(2, "0");
  const mm = String(wrapped % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function estimateRestOpportunityFromLegs(legs: JourneyLeg[]): number {
  let rest = 0;
  for (const leg of legs) {
    if (leg.isPersonalBlock) {
      rest += leg.durationMinutes;
    } else if (
      (leg.mode === "indian_railways" || leg.mode === "bus_private") &&
      leg.durationMinutes >= 180
    ) {
      rest += Math.round(leg.durationMinutes * 0.55);
    } else if (leg.durationMinutes >= 90) {
      rest += Math.round(leg.durationMinutes * 0.35);
    }
  }
  return rest;
}
