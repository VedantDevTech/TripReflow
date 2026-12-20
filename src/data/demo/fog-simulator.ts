import type {
  DataFreshness,
  FogSimulatorPreset,
  RecoveryAlternative,
  WeatherCondition,
} from "@/types/journey";

export const OFFICIAL_FOG_MODE_JOURNEY: FogSimulatorPreset = {
  id: "winter-hacks-fog-corridor",
  corridorTitle: "Pune → Mumbai → Delhi (Winter Intercity Connection)",
  leg1: {
    trainNumber: "12124",
    trainName: "Pune–Mumbai Morning Express (Demo)",
    from: "Pune Junction",
    fromCode: "PUNE",
    to: "Mumbai Interchange",
    toCode: "MMCT",
    scheduledArrival24: "09:30",
    scheduledArrivalDayOffset: 0,
    platform: "Platform 5",
  },
  leg2: {
    trainNumber: "12951",
    trainName: "Mumbai–New Delhi Superfast (Demo)",
    from: "Mumbai Interchange",
    fromCode: "MMCT",
    to: "New Delhi",
    toCode: "NDLS",
    scheduledDeparture24: "10:30",
    scheduledDepartureDayOffset: 0,
    platform: "Platform 2",
  },
  defaultPlatformTransferMinutes: 20,
};

export interface SimulatorQuickScenario {
  id: string;
  label: string;
  badge: string;
  firstTrainDelayMinutes: number;
  secondTrainDelayMinutes: number;
  requiredTransferMinutes: number;
  weatherCondition: WeatherCondition;
  dataFreshness: DataFreshness;
}

export const SIMULATOR_QUICK_SCENARIOS: SimulatorQuickScenario[] = [
  {
    id: "baseline-on-time",
    label: "On Schedule (0m / 0m)",
    badge: "+40m buffer",
    firstTrainDelayMinutes: 0,
    secondTrainDelayMinutes: 0,
    requiredTransferMinutes: 20,
    weatherCondition: "clear",
    dataFreshness: "live",
  },
  {
    id: "train1-90m-late",
    label: "Train 1 +90m Delay",
    badge: "50m shortfall",
    firstTrainDelayMinutes: 90,
    secondTrainDelayMinutes: 0,
    requiredTransferMinutes: 20,
    weatherCondition: "moderate_fog",
    dataFreshness: "live",
  },
  {
    id: "both-delayed-90-120",
    label: "Train 1 +90m, Train 2 +120m",
    badge: "+70m buffer",
    firstTrainDelayMinutes: 90,
    secondTrainDelayMinutes: 120,
    requiredTransferMinutes: 20,
    weatherCondition: "dense_fog",
    dataFreshness: "recent",
  },
  {
    id: "telemetry-gap",
    label: "Incomplete Telemetry + Mist",
    badge: "Insufficient data",
    firstTrainDelayMinutes: 35,
    secondTrainDelayMinutes: 0,
    requiredTransferMinutes: 20,
    weatherCondition: "light_mist",
    dataFreshness: "insufficient",
  },
];

export const FOG_MODE_RECOVERY_ALTERNATIVES: RecoveryAlternative[] = [
  {
    id: "rec-kalyan-vasai-intercept",
    strategyType: "intermediate_intercept",
    title: "Alight Early at Kalyan → Cab to Vasai Road Intercept",
    switchingPoint: "Kalyan Junction (48 min before Mumbai terminal)",
    departureTimeLabel: "11:15 AM from Vasai Road (BSR)",
    arrivalTimeLabel: "04:20 AM (+1 day) at New Delhi",
    additionalCostINR: 640,
    timeDeltaLabel: "Saves same-train connection",
    modes: ["indian_railways", "taxi", "indian_railways"],
    summary:
      "Instead of riding Train 1 into Mumbai terminal and missing Train 2, alight at Kalyan and cut across 36 km to intercept the northbound corridor at Vasai Road.",
    applicableWhenStatuses: ["tight", "high_risk", "missed", "insufficient_data"],
    isIllustrativeDemo: true,
  },
  {
    id: "rec-afternoon-paschim",
    strategyType: "next_available_rail",
    title: "Next Available: Afternoon Western Express from Mumbai",
    switchingPoint: "Mumbai Central / Bandra Terminus",
    departureTimeLabel: "12:45 PM departure",
    arrivalTimeLabel: "07:10 AM (+1 day) at New Delhi",
    additionalCostINR: 1480,
    timeDeltaLabel: "+2h 15m later arrival",
    modes: ["mumbai_local", "indian_railways"],
    summary:
      "Continue into Mumbai without rushing, file TDR for missed connecting leg if eligible, and board the 12:45 PM northbound express.",
    applicableWhenStatuses: ["high_risk", "missed", "insufficient_data"],
    isIllustrativeDemo: true,
  },
  {
    id: "rec-metro-flight-bridge",
    strategyType: "multimodal_air_bridge",
    title: "Deadline Saver: Metro Line 1 + Afternoon Flight to Delhi",
    switchingPoint: "Dadar / Ghatkopar Metro Link → BOM T2",
    departureTimeLabel: "02:10 PM flight departure",
    arrivalTimeLabel: "04:20 PM same day at Delhi T3",
    additionalCostINR: 4350,
    timeDeltaLabel: "Reaches same evening",
    modes: ["metro", "flight"],
    summary:
      "Best when next-morning attendance in Delhi is non-negotiable and winter rail fog threatens further overnight delays.",
    applicableWhenStatuses: ["missed", "high_risk"],
    isIllustrativeDemo: true,
  },
];
