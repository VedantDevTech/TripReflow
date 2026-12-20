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
 * Door-to-door multimodal comparison dataset (Sample Pune → Delhi NCR trip).
 */
export const MULTIMODAL_COMPARISON_OPTIONS: MultimodalComparisonOption[] = [
  {
    id: "mm-train-train",
    combinationKey: "train_train",
    combinationLabel: "Train + Train",
    corridorSubtitle: "Pune Jn → Kalyan / Vasai Connection → New Delhi",
    modes: ["indian_railways", "indian_railways"],
    totalDurationMinutes: 1210,
    doorToDoorCostINR: 2890,
    distanceKm: 1542,
    changesCount: 1,
    transferMarginMinutes: 55,
    reliability: "high",
    reliabilityNote: "Smooth rail connection outside busy South Mumbai with 55 mins to transfer.",
    recommendedCategory: "Best Overall Value",
    categorySlug: "balanced",
    isIllustrativeDemo: true,
    legSummary: [
      {
        segment: "Home → Pune Jn + Afternoon Express to Kalyan",
        detail: "Local auto pickup + 01:15 PM Express",
        durationLabel: "3h 15m",
        costINR: 460,
      },
      {
        segment: "Kalyan / Vasai → New Delhi Superfast (3A)",
        detail: "55 min transfer window + overnight sleeper",
        durationLabel: "16h 55m",
        costINR: 2430,
      },
    ],
  },
  {
    id: "mm-bus-train",
    combinationKey: "bus_train",
    combinationLabel: "Bus + Train",
    corridorSubtitle: "Pune Wakad AC Bus → Borivali → Hazrat Nizamuddin",
    modes: ["bus_govt", "indian_railways"],
    totalDurationMinutes: 1275,
    doorToDoorCostINR: 2180,
    distanceKm: 1554,
    changesCount: 1,
    transferMarginMinutes: 65,
    reliability: "moderate",
    reliabilityNote: "Frequent expressway buses paired with a comfortable 65-minute Borivali transfer.",
    recommendedCategory: "Lowest Total Cost",
    categorySlug: "budget",
    isIllustrativeDemo: true,
    legSummary: [
      {
        segment: "Pune Wakad → Borivali East (AC Coach)",
        detail: "Buses every 30 mins via Mumbai–Pune Expressway",
        durationLabel: "4h 15m",
        costINR: 560,
      },
      {
        segment: "Borivali → Hazrat Nizamuddin Express",
        detail: "65 min transfer time + overnight sleeper coach",
        durationLabel: "17h 00m",
        costINR: 1620,
      },
    ],
  },
  {
    id: "mm-train-flight",
    combinationKey: "train_flight",
    combinationLabel: "Train + Flight",
    corridorSubtitle: "Pune Express → Ghatkopar Metro → Mumbai Airport → Delhi",
    modes: ["indian_railways", "metro", "flight"],
    totalDurationMinutes: 465,
    doorToDoorCostINR: 5640,
    distanceKm: 1345,
    changesCount: 2,
    transferMarginMinutes: 95,
    reliability: "high",
    reliabilityNote: "Skips city road traffic into Mumbai Airport using rail and Metro Line 1.",
    recommendedCategory: "Smart Speed vs. Cost",
    categorySlug: "speed",
    isIllustrativeDemo: true,
    legSummary: [
      {
        segment: "Pune Jn → Thane / Ghatkopar + Metro to Airport",
        detail: "Traffic-free rail & metro link to Terminal 2",
        durationLabel: "3h 45m",
        costINR: 540,
      },
      {
        segment: "Mumbai T2 → Delhi T3 Afternoon Flight",
        detail: "95 mins for airport bag drop & security",
        durationLabel: "4h 00m",
        costINR: 5100,
      },
    ],
  },
  {
    id: "mm-bus-bus",
    combinationKey: "bus_bus",
    combinationLabel: "Bus + Bus",
    corridorSubtitle: "Pune → Ahmedabad Sleeper Coach → Delhi Kashmere Gate",
    modes: ["bus_private", "bus_govt"],
    totalDurationMinutes: 1640,
    doorToDoorCostINR: 2640,
    distanceKm: 1590,
    changesCount: 1,
    transferMarginMinutes: 80,
    reliability: "variable",
    reliabilityNote: "Helpful last-minute backup when trains are waitlisted; depends on highway traffic.",
    recommendedCategory: "Waitlist Backup Option",
    categorySlug: "backup",
    isIllustrativeDemo: true,
    legSummary: [
      {
        segment: "Pune → Ahmedabad AC Sleeper Coach",
        detail: "Overnight coach with 80 min morning break",
        durationLabel: "11h 40m",
        costINR: 1390,
      },
      {
        segment: "Ahmedabad → Delhi AC Volvo Coach",
        detail: "Expressway coach via Jaipur",
        durationLabel: "15h 40m",
        costINR: 1250,
      },
    ],
  },
  {
    id: "mm-train-train-bus",
    combinationKey: "train_train_bus",
    combinationLabel: "Train + Train + Bus",
    corridorSubtitle: "Pune Jn → Thane Local → Mathura Express → Delhi AC Bus",
    modes: ["indian_railways", "mumbai_local", "bus_govt"],
    totalDurationMinutes: 1340,
    doorToDoorCostINR: 2390,
    distanceKm: 1568,
    changesCount: 2,
    transferMarginMinutes: 42,
    reliability: "moderate",
    reliabilityNote: "Finds open seats on shorter rail stretches when direct Delhi trains are full.",
    recommendedCategory: "Smart Split-Ticket Option",
    categorySlug: "hub_saver",
    isIllustrativeDemo: true,
    legSummary: [
      {
        segment: "Pune Jn → Thane + Local Connection",
        detail: "Connects smoothly to northbound boarding point",
        durationLabel: "3h 50m",
        costINR: 410,
      },
      {
        segment: "Express to Mathura + Expressway AC Bus",
        detail: "Skips fog-slowed outer Delhi rail approaches",
        durationLabel: "18h 30m",
        costINR: 1980,
      },
    ],
  },
  {
    id: "mm-cab-flight-cab",
    combinationKey: "cab_flight_cab",
    combinationLabel: "Cab + Flight + Cab",
    corridorSubtitle: "Home Cab → Airport → Direct Flight → New Delhi Venue Cab",
    modes: ["taxi", "flight", "taxi"],
    totalDurationMinutes: 320,
    doorToDoorCostINR: 7480,
    distanceKm: 1215,
    changesCount: 2,
    transferMarginMinutes: 90,
    reliability: "high",
    reliabilityNote: "Fastest overall journey from your doorstep straight to your destination.",
    recommendedCategory: "Fastest Door-to-Door",
    categorySlug: "executive",
    isIllustrativeDemo: true,
    legSummary: [
      {
        segment: "Pune Home Pickup → Airport Terminal",
        detail: "Direct cab + 90 mins for airport check-in",
        durationLabel: "2h 05m",
        costINR: 490,
      },
      {
        segment: "Direct Flight + Delhi Airport → Destination Cab",
        detail: "2h 10m flight + 55m city cab drop",
        durationLabel: "3h 15m",
        costINR: 6990,
      },
    ],
  },
];
