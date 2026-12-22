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

export type RouteObjectiveCategory =
  | "recommended"
  | "cheapest"
  | "fastest"
  | "minimum_transfers"
  | "minimum_distance"
  | "most_reliable"
  | "maximum_rest"
  | "lowest_emissions";

export type WeatherCondition = "clear" | "light_mist" | "moderate_fog" | "dense_fog";

export type DataFreshness = "live" | "recent" | "stale" | "insufficient";

export type ConnectionRiskStatus =
  | "safe"
  | "tight"
  | "high_risk"
  | "missed"
  | "insufficient_data";

export type ReliabilityTier = "high" | "moderate" | "variable";

export type LocationCategory =
  | "city"
  | "railway_station"
  | "bus_terminal"
  | "airport"
  | "metro_station"
  | "locality"
  | "interchange"
  | "landmark"
  | "educational_institution"
  | "office"
  | "hotel"
  | "custom_pin";

export type LocationDataSource =
  | "verified_station_index"
  | "approximate_demo_home"
  | "open_meteo_geocoding"
  | "user_custom_pin";

export interface NearbyTerminalConnector {
  targetLocationId: string;
  targetName: string;
  targetCode: string;
  mode: TransportMode;
  durationMinutes: number;
  distanceKm: number;
  estimatedFareINR: number;
  pricingModel: "per_passenger" | "per_vehicle";
  vehicleCapacity?: number;
  summary: string;
}

export type PassengerAccessPointType =
  | "terminal_curb"
  | "station_entrance"
  | "pickup_dropoff_zone"
  | "bus_bay"
  | "metro_gate";

export interface PassengerAccessPoint {
  latitude: number;
  longitude: number;
  label: string;
  accessType: PassengerAccessPointType;
  /** True only for verified public entrances, curbs, pickup/drop-off zones or bays */
  isVerifiedPublicAccess: boolean;
  sourceNote: string;
}

export interface StationHub {
  id: string;
  code: string;
  name: string;
  normalizedName: string;
  category: LocationCategory;
  city: string;
  parentCityId: string;
  state: string;
  country?: string;
  /** Geographical reference centroid / landmark coordinate (may sit on airfield/track footprint) */
  latitude?: number;
  longitude?: number;
  /** Separate verified public passenger entrance, curb, pickup or drop-off coordinate for road routing */
  passengerAccess?: PassengerAccessPoint;
  dataSource?: LocationDataSource;
  isApproximateDemoLocation?: boolean;
  aliases: string[];
  supportedModes: TransportMode[];
  nearbyHubCodes?: string[];
  nearbyConnectors?: NearbyTerminalConnector[];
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
  /** Pricing basis: per_passenger (rail/bus/flight/metro) vs per_vehicle (auto up to 3, cab up to 4) */
  pricingModel?: "per_passenger" | "per_vehicle";
  vehicleCapacity?: number;
  platformNote?: string;
  isPersonalBlock?: boolean;
}

