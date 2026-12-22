import { parseClockToMinutes } from "@/lib/utils";
import type { AccessibilityPreferences } from "@/types/account";
import type {
  CandidateRoute,
  JourneyLeg,
  ReliabilityTier,
  RouteObjectiveCategory,
  SearchModeFilter,
  StationHub,
  TransportMode,
  TravelPreference,
} from "@/types/journey";

export const OBJECTIVE_CATEGORY_LABELS: Record<RouteObjectiveCategory, string> =
  {
    recommended: "Recommended",
    cheapest: "Cheapest",
    fastest: "Fastest",
    minimum_transfers: "Minimum transfers",
    minimum_distance: "Minimum distance",
    most_reliable: "Most reliable",
    maximum_rest: "Maximum rest time",
    lowest_emissions: "Lowest estimated carbon emissions",
  };

/**
 * Per-passenger-km carbon emission factors (kg CO2e / pkm) grounded in Indian & IPCC
 * electrified rail / metro / coach / aviation orders of magnitude.
 */
const MODE_EMISSIONS_KG_PER_PKM: Record<TransportMode, number> = {
  walking: 0,
  metro: 0.014,
  mumbai_local: 0.016,
  indian_railways: 0.021,
  bus_govt: 0.027,
  bus_private: 0.031,
  shared_cab: 0.055,
  auto_rickshaw: 0.068,
  taxi: 0.125,
  personal_vehicle: 0.14,
  flight: 0.135,
};

export function calculateLegEmissionsKgCo2(leg: JourneyLeg): number {
  const base = leg.distanceKm * (MODE_EMISSIONS_KG_PER_PKM[leg.mode] ?? 0.05);
  const takeoffLandingOverhead = leg.mode === "flight" ? 16 : 0;
  return Math.round((base + takeoffLandingOverhead) * 10) / 10;
}

export function calculateRouteEmissionsKgCo2(legs: JourneyLeg[]): number {
  const sum = legs.reduce((acc, l) => acc + calculateLegEmissionsKgCo2(l), 0);
  return Math.max(0, Math.round(sum * 10) / 10);
}

export type GraphEdgeScheduleKind =
  | "fixed_timetable"
  | "frequency_headway"
  | "on_demand";

export interface MultimodalGraphEdge {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  mode: TransportMode;
  operator: string;
  serviceCode?: string;
  scheduleKind: GraphEdgeScheduleKind;
  /** Daily departure times ("HH:mm") when scheduleKind === "fixed_timetable" */
  departures24?: string[];
  /** Service interval in minutes when scheduleKind === "frequency_headway" */
  headwayMinutes?: number;
  /** Operating window start ("HH:mm") for headway edges */
  operatingStart24?: string;
  /** Operating window end ("HH:mm", may exceed 24:00 via < start wrap) for headway edges */
  operatingEnd24?: string;
  durationMinutes: number;
  distanceKm: number;
  fareINR: number;
  pricingModel: "per_passenger" | "per_vehicle";
  vehicleCapacity?: number;
  stepFreeAccessible: boolean;
  reliabilityScore: number; // 0.0 - 1.0
  operatingDaysOfWeek?: number[];
}

interface GraphNode {
  id: string;
  code: string;
  name: string;
  city: string;
  latitude: number;
  longitude: number;
  isTerminal: boolean;
}

