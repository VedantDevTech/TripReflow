/**
 * Canonical domain types for TripReflow (Modules 01–27).
 * Designed with strict TypeScript types so UI, business logic, and future AWS/provider
 * adapters share an unambiguous contract.
 */

export type TransportMode =
  | "indian_railways"
  | "mumbai_local"
  | "metro"
  | "bus_govt"
  | "bus_private"
  | "flight"
  | "taxi"
  | "shared_cab"
  | "auto_rickshaw"
  | "walking"
  | "personal_vehicle";

export type SearchModeFilter = "all" | "trains" | "flights" | "buses" | "metro";

export type TravelPreference =
  | "best_overall"
  | "cheapest"
  | "fastest"
  | "minimum_transfers"
  | "shortest_distance"
  | "maximum_rest";

export type WeatherCondition = "clear" | "light_mist" | "moderate_fog" | "dense_fog";

export type DataFreshness = "live" | "recent" | "stale" | "insufficient";

export type ConnectionRiskStatus =
  | "safe"
  | "tight"
  | "high_risk"
  | "missed"
  | "insufficient_data";

export type ReliabilityTier = "high" | "moderate" | "variable";

export interface StationHub {
  id: string;
  code: string;
  name: string;
  city: string;
  state: string;
  supportedModes: TransportMode[];
  nearbyHubCodes?: string[];
  isDemoSupported: boolean;
}

export interface JourneyLeg {
  id: string;
  mode: TransportMode;
  operator: string;
  serviceCode?: string;
  fromStation: string;
  fromCode: string;
  toStation: string;
  toCode: string;
  departureTime24: string;
  departureDayOffset?: number;
  arrivalTime24: string;
  arrivalDayOffset?: number;
  durationMinutes: number;
  distanceKm: number;
  estimatedFareINR: number;
  platformNote?: string;
  isPersonalBlock?: boolean;
}

export interface CandidateRoute {
  id: string;
  originCity: string;
  destinationCity: string;
  viaSummary: string;
  isDirectAvailable: boolean;
  modeCombinationLabel: string;
  primaryFilterCategory: SearchModeFilter[];
  legs: JourneyLeg[];
  totalDurationMinutes: number;
  totalCostINR: number;
  totalDistanceKm: number;
  transferCount: number;
  minimumTransferMarginMinutes: number;
  restOpportunityMinutes: number;
  reliability: ReliabilityTier;
  reliabilityReason: string;
  recommendedFor: TravelPreference[];
  recommendedBadge?: string;
  estimatedEmissionsKgCo2?: number;
  isIllustrativeDemo: true;
}

export interface FogSimulatorPreset {
  id: string;
  corridorTitle: string;
  leg1: {
    trainNumber: string;
    trainName: string;
    from: string;
    fromCode: string;
    to: string;
    toCode: string;
    scheduledArrival24: string;
    scheduledArrivalDayOffset?: number;
    platform: string;
  };
  leg2: {
    trainNumber: string;
    trainName: string;
    from: string;
    fromCode: string;
    to: string;
    toCode: string;
    scheduledDeparture24: string;
    scheduledDepartureDayOffset?: number;
    platform: string;
  };
  defaultPlatformTransferMinutes: number;
}

export interface TransferSimulationInput {
  scheduledArrival24: string;
  scheduledArrivalDayOffset?: number;
  scheduledDeparture24: string;
  scheduledDepartureDayOffset?: number;
  firstTrainDelayMinutes: number;
  secondTrainDelayMinutes: number;
  requiredTransferMinutes: number;
  weatherCondition: WeatherCondition;
  dataFreshness: DataFreshness;
}

export interface TransferSimulationResult {
  scheduledArrivalMinutes: number;
  scheduledDepartureMinutes: number;
  effectiveArrivalMinutes: number;
  effectiveDepartureMinutes: number;
  effectiveArrivalFormatted: string;
  effectiveArrivalDayBadge: string | null;
  effectiveDepartureFormatted: string;
  effectiveDepartureDayBadge: string | null;
  availableTransferMinutes: number;
  requiredTransferMinutes: number;
  remainingBufferMinutes: number;
  isShortfall: boolean;
  shortfallMinutes: number;
  bufferSummaryLabel: string;
  recommendedSafetyMarginMinutes: number;
  riskStatus: ConnectionRiskStatus;
  riskLabel: string;
  dataConfidenceLabel: string;
  dataConfidenceDescription: string;
  weatherImpactNote: string;
  recoveryRecommendation: {
    headline: string;
    actionType: "continue_planned" | "prepare_fast_transfer" | "switch_intermediate" | "rebook_onward" | "verify_live_board";
    explanation: string;
    lastSafeDecisionNote: string;
  };
}

export interface RecoveryAlternative {
  id: string;
  strategyType: "intermediate_intercept" | "next_available_rail" | "multimodal_air_bridge" | "intercity_bus_connect";
  title: string;
  switchingPoint: string;
  departureTimeLabel: string;
  arrivalTimeLabel: string;
  additionalCostINR: number;
  timeDeltaLabel: string;
  modes: TransportMode[];
  summary: string;
  applicableWhenStatuses: ConnectionRiskStatus[];
  isIllustrativeDemo: true;
}

export interface MissionItineraryStep {
  id: string;
  stepNumber: number;
  nodeTitle: string;
  subtitle: string;
  startTimeLabel: string;
  endTimeLabel: string;
  durationMinutes: number;
  mode: TransportMode | "rest_window";
  costINR: number;
  bufferNote: string;
  category: "transit" | "rest" | "milestone";
}

export interface DigitalTwinNode {
  id: string;
  station: string;
  code: string;
  legLabel: string;
  mode: TransportMode | "rest_window";
  scheduledTime: string;
  predictedTime: string;
  delayMinutes: number;
  status: "completed" | "active" | "propagated_delay" | "at_risk" | "recovered";
  note: string;
}

export interface DigitalTwinScenario {
  id: "normal" | "disrupted";
  label: string;
  corridorName: string;
  resilienceScore: number;
  resilienceBand: "High Resilience" | "Guarded — Recovery Ready";
  resilienceExplanation: string;
  decisionWindowCountdown: string;
  decisionStation: string;
  personalScheduleAdjustment: string;
  changeHistoryNote: string;
  nodes: DigitalTwinNode[];
  recoveryOption?: {
    title: string;
    via: string;
    extraCostINR: number;
    arrivalImpact: string;
  };
}