export interface CandidateRoute {
  id: string;
  originCity: string;
  destinationCity: string;
  /** Exact origin terminal/station location IDs where this route begins */
  originLocationIds?: string[];
  /** Exact destination terminal/station location IDs where this route terminates */
  destinationLocationIds?: string[];
  viaSummary: string;
  /** Intermediate hub names/codes visited along this route for stopover matching */
  intermediateHubs?: string[];
  /** Days of week this route operates (0 = Sun ... 6 = Sat). Defaults to daily [0..6]. */
  operatingDaysOfWeek?: number[];
  isDirectAvailable: boolean;
  modeCombinationLabel: string;
  primaryFilterCategory: SearchModeFilter[];
  legs: JourneyLeg[];
  totalDurationMinutes: number;
  /** Base 1-passenger door-to-door cost in INR */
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

export interface EvaluatedLegSchedule {
  leg: JourneyLeg;
  departureDateISO: string;
  departureFormatted: string;
  arrivalDateISO: string;
  arrivalFormatted: string;
  departureOffsetMinutes: number;
  arrivalOffsetMinutes: number;
  groupLegFareINR: number;
  pricingAllocationNote: string;
}

export interface EvaluatedCandidateRoute extends CandidateRoute {
  passengers: number;
  departureDateISO: string;
  arrivalDateISO: string;
  firstDepartureOffsetMinutes: number;
  finalArrivalOffsetMinutes: number;
  finalArrivalFormatted: string;
  totalGroupCostINR: number;
  averageCostPerPassengerINR: number;
  deadlineBufferMinutes: number | null;
  estimatedEmissionsKgCo2: number;
  winningObjectives?: RouteObjectiveCategory[];
  transferInstructions?: string[];
  legSchedules: EvaluatedLegSchedule[];
}

export type RouteInfeasibilityCode =
  | "missed_arrival_deadline"
  | "departs_before_requested_time"
  | "missing_intermediate_stop"
  | "mode_filter_mismatch"
  | "non_operating_day"
  | "exceeds_budget"
  | "accessibility_mismatch";

export interface InfeasibleCandidateRoute extends EvaluatedCandidateRoute {
  infeasibilityCodes: RouteInfeasibilityCode[];
  infeasibilityReasons: string[];
  /** Positive minutes by which the route exceeds the user's arrival deadline (null if deadline satisfied or not set) */
  deadlineShortfallMinutes: number | null;
  /** Positive minutes before requested departure time when this service leaves */
  departureWindowShortfallMinutes: number | null;
}

export interface ConnectingTerminalTransfer {
  direction: "origin_access" | "destination_egress";
  fromLocationId: string;
  fromName: string;
  fromCode: string;
  toLocationId: string;
  toName: string;
  toCode: string;
  mode: TransportMode;
  durationMinutes: number;
  distanceKm: number;
  groupCostINR: number;
  summary: string;
}

export interface NearbyStationRouteAlternative {
  route: EvaluatedCandidateRoute;
  originConnector: ConnectingTerminalTransfer | null;
  destinationConnector: ConnectingTerminalTransfer | null;
  connectingDurationMinutes: number;
  connectingDistanceKm: number;
  connectingGroupCostINR: number;
  adjustedTotalDurationMinutes: number;
  adjustedTotalDistanceKm: number;
  adjustedTransferCount: number;
  adjustedTotalGroupCostINR: number;
  explanation: string;
}

export interface JourneyCheckpoint {
  code: string;
  name: string;
  sequence: number;
  scheduledTime24: string;
  scheduledDayOffset?: number;
}

export interface TrainScheduledStop {
  code: string;
  name: string;
  scheduledDeparture24: string;
  scheduledDayOffset?: number;
  /** Whether commercial passenger boarding is permitted at this halt */
  commercialBoardingAllowed: boolean;
  /** Whether boarding with an upstream-origin ticket requires prior boarding-point modification or fresh ticket */
  requiresBoardingPointChangeFromOrigin?: boolean;
}

export interface FogSimulatorPreset {
  id: string;
  corridorTitle: string;
  checkpoints: JourneyCheckpoint[];
  defaultCurrentPositionCode: string;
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
    scheduledStops?: TrainScheduledStop[];
  };
  defaultPlatformTransferMinutes: number;
}

export type AlternativeSeatAvailability =
  | "available"
  | "limited"
  | "waitlisted"
  | "sold_out";