const CURATED_INTERCITY_AND_FEEDER_EDGES: MultimodalGraphEdge[] = [
  // --- WALKING PEDESTRIAN TRANSFERS (0 fare, 0 emissions, <= 1.2 km) ---
  {
    id: "walk-pune-jn-metro",
    fromNodeId: "rail-pune-jn",
    toNodeId: "metro-pune-civil-court",
    mode: "walking",
    operator: "Pedestrian Skywalk / Footpath",
    scheduleKind: "on_demand",
    durationMinutes: 18,
    distanceKm: 1.4,
    fareINR: 0,
    pricingModel: "per_passenger",
    stepFreeAccessible: true,
    reliabilityScore: 0.98,
  },
  {
    id: "walk-shivajinagar-civil-court",
    fromNodeId: "rail-pune-shivajinagar",
    toNodeId: "metro-pune-civil-court",
    mode: "walking",
    operator: "Station Pedestrian Walkway",
    scheduleKind: "on_demand",
    durationMinutes: 6,
    distanceKm: 0.45,
    fareINR: 0,
    pricingModel: "per_passenger",
    stepFreeAccessible: true,
    reliabilityScore: 0.99,
  },
  {
    id: "walk-kln-office-pune",
    fromNodeId: "metro-pune-kln",
    toNodeId: "loc-pune-viman-nagar",
    mode: "walking",
    operator: "Pedestrian Avenue Walk",
    scheduleKind: "on_demand",
    durationMinutes: 24,
    distanceKm: 1.9,
    fareINR: 0,
    pricingModel: "per_passenger",
    stepFreeAccessible: false,
    reliabilityScore: 0.96,
  },
  {
    id: "walk-powai-kanjurmarg",
    fromNodeId: "loc-mumbai-iitb",
    toNodeId: "rail-mumbai-kjmg",
    mode: "walking",
    operator: "JVLR Sidewalk Walk",
    scheduleKind: "on_demand",
    durationMinutes: 28,
    distanceKm: 2.1,
    fareINR: 0,
    pricingModel: "per_passenger",
    stepFreeAccessible: false,
    reliabilityScore: 0.95,
  },

  // --- SUBURBAN LOCAL TRAINS & URBAN METRO (FREQUENCY HEADWAY) ---
  {
    id: "local-kjmg-thane",
    fromNodeId: "rail-mumbai-kjmg",
    toNodeId: "interchange-thane",
    mode: "mumbai_local",
    operator: "Central Suburban Railway (Demo)",
    scheduleKind: "frequency_headway",
    headwayMinutes: 12,
    operatingStart24: "04:30",
    operatingEnd24: "00:45",
    durationMinutes: 16,
    distanceKm: 9,
    fareINR: 15,
    pricingModel: "per_passenger",
    stepFreeAccessible: false,
    reliabilityScore: 0.91,
  },
  {
    id: "local-thane-kalyan",
    fromNodeId: "interchange-thane",
    toNodeId: "interchange-kalyan",
    mode: "mumbai_local",
    operator: "Central Suburban Fast Local (Demo)",
    scheduleKind: "frequency_headway",
    headwayMinutes: 12,
    operatingStart24: "04:40",
    operatingEnd24: "00:40",
    durationMinutes: 22,
    distanceKm: 20,
    fareINR: 15,
    pricingModel: "per_passenger",
    stepFreeAccessible: false,
    reliabilityScore: 0.9,
  },
  {
    id: "local-kalyan-thane",
    fromNodeId: "interchange-kalyan",
    toNodeId: "interchange-thane",
    mode: "mumbai_local",
    operator: "Central Suburban Fast Local (Demo)",
    scheduleKind: "frequency_headway",
    headwayMinutes: 12,
    operatingStart24: "04:40",
    operatingEnd24: "00:40",
    durationMinutes: 22,
    distanceKm: 20,
    fareINR: 15,
    pricingModel: "per_passenger",
    stepFreeAccessible: false,
    reliabilityScore: 0.9,
  },
  {
    id: "local-thane-dadar",
    fromNodeId: "interchange-thane",
    toNodeId: "bus-mumbai-dadar",
    mode: "mumbai_local",
    operator: "Central Suburban Fast Local (Demo)",
    scheduleKind: "frequency_headway",
    headwayMinutes: 10,
    operatingStart24: "04:45",
    operatingEnd24: "00:50",
    durationMinutes: 28,
    distanceKm: 24,
    fareINR: 15,
    pricingModel: "per_passenger",
    stepFreeAccessible: false,
    reliabilityScore: 0.91,
  },
  {
    id: "local-dadar-mmct",
    fromNodeId: "bus-mumbai-dadar",
    toNodeId: "rail-mumbai-mmct",
    mode: "mumbai_local",
    operator: "Western Suburban Local (Demo)",
    scheduleKind: "frequency_headway",
    headwayMinutes: 8,
    operatingStart24: "04:45",
    operatingEnd24: "00:55",
    durationMinutes: 12,
    distanceKm: 6,
    fareINR: 10,
    pricingModel: "per_passenger",
    stepFreeAccessible: true,
    reliabilityScore: 0.93,
  },
  {
    id: "metro-thane-bom",
    fromNodeId: "interchange-thane",
    toNodeId: "air-mumbai-bom",
    mode: "metro",
    operator: "Suburban + Mumbai Metro Line 1/3 Link (Demo)",
    scheduleKind: "frequency_headway",
    headwayMinutes: 10,
    operatingStart24: "05:50",
    operatingEnd24: "23:15",
    durationMinutes: 46,
    distanceKm: 21,
    fareINR: 85,
    pricingModel: "per_passenger",
    stepFreeAccessible: true,
    reliabilityScore: 0.95,
  },
  {
    id: "metro-pune-jn-kln",
    fromNodeId: "rail-pune-jn",
    toNodeId: "metro-pune-kln",
    mode: "metro",
    operator: "Pune Metro Aqua Line (Demo)",
    scheduleKind: "frequency_headway",
    headwayMinutes: 12,
    operatingStart24: "06:00",
    operatingEnd24: "22:30",
    durationMinutes: 19,
    distanceKm: 8,
    fareINR: 30,
    pricingModel: "per_passenger",
    stepFreeAccessible: true,
    reliabilityScore: 0.96,
  },
  {
    id: "metro-del-airport-ndls",
    fromNodeId: "air-delhi-del",
    toNodeId: "rail-delhi-ndls",
    mode: "metro",
    operator: "Delhi Airport Express Metro (Demo)",
    scheduleKind: "frequency_headway",
    headwayMinutes: 10,
    operatingStart24: "05:00",
    operatingEnd24: "23:30",
    durationMinutes: 22,
    distanceKm: 19,
    fareINR: 60,
    pricingModel: "per_passenger",
    stepFreeAccessible: true,
    reliabilityScore: 0.97,
  },
  {
    id: "citybus-pune-jn-airport",
    fromNodeId: "rail-pune-jn",
    toNodeId: "air-pune-pnq",
    mode: "bus_govt",
    operator: "PMPML Airport Electric Feeder (Demo)",
    scheduleKind: "frequency_headway",
    headwayMinutes: 30,
    operatingStart24: "05:30",
    operatingEnd24: "23:00",
    durationMinutes: 38,
    distanceKm: 10.5,
    fareINR: 65,
    pricingModel: "per_passenger",
    stepFreeAccessible: true,
    reliabilityScore: 0.86,
  },
  {
    id: "citybus-blr-airport-sbc",
    fromNodeId: "air-bengaluru-blr",
    toNodeId: "rail-bengaluru-sbc",
    mode: "bus_govt",
    operator: "BMTC Vayu Vajra AC Coach (Demo)",
    scheduleKind: "frequency_headway",
    headwayMinutes: 25,
    operatingStart24: "04:30",
    operatingEnd24: "23:45",
    durationMinutes: 65,
    distanceKm: 35,
    fareINR: 260,
    pricingModel: "per_passenger",
    stepFreeAccessible: true,
    reliabilityScore: 0.88,
  },

  // --- INTERCITY FIXED-TIMETABLE RAILWAYS, COACHES & FLIGHTS ---
  // Nashik <-> Mumbai / Pune
  {
    id: "rail-nk-kyn-morning",
    fromNodeId: "rail-nashik-nk",
    toNodeId: "interchange-kalyan",
    mode: "indian_railways",
    operator: "Kasara Intercity Express (Demo)",
    serviceCode: "IC-12110",
    scheduleKind: "fixed_timetable",
    departures24: ["06:40", "11:15", "16:20"],
    durationMinutes: 155,
    distanceKm: 135,
    fareINR: 245,
    pricingModel: "per_passenger",
    stepFreeAccessible: true,
    reliabilityScore: 0.9,
  },
  {
    id: "rail-nk-tna-express",
    fromNodeId: "rail-nashik-nk",
    toNodeId: "interchange-thane",
    mode: "indian_railways",
    operator: "Godavari Corridor Express (Demo)",
    serviceCode: "EXP-1211",
    scheduleKind: "fixed_timetable",
    departures24: ["07:10", "14:05", "19:15"],
    durationMinutes: 175,
    distanceKm: 154,
    fareINR: 295,
    pricingModel: "per_passenger",
    stepFreeAccessible: true,
    reliabilityScore: 0.91,
  },
  {
    id: "bus-nk-pune-wakad",
    fromNodeId: "bus-nashik-cbs",
    toNodeId: "bus-pune-wakad",
    mode: "bus_govt",
    operator: "MSRTC E-Shivai Intercity (Demo)",
    serviceCode: "ES-402",
    scheduleKind: "fixed_timetable",
    departures24: ["07:00", "12:30", "17:00"],
    durationMinutes: 280,
    distanceKm: 212,
    fareINR: 520,
    pricingModel: "per_passenger",
    stepFreeAccessible: false,
    reliabilityScore: 0.84,
  },
  {
    id: "bus-priv-nk-mmct",
    fromNodeId: "bus-nashik-cbs",
    toNodeId: "bus-mumbai-dadar",
    mode: "bus_private",
    operator: "NH-160 AC Volvo Coach (Demo)",
    serviceCode: "NH-809",
    scheduleKind: "fixed_timetable",
    departures24: ["08:00", "13:45", "22:15"],
    durationMinutes: 230,
    distanceKm: 172,
    fareINR: 490,
    pricingModel: "per_passenger",
    stepFreeAccessible: false,
    reliabilityScore: 0.83,
  },

  // Pune <-> Mumbai / Kalyan / Thane
  {
    id: "rail-pune-kyn",
    fromNodeId: "rail-pune-jn",
    toNodeId: "interchange-kalyan",
    mode: "indian_railways",
    operator: "Deccan Ghat Express (Demo)",
    serviceCode: "EXP-1102",
    scheduleKind: "fixed_timetable",
    departures24: ["06:25", "13:15", "18:10"],
    durationMinutes: 165,
    distanceKm: 138,
    fareINR: 330,
    pricingModel: "per_passenger",
    stepFreeAccessible: true,
    reliabilityScore: 0.92,
  },
  {
    id: "rail-pune-tna",
    fromNodeId: "rail-pune-jn",
    toNodeId: "interchange-thane",
    mode: "indian_railways",
    operator: "Indrayani / Intercity Link (Demo)",
    serviceCode: "IC-22106",
    scheduleKind: "fixed_timetable",
    departures24: ["07:15", "14:25", "18:45"],
    durationMinutes: 180,
    distanceKm: 158,
    fareINR: 390,
    pricingModel: "per_passenger",
    stepFreeAccessible: true,
    reliabilityScore: 0.91,
  },
  {
    id: "rail-tna-pune",
    fromNodeId: "interchange-thane",
    toNodeId: "rail-pune-jn",
    mode: "indian_railways",
    operator: "Central Ghat Express (Demo)",
    serviceCode: "EXP-1109",
    scheduleKind: "fixed_timetable",
    departures24: ["07:10", "12:15", "17:40", "23:20"],
    durationMinutes: 190,
    distanceKm: 155,
    fareINR: 410,
    pricingModel: "per_passenger",
    stepFreeAccessible: true,
    reliabilityScore: 0.92,
  },
  {
    id: "bus-swargate-dadar",
    fromNodeId: "bus-pune-swargate",
    toNodeId: "bus-mumbai-dadar",
    mode: "bus_govt",
    operator: "MSRTC Shivneri AC (Demo)",
    serviceCode: "SHV-101",
    scheduleKind: "fixed_timetable",
    departures24: ["06:30", "09:30", "13:00", "17:30"],
    durationMinutes: 215,
    distanceKm: 156,
    fareINR: 575,
    pricingModel: "per_passenger",
    stepFreeAccessible: false,
    reliabilityScore: 0.85,
  },
  {
    id: "bus-dadar-swargate",
    fromNodeId: "bus-mumbai-dadar",
    toNodeId: "bus-pune-swargate",
    mode: "bus_govt",
    operator: "MSRTC Shivneri AC (Demo)",
    serviceCode: "SHV-202",
    scheduleKind: "fixed_timetable",
    departures24: ["06:45", "10:30", "15:00", "21:30"],
    durationMinutes: 215,
    distanceKm: 156,
    fareINR: 575,
    pricingModel: "per_passenger",
    stepFreeAccessible: false,
    reliabilityScore: 0.85,
  },

  // Mumbai / Kalyan <-> Delhi
  {
    id: "rail-kyn-ndls-superfast",
    fromNodeId: "interchange-kalyan",
    toNodeId: "rail-delhi-ndls",
    mode: "indian_railways",
    operator: "Central Trunk Superfast AC (Demo)",
    serviceCode: "SF-12137",
    scheduleKind: "fixed_timetable",
    departures24: ["11:45", "17:05", "20:35"],
    durationMinutes: 980,
    distanceKm: 1404,
    fareINR: 2390,
    pricingModel: "per_passenger",
    stepFreeAccessible: true,
    reliabilityScore: 0.93,
  },
  {
    id: "rail-mmct-ndls-rajdhani",
    fromNodeId: "rail-mumbai-mmct",
    toNodeId: "rail-delhi-ndls",
    mode: "indian_railways",
    operator: "Western Trunk Sleeper Express (Demo)",
    serviceCode: "SF-12953",
    scheduleKind: "fixed_timetable",
    departures24: ["17:10", "21:20"],
    durationMinutes: 965,
    distanceKm: 1386,
    fareINR: 2680,
    pricingModel: "per_passenger",
    stepFreeAccessible: true,
    reliabilityScore: 0.95,
  },
  {
    id: "rail-mmct-nzm-budget",
    fromNodeId: "rail-mumbai-mmct",
    toNodeId: "rail-delhi-nzm",
    mode: "indian_railways",
    operator: "Jan Sadharan / Mail Sleeper (Demo)",
    serviceCode: "ML-19019",
    scheduleKind: "fixed_timetable",
    departures24: ["13:20", "23:05"],
    durationMinutes: 1120,
    distanceKm: 1380,
    fareINR: 1380,
    pricingModel: "per_passenger",
    stepFreeAccessible: true,
    reliabilityScore: 0.86,
  },
  {
    id: "bus-priv-dadar-ndls",
    fromNodeId: "bus-mumbai-dadar",
    toNodeId: "rail-delhi-nzm",
    mode: "bus_private",
    operator: "NH-48 Multi-Axle Sleeper Coach (Demo)",
    serviceCode: "NH48-902",
    scheduleKind: "fixed_timetable",
    departures24: ["15:30"],
    durationMinutes: 1360,
    distanceKm: 1415,
    fareINR: 1850,
    pricingModel: "per_passenger",
    stepFreeAccessible: false,
    reliabilityScore: 0.78,
  },
  {
    id: "flight-bom-del",
    fromNodeId: "air-mumbai-bom",
    toNodeId: "air-delhi-del",
    mode: "flight",
    operator: "National Trunk Air (Demo)",
    serviceCode: "NA-204",
    scheduleKind: "fixed_timetable",
    departures24: ["09:45", "12:30", "15:40", "19:50"],
    durationMinutes: 130,
    distanceKm: 1148,
    fareINR: 4950,
    pricingModel: "per_passenger",
    stepFreeAccessible: true,
    reliabilityScore: 0.94,
  },

  // Pune / Mumbai <-> Bengaluru & Goa
  {
    id: "bus-priv-wakad-sbc",
    fromNodeId: "bus-pune-wakad",
    toNodeId: "rail-bengaluru-sbc",
    mode: "bus_private",
    operator: "NH-48 Overnight AC Sleeper (Demo)",
    serviceCode: "BLR-710",
    scheduleKind: "fixed_timetable",
    departures24: ["18:30", "20:45"],
    durationMinutes: 725,
    distanceKm: 844,
    fareINR: 1450,
    pricingModel: "per_passenger",
    stepFreeAccessible: false,
    reliabilityScore: 0.86,
  },
  {
    id: "rail-pune-sbc",
    fromNodeId: "rail-pune-jn",
    toNodeId: "rail-bengaluru-sbc",
    mode: "indian_railways",
    operator: "Deccan–Karnataka Express (Demo)",
    serviceCode: "EXP-11013",
    scheduleKind: "fixed_timetable",
    departures24: ["16:15", "21:05"],
    durationMinutes: 890,
    distanceKm: 892,
    fareINR: 1120,
    pricingModel: "per_passenger",
    stepFreeAccessible: true,
    reliabilityScore: 0.92,
  },
  {
    id: "flight-pnq-blr",
    fromNodeId: "air-pune-pnq",
    toNodeId: "air-bengaluru-blr",
    mode: "flight",
    operator: "Southern Air Shuttle (Demo)",
    serviceCode: "SA-312",
    scheduleKind: "fixed_timetable",
    departures24: ["08:40", "14:20", "20:10"],
    durationMinutes: 90,
    distanceKm: 735,
    fareINR: 3650,
    pricingModel: "per_passenger",
    stepFreeAccessible: true,
    reliabilityScore: 0.94,
  },
  {
    id: "flight-bom-blr",
    fromNodeId: "air-mumbai-bom",
    toNodeId: "air-bengaluru-blr",
    mode: "flight",
    operator: "Southern Air Connect (Demo)",
    serviceCode: "SA-418",
    scheduleKind: "fixed_timetable",
    departures24: ["09:30", "12:10", "17:45"],
    durationMinutes: 95,
    distanceKm: 858,
    fareINR: 4100,
    pricingModel: "per_passenger",
    stepFreeAccessible: true,
    reliabilityScore: 0.94,
  },
  {
    id: "rail-kyn-mao-konkan",
    fromNodeId: "interchange-kalyan",
    toNodeId: "rail-goa-mao",
    mode: "indian_railways",
    operator: "Konkan Coastal Express (Demo)",
    serviceCode: "KR-10111",
    scheduleKind: "fixed_timetable",
    departures24: ["11:35", "23:15"],
    durationMinutes: 590,
    distanceKm: 565,
    fareINR: 780,
    pricingModel: "per_passenger",
    stepFreeAccessible: true,
    reliabilityScore: 0.91,
  },
  {
    id: "rail-mao-kyn-konkan",
    fromNodeId: "rail-goa-mao",
    toNodeId: "interchange-kalyan",
    mode: "indian_railways",
    operator: "Konkan Coastal Northbound (Demo)",
    serviceCode: "KR-10112",
    scheduleKind: "fixed_timetable",
    departures24: ["07:05", "18:30"],
    durationMinutes: 590,
    distanceKm: 565,
    fareINR: 780,
    pricingModel: "per_passenger",
    stepFreeAccessible: true,
    reliabilityScore: 0.91,
  },
  {
    id: "bus-priv-swargate-mao",
    fromNodeId: "bus-pune-swargate",
    toNodeId: "rail-goa-mao",
    mode: "bus_private",
    operator: "Sahyadri Overnight Sleeper (Demo)",
    serviceCode: "GOA-512",
    scheduleKind: "fixed_timetable",
    departures24: ["20:30"],
    durationMinutes: 580,
    distanceKm: 452,
    fareINR: 1180,
    pricingModel: "per_passenger",
    stepFreeAccessible: false,
    reliabilityScore: 0.85,
  },
  {
    id: "rail-mao-sbc",
    fromNodeId: "rail-goa-mao",
    toNodeId: "rail-bengaluru-sbc",
    mode: "indian_railways",
    operator: "Vasco–Bengaluru Link Express (Demo)",
    serviceCode: "EXP-17310",
    scheduleKind: "fixed_timetable",
    departures24: ["15:20", "21:40"],
    durationMinutes: 740,
    distanceKm: 618,
    fareINR: 890,
    pricingModel: "per_passenger",
    stepFreeAccessible: true,
    reliabilityScore: 0.89,
  },
  {
    id: "flight-blr-del",
    fromNodeId: "air-bengaluru-blr",
    toNodeId: "air-delhi-del",
    mode: "flight",
    operator: "National Trunk Air (Demo)",
    serviceCode: "NA-808",
    scheduleKind: "fixed_timetable",
    departures24: ["07:15", "13:30", "19:00"],
    durationMinutes: 165,
    distanceKm: 1740,
    fareINR: 5850,
    pricingModel: "per_passenger",
    stepFreeAccessible: true,
    reliabilityScore: 0.94,
  },
];

