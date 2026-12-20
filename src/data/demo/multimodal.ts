import type { ReliabilityTier, TransportMode } from "@/types/journey";

export type MultimodalCombinationKey =
  | "train_train"
  | "bus_train"
  | "train_flight"
  | "bus_bus"
  | "train_train_bus"
  | "cab_flight_cab";

export interface MultimodalComparisonOption {
  id: string;
  combinationKey: MultimodalCombinationKey;
  combinationLabel: string;
  corridorSubtitle: string;
  modes: TransportMode[];
  totalDurationMinutes: number;
  doorToDoorCostINR: number;
  distanceKm: number;
  changesCount: number;
  transferMarginMinutes: number;
  reliability: ReliabilityTier;
  reliabilityNote: string;
  recommendedCategory: string;
  categorySlug: "balanced" | "budget" | "speed" | "backup" | "hub_saver" | "executive";
  legSummary: {
    segment: string;
    detail: string;
    durationLabel: string;
    costINR: number;
  }[];
  isIllustrativeDemo: true;
}

/**
 * Door-to-door multimodal comparison dataset (IllustrativePune → Delhi NCR corridor).
 */
export const MULTIMODAL_COMPARISON_OPTIONS: MultimodalComparisonOption[] = [
  {
    id: "mm-train-train",
    combinationKey: "train_train",
    combinationLabel: "Train + Train",
    corridorSubtitle: "Pune Jn → Kalyan/Vasai Hub → New Delhi",
    modes: ["indian_railways", "indian_railways"],
    totalDurationMinutes: 1210,
    doorToDoorCostINR: 2890,
    distanceKm: 1542,
    changesCount: 1,
    transferMarginMinutes: 55,
    reliability: "high",
    reliabilityNote: "Dedicated rail corridor with 55m outer-junction buffer.",
    recommendedCategory: "Best Overall Value",
    categorySlug: "balanced",
    isIllustrativeDemo: true,
    legSummary: [
      {
        segment: "Home → Pune Jn + Intercity Express to Kalyan",
        detail: "Auto first-mile + 13:15 Express",
        durationLabel: "3h 15m",
        costINR: 460,
      },
      {
        segment: "Kalyan / Vasai Hub → New Delhi Superfast (3A)",
        detail: "55m transfer margin + overnight sleeper",
        durationLabel: "16h 55m",
        costINR: 2430,
      },
    ],
  },
  {
    id: "mm-bus-train",
    combinationKey: "bus_train",
    combinationLabel: "Bus + Train",
    corridorSubtitle: "Pune Wakad AC Coach → Borivali → Hazrat Nizamuddin",
    modes: ["bus_govt", "indian_railways"],
    totalDurationMinutes: 1275,
    doorToDoorCostINR: 2180,
    distanceKm: 1554,
    changesCount: 1,
    transferMarginMinutes: 65,
    reliability: "moderate",
    reliabilityNote: "Expressway bus schedule cushioned by a generous 65m Borivali buffer.",
    recommendedCategory: "Lowest Door-to-Door Cost",
    categorySlug: "budget",
    isIllustrativeDemo: true,
    legSummary: [
      {
        segment: "Pune Wakad → Borivali East (State AC Coach)",
        detail: "Half-hourly departures via Mumbai–Pune Expressway",
        durationLabel: "4h 15m",
        costINR: 560,
      },
      {
        segment: "Borivali → Hazrat Nizamuddin Mail",
        detail: "65m station buffer + sleeper/3E coach",
        durationLabel: "17h 00m",
        costINR: 1620,
      },
    ],
  },
  {
    id: "mm-train-flight",
    combinationKey: "train_flight",
    combinationLabel: "Train + Flight",
    corridorSubtitle: "Pune Intercity → Ghatkopar Metro → Mumbai T2 → Delhi T3",
    modes: ["indian_railways", "metro", "flight"],
    totalDurationMinutes: 465,
    doorToDoorCostINR: 5640,
    distanceKm: 1345,
    changesCount: 2,
    transferMarginMinutes: 95,
    reliability: "high",
    reliabilityNote: "Avoids highway bottlenecks into Mumbai Airport via rail + metro link.",
    recommendedCategory: "Smart Speed vs. Cost",
    categorySlug: "speed",
    isIllustrativeDemo: true,
    legSummary: [
      {
        segment: "Pune Jn → Thane/Ghatkopar + Metro Line 1",
        detail: "Grade-separated rail access to BOM T2",
        durationLabel: "3h 45m",
        costINR: 540,
      },
      {
        segment: "Mumbai T2 → Delhi IGI T3 Trunk Flight",
        detail: "95m airport check-in & security margin",
        durationLabel: "4h 00m",
        costINR: 5100,
      },
    ],
  },
  {
    id: "mm-bus-bus",
    combinationKey: "bus_bus",
    combinationLabel: "Bus + Bus",
    corridorSubtitle: "Pune → Ahmedabad/Udaipur NH48 Sleeper Relay → Delhi ISBT",
    modes: ["bus_private", "bus_govt"],
    totalDurationMinutes: 1640,
    doorToDoorCostINR: 2640,
    distanceKm: 1590,
    changesCount: 1,
    transferMarginMinutes: 80,
    reliability: "variable",
    reliabilityNote: "Useful last-minute waitlisted rail fallback; exposed to highway traffic.",
    recommendedCategory: "Zero-PNR Waitlist Backup",
    categorySlug: "backup",
    isIllustrativeDemo: true,
    legSummary: [
      {
        segment: "Pune → Ahmedabad Ring Road AC Sleeper",
        detail: "Overnight highway coach with 80m morning layover",
        durationLabel: "11h 40m",
        costINR: 1390,
      },
      {
        segment: "Ahmedabad → Delhi Kashmere Gate Volvo",
        detail: "Expressway coach via Jaipur corridor",
        durationLabel: "15h 40m",
        costINR: 1250,
      },
    ],
  },
  {
    id: "mm-train-train-bus",
    combinationKey: "train_train_bus",
    combinationLabel: "Train + Train + Bus",
    corridorSubtitle: "Pune Jn → Thane Local → Kota/Mathura Express → NCR Coach",
    modes: ["indian_railways", "mumbai_local", "bus_govt"],
    totalDurationMinutes: 1340,
    doorToDoorCostINR: 2390,
    distanceKm: 1568,
    changesCount: 2,
    transferMarginMinutes: 42,
    reliability: "moderate",
    reliabilityNote: "Unlocks split-quota seats when end-to-end Delhi berths are sold out.",
    recommendedCategory: "Split-Quota Availability",
    categorySlug: "hub_saver",
    isIllustrativeDemo: true,
    legSummary: [
      {
        segment: "Pune Jn → Thane + Suburban Connector",
        detail: "Positions at Bandra/Vasai boarding hub",
        durationLabel: "3h 50m",
        costINR: 410,
      },
      {
        segment: "Express to Mathura Jn + Yamuna Expressway AC Bus",
        detail: "Bypasses fog-delayed outer Delhi rail yards",
        durationLabel: "18h 30m",
        costINR: 1980,
      },
    ],
  },
  {
    id: "mm-cab-flight-cab",
    combinationKey: "cab_flight_cab",
    combinationLabel: "Cab + Flight + Cab",
    corridorSubtitle: "Pune Doorstep Cab → Pune/BOM Airport → Central Delhi Cab",
    modes: ["taxi", "flight", "taxi"],
    totalDurationMinutes: 320,
    doorToDoorCostINR: 7480,
    distanceKm: 1215,
    changesCount: 2,
    transferMarginMinutes: 90,
    reliability: "high",
    reliabilityNote: "Fastest total elapsed time with point-to-point first/last mile.",
    recommendedCategory: "Fastest Door-to-Door",
    categorySlug: "executive",
    isIllustrativeDemo: true,
    legSummary: [
      {
        segment: "Pune Origin → Airport Terminal Cab",
        detail: "Direct pickup + 90m terminal security buffer",
        durationLabel: "2h 05m",
        costINR: 490,
      },
      {
        segment: "Direct Flight + Delhi IGI → Venue Cab",
        detail: "2h 10m air leg + 55m NCR expressway drop",
        durationLabel: "3h 15m",
        costINR: 6990,
      },
    ],
  },
];