export interface RecoveryAlternative {
  id: string;
  strategyType:
    | "intermediate_intercept"
    | "next_available_rail"
    | "multimodal_air_bridge"
    | "intercity_bus_connect";
  title: string;
  switchingPoint: string;
  switchingStationCode: string;
  switchingStationSequence: number;
  /** Scheduled time when Leg 1 reaches switchingStationCode ("HH:mm") */
  stationScheduledArrival24: string;
  stationScheduledDayOffset?: number;
  /** Alternative's scheduled departure ("HH:mm") from its boarding point */
  alternativeDeparture24: string;
  alternativeDepartureDayOffset?: number;
  /** True if this alternative intercepts the same Train 2 (so Train 2 delays shift its departure too) */
  tracksSecondTrainDelay?: boolean;
  /** Final destination arrival ("HH:mm") */
  destinationArrival24: string;
  destinationArrivalDayOffset?: number;
  /** Physical transfer time from switchingStationCode to alternative boarding point */
  transferDurationMinutes: number;
  /** Minimum minutes before alternative departure required to book/confirm ticket or cab */
  bookingCutoffMinutes: number;
  /** Minimum station/airport gate reporting lead time before alternative departure */
  reportingLeadMinutes: number;
  departureTimeLabel: string;
  arrivalTimeLabel: string;
  /** Base additional cost per passenger (or per vehicle if shared cab) in INR */
  additionalCostINR: number;
  pricingModel?: "per_passenger" | "per_vehicle";
  vehicleCapacity?: number;
  seatAvailabilityStatus: AlternativeSeatAvailability;
  availableSeatsCount: number;
  timeDeltaLabel: string;
  modes: TransportMode[];
  summary: string;
  applicableWhenStatuses: ConnectionRiskStatus[];
  /** Shared failure correlation group (e.g., same feeder train or same ghat rail corridor) */
  corridorDependencyGroup?: string;
  /** True if this option still rides a disrupted primary feeder segment past an earlier switch */
  usesDisruptedFeeder?: boolean;
  /** Distinguish fixed-schedule departures from on-demand cab/auto legs */
  scheduleType?: "fixed_schedule" | "on_demand_bridge";
  /** Station code where this alternative boards the intercepted onward train (validated against leg2 scheduledStops) */
  interceptBoardingStationCode?: string;
  /** True when boarding a downstream halt on an upstream-booked ticket requires boarding-station change or fresh ticket */
  requiresBoardingPointVerification?: boolean;
  additionalDistanceKm?: number;
  transfersCount?: number;
  restOpportunityMinutes?: number;
  reliability?: ReliabilityTier;
  bookingStatusLabel?: string;
  isIllustrativeDemo: true;
}

export type DecisionBindingConstraint =
  | "station_arrival"
  | "transfer_and_reporting"
  | "booking_cutoff"
  | "expired"
  | "unavailable";

export interface DecisionWindowEvaluation {
  alternativeId: string | null;
  alternativeTitle: string | null;
  decisionDeadlineMinutes: number | null;
  decisionDeadlineFormatted: string | null;
  decisionDeadlineDayBadge: string | null;
  currentReferenceMinutes: number;
  minutesRemainingToDecide: number | null;
  uncertaintyBufferMinutes: number;
  bindingConstraint: DecisionBindingConstraint;
  isExpired: boolean;
  summaryNote: string;
}

export type RecoveryInfeasibilityReasonCode =
  | "unreachable_station"
  | "already_departed"
  | "insufficient_transfer_or_reporting_time"
  | "decision_cutoff_passed"
  | "exceeds_arrival_deadline"
  | "exceeds_budget"
  | "unavailable_inventory"
  | "unscheduled_or_restricted_boarding_stop";

export type IntermediateBoardingRuleStatus =
  | "not_applicable"
  | "verified_halt_conditional_boarding"
  | "rejected_no_scheduled_halt"
  | "rejected_boarding_prohibited";

export interface EvaluatedRecoveryAlternative {
  alternative: RecoveryAlternative;
  isFeasible: boolean;
  isRecommendedPrimary: boolean;
  passengers: number;
  baseJourneyGroupCostINR: number;
  alternativeTotalGroupCostINR: number;
  totalAdditionalCostINR: number;
  arrivalAtSwitchMinutes: number;
  arrivalAtSwitchFormatted: string;
  effectiveAlternativeDepartureMinutes: number;
  effectiveAlternativeDepartureFormatted: string;
  effectiveDestinationArrivalMinutes: number;
  effectiveDestinationArrivalFormatted: string;
  transferSlackMinutes: number;
  timeSavedVsNextBestMinutes: number;
  additionalDistanceKm: number;
  transfersCount: number;
  restOpportunityMinutes: number;
  reliability: ReliabilityTier;
  isDependentAlternative: boolean;
  sharedFailureGroup: string | null;
  sharedFailureWarning: string | null;
  boardingRuleStatus: IntermediateBoardingRuleStatus;
  boardingRuleWarning: string | null;
  inventoryDisclosureLabel: string;
  requiresExplicitBudgetApproval: boolean;
  decisionDeadlineMinutes: number;
  decisionDeadlineFormatted: string;
  minutesRemainingToDecide: number;
  bindingConstraint: DecisionBindingConstraint;
  infeasibilityCodes: RecoveryInfeasibilityReasonCode[];
  infeasibilityNotes: string[];
  deadlineShortfallMinutes: number | null;
  budgetOverrunINR: number | null;
}