function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function toClock24(offsetMinutes: number): string {
  const wrapped = ((Math.round(offsetMinutes) % 1440) + 1440) % 1440;
  const hh = String(Math.floor(wrapped / 60)).padStart(2, "0");
  const mm = String(wrapped % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

function buildGraphFromStations(stations: StationHub[]): {
  nodes: Map<string, GraphNode>;
  adjacency: Map<string, MultimodalGraphEdge[]>;
} {
  const nodes = new Map<string, GraphNode>();
  const adjacency = new Map<string, MultimodalGraphEdge[]>();

  for (const s of stations) {
    if (!s.isDemoSupported || s.category === "city") continue;
    if (typeof s.latitude !== "number" || typeof s.longitude !== "number") {
      continue;
    }
    nodes.set(s.id, {
      id: s.id,
      code: s.code,
      name: s.name,
      city: s.city,
      latitude: s.latitude,
      longitude: s.longitude,
      isTerminal:
        s.category === "railway_station" ||
        s.category === "airport" ||
        s.category === "bus_terminal" ||
        s.category === "interchange" ||
        s.category === "metro_station",
    });
    adjacency.set(s.id, []);
  }

  const addEdge = (edge: MultimodalGraphEdge) => {
    if (!nodes.has(edge.fromNodeId) || !nodes.has(edge.toNodeId)) return;
    const list = adjacency.get(edge.fromNodeId);
    if (!list) return;
    if (list.some((existing) => existing.id === edge.id)) return;
    list.push(edge);
  };

  // 1. Add station nearbyConnectors (bidirectional if reverse missing)
  for (const s of stations) {
    if (!nodes.has(s.id) || !s.nearbyConnectors) continue;
    for (const conn of s.nearbyConnectors) {
      if (!nodes.has(conn.targetLocationId)) continue;
      addEdge({
        id: `conn-${s.id}-to-${conn.targetLocationId}-${conn.mode}`,
        fromNodeId: s.id,
        toNodeId: conn.targetLocationId,
        mode: conn.mode,
        operator:
          conn.mode === "metro"
            ? "Urban Metro Connector"
            : conn.mode === "mumbai_local"
              ? "Suburban Rail Link"
              : conn.mode === "bus_govt"
                ? "City Transit Coach"
                : conn.mode === "auto_rickshaw"
                  ? "Prepaid Auto Connector"
                  : "City Hub Cab",
        scheduleKind:
          conn.mode === "metro" ||
          conn.mode === "mumbai_local" ||
          conn.mode === "bus_govt"
            ? "frequency_headway"
            : "on_demand",
        headwayMinutes:
          conn.mode === "metro" || conn.mode === "mumbai_local" ? 10 : 20,
        operatingStart24: "05:00",
        operatingEnd24: "23:45",
        durationMinutes: conn.durationMinutes,
        distanceKm: conn.distanceKm,
        fareINR: conn.estimatedFareINR,
        pricingModel: conn.pricingModel,
        vehicleCapacity: conn.vehicleCapacity,
        stepFreeAccessible: conn.mode !== "mumbai_local",
        reliabilityScore:
          conn.mode === "metro" ? 0.96 : conn.mode === "mumbai_local" ? 0.91 : 0.88,
      });

      // Add symmetric reverse connector for local access/egress reachability
      addEdge({
        id: `conn-rev-${conn.targetLocationId}-to-${s.id}-${conn.mode}`,
        fromNodeId: conn.targetLocationId,
        toNodeId: s.id,
        mode: conn.mode,
        operator:
          conn.mode === "metro"
            ? "Urban Metro Connector"
            : conn.mode === "mumbai_local"
              ? "Suburban Rail Link"
              : conn.mode === "bus_govt"
                ? "City Transit Coach"
                : conn.mode === "auto_rickshaw"
                  ? "Prepaid Auto Connector"
                  : "City Hub Cab",
        scheduleKind:
          conn.mode === "metro" ||
          conn.mode === "mumbai_local" ||
          conn.mode === "bus_govt"
            ? "frequency_headway"
            : "on_demand",
        headwayMinutes:
          conn.mode === "metro" || conn.mode === "mumbai_local" ? 10 : 20,
        operatingStart24: "05:00",
        operatingEnd24: "23:45",
        durationMinutes: conn.durationMinutes,
        distanceKm: conn.distanceKm,
        fareINR: conn.estimatedFareINR,
        pricingModel: conn.pricingModel,
        vehicleCapacity: conn.vehicleCapacity,
        stepFreeAccessible: conn.mode !== "mumbai_local",
        reliabilityScore:
          conn.mode === "metro" ? 0.96 : conn.mode === "mumbai_local" ? 0.91 : 0.88,
      });
    }
  }

  // 2. Add all curated intercity & pedestrian edges (and reverse pedestrian edges)
  for (const edge of CURATED_INTERCITY_AND_FEEDER_EDGES) {
    addEdge(edge);
    if (edge.mode === "walking") {
      addEdge({
        ...edge,
        id: `${edge.id}-rev`,
        fromNodeId: edge.toNodeId,
        toNodeId: edge.fromNodeId,
      });
    }
  }

  return { nodes, adjacency };
}

function computeRequiredTransferMinutes(params: {
  isFirstLeg: boolean;
  prevEdge: MultimodalGraphEdge | null;
  nextEdge: MultimodalGraphEdge;
  accessibility?: Partial<AccessibilityPreferences>;
}): number {
  const { isFirstLeg, prevEdge, nextEdge, accessibility } = params;
  if (isFirstLeg || !prevEdge) return 0;

  const extraAccessibilityBuffer =
    accessibility?.stepFreeAccess ||
    accessibility?.elevatorRequired ||
    accessibility?.wheelchairAssistance
      ? 10
      : 0;

  if (nextEdge.mode === "flight") {
    return 75 + extraAccessibilityBuffer;
  }

  if (nextEdge.mode === "walking" || prevEdge.mode === "walking") {
    return 5;
  }

  if (
    nextEdge.mode === "auto_rickshaw" ||
    nextEdge.mode === "taxi" ||
    nextEdge.mode === "shared_cab"
  ) {
    return 10 + extraAccessibilityBuffer;
  }

  if (nextEdge.mode === "metro" || nextEdge.mode === "mumbai_local") {
    return 12 + extraAccessibilityBuffer;
  }

  return 25 + extraAccessibilityBuffer;
}

function computeEdgeDepartureOffset(params: {
  readyOffsetMinutes: number;
  edge: MultimodalGraphEdge;
}): number | null {
  const { readyOffsetMinutes, edge } = params;

  if (edge.scheduleKind === "on_demand") {
    return readyOffsetMinutes;
  }

  if (edge.scheduleKind === "frequency_headway") {
    const headway = Math.max(5, edge.headwayMinutes ?? 15);
    const startClock = parseClockToMinutes(edge.operatingStart24 ?? "05:00", 0);
    const rawEndClock = parseClockToMinutes(edge.operatingEnd24 ?? "23:30", 0);

    const dayIndex = Math.floor(readyOffsetMinutes / 1440);
    const minuteInDay = ((readyOffsetMinutes % 1440) + 1440) % 1440;

    // Handle operating windows that cross midnight (e.g. 04:30 -> 00:45)
    const crossesMidnight = rawEndClock < startClock;
    const isWithinOperatingHours = crossesMidnight
      ? minuteInDay >= startClock || minuteInDay <= rawEndClock
      : minuteInDay >= startClock && minuteInDay <= rawEndClock;

    if (isWithinOperatingHours) {
      const snapped = Math.ceil(readyOffsetMinutes / headway) * headway;
      return snapped;
    }

    // Otherwise wait until the next operating window start
    const nextStartDay = minuteInDay < startClock ? dayIndex : dayIndex + 1;
    return nextStartDay * 1440 + startClock;
  }

  // Fixed timetable: pick earliest departure >= readyOffsetMinutes across Day 0..Day 2
  const departures = edge.departures24 ?? [];
  if (departures.length === 0) return null;

  const baseDay = Math.floor(readyOffsetMinutes / 1440);
  let bestDep: number | null = null;

  for (let d = baseDay; d <= baseDay + 2; d += 1) {
    for (const clock of departures) {
      const candidateOffset = parseClockToMinutes(clock, d);
      if (candidateOffset >= readyOffsetMinutes) {
        if (bestDep === null || candidateOffset < bestDep) {
          bestDep = candidateOffset;
        }
      }
    }
    if (bestDep !== null) break;
  }

  return bestDep;
}

function computeEdgeGroupCostINR(
  edge: MultimodalGraphEdge,
  passengers: number
): number {
  const pax = Math.max(1, passengers);
  if (edge.pricingModel === "per_vehicle") {
    const cap = edge.vehicleCapacity ?? (edge.mode === "auto_rickshaw" ? 3 : 4);
    return Math.ceil(pax / cap) * edge.fareINR;
  }
  return pax * edge.fareINR;
}

interface SearchStateLabel {
  nodeId: string;
  currentTimeOffset: number;
  firstDepartureOffset: number | null;
  totalGroupCostINR: number;
  totalDistanceKm: number;
  walkingDistanceKm: number;
  transfersCount: number;
  restMinutes: number;
  emissionsKgCo2: number;
  minReliability: number;
  minTransferMarginMinutes: number;
  visitedNodes: string[];
  visitedCities: string[];
  traversedEdges: {
    edge: MultimodalGraphEdge;
    depOffset: number;
    arrOffset: number;
  }[];
  scalarObjectiveCost: number;
}

interface ObjectiveWeightProfile {
  objective: RouteObjectiveCategory;
  badge: string;
  disallowedModes?: TransportMode[];
  preferredModes?: TransportMode[];
  score(state: SearchStateLabel): number;
}

const MULTI_OBJECTIVE_PROFILES: ObjectiveWeightProfile[] = [
  {
    objective: "recommended",
    badge: "Recommended Balanced Route",
    score: (s) => {
      const elapsed =
        s.firstDepartureOffset !== null
          ? s.currentTimeOffset - s.firstDepartureOffset
          : 0;
      return (
        elapsed * 0.65 +
        s.totalGroupCostINR * 0.09 +
        s.transfersCount * 42 +
        (1 - s.minReliability) * 260 +
        s.emissionsKgCo2 * 0.8
      );
    },
  },
  {
    objective: "cheapest",
    badge: "Cheapest Connected Option",
    score: (s) => {
      const elapsed =
        s.firstDepartureOffset !== null
          ? s.currentTimeOffset - s.firstDepartureOffset
          : 0;
      return s.totalGroupCostINR * 10 + elapsed * 0.05 + s.transfersCount * 8;
    },
  },
  {
    objective: "fastest",
    badge: "Fastest Door-to-Door",
    score: (s) => {
      const elapsed =
        s.firstDepartureOffset !== null
          ? s.currentTimeOffset - s.firstDepartureOffset
          : 0;
      return (
        elapsed * 10 +
        s.currentTimeOffset * 0.5 +
        s.transfersCount * 15 +
        s.totalGroupCostINR * 0.005
      );
    },
  },
  {
    objective: "minimum_transfers",
    badge: "Minimum Vehicle Transfers",
    score: (s) => {
      const elapsed =
        s.firstDepartureOffset !== null
          ? s.currentTimeOffset - s.firstDepartureOffset
          : 0;
      return s.transfersCount * 5000 + elapsed * 1.2 + s.totalGroupCostINR * 0.05;
    },
  },
  {
    objective: "minimum_distance",
    badge: "Shortest Physical Distance",
    score: (s) => s.totalDistanceKm * 20 + s.transfersCount * 25,
  },
  {
    objective: "most_reliable",
    badge: "Most Reliable Corridor",
    disallowedModes: ["bus_private"],
    score: (s) => {
      const elapsed =
        s.firstDepartureOffset !== null
          ? s.currentTimeOffset - s.firstDepartureOffset
          : 0;
      return (
        (1 - s.minReliability) * 6000 +
        s.transfersCount * 160 +
        elapsed * 0.35 -
        Math.min(90, s.minTransferMarginMinutes) * 2
      );
    },
  },
  {
    objective: "maximum_rest",
    badge: "Maximum Overnight Rest",
    disallowedModes: ["flight"],
    score: (s) => {
      const elapsed =
        s.firstDepartureOffset !== null
          ? s.currentTimeOffset - s.firstDepartureOffset
          : 0;
      return -s.restMinutes * 12 + s.transfersCount * 90 + elapsed * 0.15;
    },
  },
  {
    objective: "lowest_emissions",
    badge: "Lowest Carbon Footprint",
    disallowedModes: ["flight", "taxi"],
    score: (s) => {
      const elapsed =
        s.firstDepartureOffset !== null
          ? s.currentTimeOffset - s.firstDepartureOffset
          : 0;
      return s.emissionsKgCo2 * 200 + elapsed * 0.2 + s.transfersCount * 20;
    },
  },
];

export interface MultimodalGraphDiscoveryOptions {
  stations: StationHub[];
  originHub: StationHub;
  destinationHub: StationHub;
  earliestDepartureMinutes?: number;
  passengers?: number;
  maxBudgetINR?: number;
  maxWalkingDistanceKm?: number;
  accessibility?: Partial<AccessibilityPreferences>;
}

/**
 * Time-dependent multi-objective shortest-path graph router (Dijkstra / Label-Setting)
 * discovering interconnected multi-hop journeys across all 9 transport modes and
 * returning up to 8 genuinely distinct non-duplicate alternatives.
 */
export function discoverMultimodalGraphRoutes(
  options: MultimodalGraphDiscoveryOptions
): CandidateRoute[] {
  const {
    stations,
    originHub,
    destinationHub,
    earliestDepartureMinutes = 6 * 60,
    passengers = 1,
    maxBudgetINR,
    accessibility,
  } = options;

  const maxWalkKm =
    options.maxWalkingDistanceKm ??
    (accessibility?.stepFreeAccess || accessibility?.wheelchairAssistance
      ? 0.6
      : 2.5);

  const { nodes, adjacency } = buildGraphFromStations(stations);

  const startNodeIds =
    originHub.category === "city"
      ? Array.from(nodes.values())
          .filter(
            (n) =>
              n.city.toLowerCase() === originHub.city.toLowerCase() &&
              n.isTerminal
          )
          .map((n) => n.id)
      : nodes.has(originHub.id)
        ? [originHub.id]
        : [];

  const targetNodeIds = new Set<string>(
    destinationHub.category === "city"
      ? Array.from(nodes.values())
          .filter(
            (n) =>
              n.city.toLowerCase() === destinationHub.city.toLowerCase() &&
              n.isTerminal
          )
          .map((n) => n.id)
      : nodes.has(destinationHub.id)
        ? [destinationHub.id]
        : []
  );

  if (startNodeIds.length === 0 || targetNodeIds.size === 0) {
    return [];
  }

  const originLat = originHub.latitude ?? 18.52;
  const originLon = originHub.longitude ?? 73.85;
  const destLat = destinationHub.latitude ?? 28.61;
  const destLon = destinationHub.longitude ?? 77.21;
  const straightLineKm = Math.max(
    15,
    haversineKm(originLat, originLon, destLat, destLon)
  );
  const maxAllowedDistanceKm = Math.max(80, straightLineKm * 2.25);

  const discoveredBySignature = new Map<
    string,
    {
      route: CandidateRoute;
      objectives: Set<RouteObjectiveCategory>;
    }
  >();

  // Run additional diversity passes (coach-preferred & multimodal rail+metro) alongside the 8 core objectives
  const allProfiles: ObjectiveWeightProfile[] = [
    ...MULTI_OBJECTIVE_PROFILES,
    {
      objective: "cheapest",
      badge: "Intercity Coach + Transit",
      disallowedModes: ["flight"],
      preferredModes: ["bus_govt", "bus_private", "metro"],
      score: (s) => {
        const hasBus = s.traversedEdges.some(
          (t) => t.edge.mode === "bus_govt" || t.edge.mode === "bus_private"
        );
        return (
          s.totalGroupCostINR * 2 +
          s.transfersCount * 80 +
          (hasBus ? -900 : 1200)
        );
      },
    },
  ];

  for (const profile of allProfiles) {
    const bestAtNode = new Map<string, number>();
    const queue: SearchStateLabel[] = [];

    for (const startId of startNodeIds) {
      const startNode = nodes.get(startId);
      if (!startNode) continue;
      const initial: SearchStateLabel = {
        nodeId: startId,
        currentTimeOffset: earliestDepartureMinutes,
        firstDepartureOffset: null,
        totalGroupCostINR: 0,
        totalDistanceKm: 0,
        walkingDistanceKm: 0,
        transfersCount: 0,
        restMinutes: 0,
        emissionsKgCo2: 0,
        minReliability: 1,
        minTransferMarginMinutes: Number.POSITIVE_INFINITY,
        visitedNodes: [startId],
        visitedCities: [startNode.city.toLowerCase()],
        traversedEdges: [],
        scalarObjectiveCost: 0,
      };
      queue.push(initial);
    }

    let bestGoalState: SearchStateLabel | null = null;
    let expansions = 0;

    while (queue.length > 0 && expansions < 650) {
      queue.sort((a, b) => a.scalarObjectiveCost - b.scalarObjectiveCost);
      const current = queue.shift()!;
      expansions += 1;

      if (
        targetNodeIds.has(current.nodeId) &&
        current.traversedEdges.length > 0
      ) {
        bestGoalState = current;
        break;
      }

      if (current.traversedEdges.length >= 5) {
        continue;
      }

      const prevBest = bestAtNode.get(
        `${current.nodeId}:${current.traversedEdges.length}`
      );
      if (prevBest !== undefined && current.scalarObjectiveCost >= prevBest) {
        continue;
      }
      bestAtNode.set(
        `${current.nodeId}:${current.traversedEdges.length}`,
        current.scalarObjectiveCost
      );

      const outgoing = adjacency.get(current.nodeId) ?? [];
      const currentNode = nodes.get(current.nodeId);
      if (!currentNode) continue;

      for (const edge of outgoing) {
        if (current.visitedNodes.includes(edge.toNodeId)) continue;
        if (profile.disallowedModes?.includes(edge.mode)) continue;

        if (
          (accessibility?.stepFreeAccess ||
            accessibility?.wheelchairAssistance) &&
          !edge.stepFreeAccessible
        ) {
          continue;
        }

        const targetNode = nodes.get(edge.toNodeId);
        if (!targetNode) continue;

        const targetCityLower = targetNode.city.toLowerCase();
        const currentCityLower = currentNode.city.toLowerCase();
        const isCityTransition = targetCityLower !== currentCityLower;

        // Prevent visiting a previously exited city (eliminates backtracking loops)
        if (
          isCityTransition &&
          current.visitedCities.includes(targetCityLower)
        ) {
          continue;
        }

        // Prevent consecutive walking or consecutive cab/auto hops
        const lastTraversed =
          current.traversedEdges[current.traversedEdges.length - 1] ?? null;
        if (lastTraversed) {
          if (lastTraversed.edge.mode === "walking" && edge.mode === "walking") {
            continue;
          }
          const prevRoad =
            lastTraversed.edge.mode === "taxi" ||
            lastTraversed.edge.mode === "auto_rickshaw";
          const nextRoad =
            edge.mode === "taxi" || edge.mode === "auto_rickshaw";
          if (prevRoad && nextRoad) {
            continue;
          }
        }

        const nextWalkingKm =
          current.walkingDistanceKm +
          (edge.mode === "walking" ? edge.distanceKm : 0);
        if (nextWalkingKm > maxWalkKm) continue;

        const nextDistanceKm = current.totalDistanceKm + edge.distanceKm;
        if (nextDistanceKm > maxAllowedDistanceKm) continue;

        const transferLead = computeRequiredTransferMinutes({
          isFirstLeg: lastTraversed === null,
          prevEdge: lastTraversed?.edge ?? null,
          nextEdge: edge,
          accessibility,
        });

        const readyTime = current.currentTimeOffset + transferLead;
        const depOffset = computeEdgeDepartureOffset({
          readyOffsetMinutes: readyTime,
          edge,
        });
        if (depOffset === null) continue;

        const waitMinutes = depOffset - current.currentTimeOffset;
        if (lastTraversed !== null && waitMinutes > 720) {
          continue;
        }

        const arrOffset = depOffset + edge.durationMinutes;
        const edgeCost = computeEdgeGroupCostINR(edge, passengers);
        const nextTotalCost = current.totalGroupCostINR + edgeCost;

        if (typeof maxBudgetINR === "number" && nextTotalCost > maxBudgetINR) {
          continue;
        }

        const nextTransfers =
          current.traversedEdges.length === 0 ? 0 : current.transfersCount + 1;
        if (
          accessibility?.minimalPlatformChanges &&
          nextTransfers > 2
        ) {
          continue;
        }

        const legRest =
          (edge.mode === "indian_railways" || edge.mode === "bus_private") &&
          edge.durationMinutes >= 180
            ? Math.round(edge.durationMinutes * 0.55)
            : edge.durationMinutes >= 90
              ? Math.round(edge.durationMinutes * 0.35)
              : 0;

        const legForEmissions: JourneyLeg = {
          id: edge.id,
          mode: edge.mode,
          operator: edge.operator,
          fromStation: currentNode.name,
          fromCode: currentNode.code,
          toStation: targetNode.name,
          toCode: targetNode.code,
          departureTime24: toClock24(depOffset),
          arrivalTime24: toClock24(arrOffset),
          durationMinutes: edge.durationMinutes,
          distanceKm: edge.distanceKm,
          estimatedFareINR: edge.fareINR,
        };

        const nextMinMargin =
          lastTraversed === null
            ? current.minTransferMarginMinutes
            : Math.min(current.minTransferMarginMinutes, waitMinutes);

        const candidateState: SearchStateLabel = {
          nodeId: edge.toNodeId,
          currentTimeOffset: arrOffset,
          firstDepartureOffset: current.firstDepartureOffset ?? depOffset,
          totalGroupCostINR: nextTotalCost,
          totalDistanceKm: Math.round(nextDistanceKm * 10) / 10,
          walkingDistanceKm: nextWalkingKm,
          transfersCount: nextTransfers,
          restMinutes: current.restMinutes + legRest,
          emissionsKgCo2:
            Math.round(
              (current.emissionsKgCo2 +
                calculateLegEmissionsKgCo2(legForEmissions)) *
                10
            ) / 10,
          minReliability: Math.min(
            current.minReliability,
            edge.reliabilityScore
          ),
          minTransferMarginMinutes: nextMinMargin,
          visitedNodes: [...current.visitedNodes, edge.toNodeId],
          visitedCities: isCityTransition
            ? [...current.visitedCities, targetCityLower]
            : current.visitedCities,
          traversedEdges: [
            ...current.traversedEdges,
            { edge, depOffset, arrOffset },
          ],
          scalarObjectiveCost: 0,
        };

        candidateState.scalarObjectiveCost = profile.score(candidateState);
        queue.push(candidateState);
      }
    }

    if (!bestGoalState) continue;

    const candidateRoute = convertStateToCandidateRoute({
      state: bestGoalState,
      nodes,
      originHub,
      destinationHub,
      badge: profile.badge,
      objective: profile.objective,
    });

    const signature = candidateRoute.legs
      .map((l) => `${l.mode}:${l.fromCode}->${l.toCode}@${l.departureTime24}`)
      .join("|");

    const existing = discoveredBySignature.get(signature);
    if (existing) {
      existing.objectives.add(profile.objective);
    } else {
      discoveredBySignature.set(signature, {
        route: candidateRoute,
        objectives: new Set([profile.objective]),
      });
    }
  }

  return Array.from(discoveredBySignature.values())
    .slice(0, 8)
    .map((entry) => entry.route);
}

const MODE_SHORT_NAMES: Record<TransportMode, string> = {
  indian_railways: "Intercity Rail",
  mumbai_local: "Suburban Local",
  metro: "Metro",
  bus_govt: "Public AC Bus",
  bus_private: "Sleeper Coach",
  flight: "Flight",
  taxi: "Hub Cab",
  shared_cab: "Shared Cab",
  auto_rickshaw: "Auto",
  walking: "Walk",
  personal_vehicle: "Car",
};

function convertStateToCandidateRoute(params: {
  state: SearchStateLabel;
  nodes: Map<string, GraphNode>;
  originHub: StationHub;
  destinationHub: StationHub;
  badge: string;
  objective: RouteObjectiveCategory;
}): CandidateRoute {
  const { state, nodes, originHub, destinationHub, badge, objective } = params;

  // When a route starts with a local on-demand / headway first-mile feeder (auto/cab/walk/metro)
  // connecting into a fixed-timetable intercity leg, schedule the first-mile departure just-in-time
  // instead of departing hours early and waiting unnecessarily at the curb!
  const adjustedSteps = state.traversedEdges.map((step) => ({ ...step }));
  for (let i = 0; i < adjustedSteps.length - 1; i += 1) {
    const curr = adjustedSteps[i]!;
    const next = adjustedSteps[i + 1]!;
    const isFlexibleLocalFeeder =
      (curr.edge.scheduleKind === "on_demand" ||
        (curr.edge.scheduleKind === "frequency_headway" &&
          curr.edge.durationMinutes <= 45)) &&
      next.edge.scheduleKind === "fixed_timetable";

    if (isFlexibleLocalFeeder && i === 0) {
      const targetBuffer = computeRequiredTransferMinutes({
        isFirstLeg: false,
        prevEdge: curr.edge,
        nextEdge: next.edge,
      });
      const waitGap = next.depOffset - curr.arrOffset;
      if (waitGap > targetBuffer + 15) {
        const shift = waitGap - targetBuffer;
        // Shift just-in-time so passenger leaves home/station shortly before intercity boarding
        curr.depOffset += shift;
        curr.arrOffset += shift;
      }
    }
  }

  const legs: JourneyLeg[] = adjustedSteps.map((step, idx) => {
    const fromNode = nodes.get(step.edge.fromNodeId)!;
    const toNode = nodes.get(step.edge.toNodeId)!;
    return {
      id: `graph-leg-${idx + 1}-${step.edge.id}`,
      mode: step.edge.mode,
      operator: step.edge.operator,
      serviceCode: step.edge.serviceCode,
      fromStation: fromNode.name,
      fromCode: fromNode.code,
      toStation: toNode.name,
      toCode: toNode.code,
      departureTime24: toClock24(step.depOffset),
      departureDayOffset: Math.floor(step.depOffset / 1440),
      arrivalTime24: toClock24(step.arrOffset),
      arrivalDayOffset: Math.floor(step.arrOffset / 1440),
      durationMinutes: step.edge.durationMinutes,
      distanceKm: step.edge.distanceKm,
      estimatedFareINR: step.edge.fareINR,
      pricingModel: step.edge.pricingModel,
      vehicleCapacity: step.edge.vehicleCapacity,
    };
  });

  const firstEdge = adjustedSteps[0]!;
  const lastEdge = adjustedSteps[adjustedSteps.length - 1]!;

  // Recompute true inter-leg transfer gaps after just-in-time first-mile alignment
  const transferGaps: number[] = [];
  for (let i = 1; i < adjustedSteps.length; i += 1) {
    transferGaps.push(
      Math.max(0, adjustedSteps[i]!.depOffset - adjustedSteps[i - 1]!.arrOffset)
    );
  }
  const maxTransferWaitMinutes =
    transferGaps.length > 0 ? Math.max(...transferGaps) : 0;
  const computedMinMargin =
    transferGaps.length > 0 ? Math.min(...transferGaps) : 0;
  const hasLongLayover = maxTransferWaitMinutes > 180;

  const intermediateCities = state.visitedCities
    .slice(1, -1)
    .map((c) => c.charAt(0).toUpperCase() + c.slice(1));
  const intermediateNodeCodes = state.visitedNodes
    .slice(1, -1)
    .map((id) => nodes.get(id)?.code ?? "")
    .filter(Boolean);

  const distinctModeLabels: string[] = [];
  for (const l of legs) {
    const label = MODE_SHORT_NAMES[l.mode];
    if (!distinctModeLabels.includes(label)) {
      distinctModeLabels.push(label);
    }
  }

  const filterSet = new Set<SearchModeFilter>(["all"]);
  for (const l of legs) {
    if (l.mode === "indian_railways" || l.mode === "mumbai_local") {
      filterSet.add("trains");
    } else if (l.mode === "flight") {
      filterSet.add("flights");
    } else if (l.mode === "bus_govt" || l.mode === "bus_private") {
      filterSet.add("buses");
    } else if (l.mode === "metro") {
      filterSet.add("metro");
    }
  }

  const reliability: ReliabilityTier =
    state.minReliability >= 0.9
      ? "high"
      : state.minReliability >= 0.82
        ? "moderate"
        : "variable";

  const minMargin = computedMinMargin;

  const waitLabel =
    maxTransferWaitMinutes >= 60
      ? `${Math.floor(maxTransferWaitMinutes / 60)}h ${maxTransferWaitMinutes % 60}m`
      : `${maxTransferWaitMinutes}m`;

  const prefMap: Partial<Record<RouteObjectiveCategory, TravelPreference>> = {
    recommended: "best_overall",
    cheapest: "cheapest",
    fastest: "fastest",
    minimum_transfers: "minimum_transfers",
    minimum_distance: "shortest_distance",
    maximum_rest: "maximum_rest",
  };
  const mappedPref = prefMap[objective];

  const singlePaxTotal = legs.reduce((acc, l) => acc + l.estimatedFareINR, 0);

  return {
    id: `graph-${originHub.code.toLowerCase()}-${destinationHub.code.toLowerCase()}-${objective}-${legs.length}leg-${firstEdge.depOffset}`,
    originCity: originHub.city,
    destinationCity: destinationHub.city,
    originLocationIds: [firstEdge.edge.fromNodeId],
    destinationLocationIds: [lastEdge.edge.toNodeId],
    viaSummary:
      legs.length === 1
        ? `Direct ${MODE_SHORT_NAMES[legs[0]!.mode]} Corridor`
        : hasLongLayover
          ? `Connected via ${
              intermediateCities.length > 0
                ? intermediateCities.join(" & ")
                : intermediateNodeCodes.join(" → ")
            } (${waitLabel} layover wait)`
          : intermediateCities.length > 0
            ? `Connected via ${intermediateCities.join(" & ")} (${minMargin}m transfer)`
            : `Door-to-door via ${intermediateNodeCodes.join(" → ")} (${minMargin}m transfer)`,
    intermediateHubs: Array.from(
      new Set([...intermediateCities, ...intermediateNodeCodes])
    ),
    isDirectAvailable: legs.length === 1,
    modeCombinationLabel: distinctModeLabels.join(" + "),
    primaryFilterCategory: Array.from(filterSet),
    legs,
    totalDurationMinutes: lastEdge.arrOffset - firstEdge.depOffset,
    totalCostINR: singlePaxTotal,
    totalDistanceKm: state.totalDistanceKm,
    transferCount: Math.max(0, legs.length - 1),
    minimumTransferMarginMinutes: minMargin,
    restOpportunityMinutes: state.restMinutes,
    reliability,
    reliabilityReason:
      legs.length === 1
        ? "Single-seat corridor with zero transfer dependencies."
        : hasLongLayover
          ? `Includes an extended ${waitLabel} station/hub wait between connections. Consider a later departure or direct option if available.`
          : `Connected journey across ${legs.length} segments with a ${minMargin}m transfer buffer.`,
    recommendedFor: mappedPref ? [mappedPref] : ["best_overall"],
    recommendedBadge:
      hasLongLayover && badge === "Recommended Balanced Route"
        ? "Overnight / Long Layover Option"
        : badge,
    estimatedEmissionsKgCo2: state.emissionsKgCo2,
    isIllustrativeDemo: true,
  };
}
