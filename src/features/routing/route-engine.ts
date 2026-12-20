import { parseClockToMinutes } from "@/lib/utils";
import type {
  CandidateRoute,
  SearchModeFilter,
  StationHub,
  TravelPreference,
} from "@/types/journey";

export interface RouteSearchEvaluation {
  status: "matched" | "unsupported_coverage" | "no_matching_filter";
  originHub: StationHub | null;
  destinationHub: StationHub | null;
  routes: CandidateRoute[];
  coverageMessage?: string;
}

/**
 * Matches user origin/destination input against supported Phase 1 demo hubs,
 * filters by selected transport mode and optional arrival deadline, and ranks
 * candidate multi-hop itineraries according to traveller preference.
 *
 * Never fabricates live routes for unsupported cities.
 */
export function searchAndRankDemoRoutes(params: {
  stations: StationHub[];
  catalog: CandidateRoute[];
  fromInput: string;
  toInput: string;
  modeFilter: SearchModeFilter;
  preference: TravelPreference;
  arrivalDeadline24?: string;
}): RouteSearchEvaluation {
  const {
    stations,
    catalog,
    fromInput,
    toInput,
    modeFilter,
    preference,
    arrivalDeadline24,
  } = params;

  const originHub = resolveStationHub(stations, fromInput);
  const destinationHub = resolveStationHub(stations, toInput);

  if (!originHub || !destinationHub || !originHub.isDemoSupported || !destinationHub.isDemoSupported) {
    return {
      status: "unsupported_coverage",
      originHub,
      destinationHub,
      routes: [],
      coverageMessage:
        "Live provider coverage for this city pair is pending Phase 2 authorized transit integration. Try demonstrated corridors such as Pune → Delhi, IIT Bombay / Mumbai → Pune, Nashik → Bengaluru, or Pune → Goa.",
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
      routes: [],
      coverageMessage: `Demonstration schedules between ${originHub.city} and ${destinationHub.city} are not preloaded in the local Phase 1 dataset. Authorized live route aggregation is scheduled for Phase 2. Try Pune → Delhi, Mumbai → Pune, or Pune → Goa.`,
    };
  }

  let filtered = corridorMatches.filter((route) =>
    modeFilter === "all" ? true : route.primaryFilterCategory.includes(modeFilter)
  );

  if (arrivalDeadline24 && /^([01]\d|2[0-3]):([0-5]\d)$/.test(arrivalDeadline24)) {
    const deadlineMinutes = parseClockToMinutes(arrivalDeadline24, 0);
    const matchingDeadline = filtered.filter((route) => {
      const lastLeg = route.legs[route.legs.length - 1];
      if (!lastLeg) return true;
      // Compare arrival time-of-day on target morning/day
      const arrivalInDay = parseClockToMinutes(lastLeg.arrivalTime24, 0);
      return arrivalInDay <= deadlineMinutes;
    });

    if (matchingDeadline.length > 0) {
      filtered = matchingDeadline;
    }
  }

  if (filtered.length === 0) {
    return {
      status: "no_matching_filter",
      originHub,
      destinationHub,
      routes: sortRoutesByPreference(corridorMatches, preference),
      coverageMessage:
        "No single-category route matched that mode filter on this corridor, so interconnected multimodal options are shown below.",
    };
  }

  return {
    status: "matched",
    originHub,
    destinationHub,
    routes: sortRoutesByPreference(filtered, preference),
  };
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
  routes: CandidateRoute[],
  preference: TravelPreference
): CandidateRoute[] {
  const copy = [...routes];

  switch (preference) {
    case "cheapest":
      return copy.sort((a, b) => a.totalCostINR - b.totalCostINR);
    case "fastest":
      return copy.sort((a, b) => a.totalDurationMinutes - b.totalDurationMinutes);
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
      return copy.sort((a, b) => {
        const scoreA = computeBalancedScore(a);
        const scoreB = computeBalancedScore(b);
        return scoreA - scoreB;
      });
  }
}

function computeBalancedScore(route: CandidateRoute): number {
  const reliabilityBonus =
    route.reliability === "high" ? -60 : route.reliability === "moderate" ? 0 : 75;
  return (
    route.totalDurationMinutes * 0.55 +
    route.totalCostINR * 0.08 +
    route.transferCount * 45 +
    reliabilityBonus
  );
}