export interface StayAboardComparison {
  stayAboardStationName: string;
  stayAboardArrivalFormatted: string;
  stayAboardTransferMarginMinutes: number;
  stayAboardFeasibleForOriginalConnection: boolean;
  stayAboardSummary: string;
  switchEarlyAlternativeId: string | null;
  switchEarlyStationName: string | null;
  switchEarlyArrivalAtDestinationFormatted: string | null;
  switchEarlyExtraCostINR: number | null;
  recommendedStrategy: "stay_aboard" | "switch_early" | "rebook_from_terminal";
  rationale: string;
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
  /** Current passenger position along Leg 1 (e.g. "PUNE", "LNL", "KYN", "TNA", "DDR", "MMCT") */
  currentPositionCode?: string;
  /** Optional explicit current clock minutes from Day 0 midnight; otherwise derived from checkpoint + Leg 1 delay */
  currentClockMinutes?: number;
  /** Optional passenger count for recovery inventory & cost checks (defaults to 1) */
  passengers?: number;
  /** Optional extra-spend ceiling in INR for recovery evaluation */
  maxExtraBudgetINR?: number;
  /** Optional destination arrival deadline in minutes from Day 0 midnight */
  destinationArrivalDeadlineMinutes?: number;
  /** Optional candidate recovery alternatives to compute alternative-specific Last Safe Decision Window */
  candidateAlternatives?: RecoveryAlternative[];
  /** Optional Leg 1 checkpoints for position resolution */
  checkpoints?: JourneyCheckpoint[];
}

export interface OvernightWaitingOption {
  id: string;
  hubName: string;
  hubCode: string;
  facilityType: "station_retiring_room" | "waiting_lounge" | "nearby_transit_hotel";
  title: string;
  estimatedStayCostINR: number;
  suggestedNextDepartureLabel: string;
  safetyAndBookingNote: string;
  dataStatus: "simulated";
}

export interface OriginalJourneyBaselineComparison {
  corridorLabel: string;
  scheduledInterchangeArrivalFormatted: string;
  scheduledOnwardDepartureFormatted: string;
  originalDestinationArrivalFormatted: string;
  originalBaseGroupCostINR: number;
  statusSummary: string;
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
  /** Explicit positive deficit minutes when transfer buffer < 0 (0 otherwise) */
  transferBufferDeficitMinutes: number;
  isShortfall: boolean;
  shortfallMinutes: number;
  bufferSummaryLabel: string;
  recommendedSafetyMarginMinutes: number;
  uncertaintyBufferMinutes: number;
  riskStatus: ConnectionRiskStatus;
  riskLabel: string;
  /** Structured explanation of why the connection is safe, tight, high-risk, or missed */
  riskExplanationReasons: string[];
  connectingTrainAlreadyDeparted: boolean;
  originalJourneyComparison: OriginalJourneyBaselineComparison;
  overnightWaitingOptions: OvernightWaitingOption[];
  nextActionChecklist: string[];
  dataConfidenceLabel: string;
  dataConfidenceDescription: string;
  weatherImpactNote: string;
  decisionWindow: DecisionWindowEvaluation;
  evaluatedAlternatives: EvaluatedRecoveryAlternative[];
  recoveryRecommendation: {
    headline: string;
    actionType:
      | "continue_planned"
      | "prepare_fast_transfer"
      | "switch_intermediate"
      | "rebook_onward"
      | "verify_live_board"
      | "no_viable_recovery";
    explanation: string;
    lastSafeDecisionNote: string;
  };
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
