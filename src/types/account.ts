import type {
  ConnectionRiskStatus,
  ReliabilityTier,
  TransportMode,
  TravelPreference,
} from "@/types/journey";

export type SupportedLanguageCode = "en-IN" | "hi-IN" | "mr-IN";
export type ThemePreference = "light" | "dark" | "system";
export type WalkingPacePreference = "relaxed" | "standard" | "brisk";
export type LuggagePreference = "cabin_light" | "medium_trolley" | "heavy_family";
export type JourneyPriorityOption =
  | TravelPreference
  | "most_reliable";

export interface AccessibilityPreferences {
  stepFreeAccess: boolean;
  elevatorRequired: boolean;
  minimalPlatformChanges: boolean;
  wheelchairAssistance: boolean;
}

export interface NotificationSettings {
  disruptionAlerts: boolean;
  decisionWindowReminders: boolean;
  weatherAdvisories: boolean;
  departureReminders: boolean;
  quietHoursDuringSleep: boolean;
  channels: {
    inApp: boolean;
    email: boolean;
    sms: boolean;
  };
}

export interface PrivacyPreferences {
  shareAnonymousDelayTelemetry: boolean;
  allowLiveJourneyLinkSharing: boolean;
}

/**
 * 1. User Profile Entity (`PK = USER#<sub>`, `SK = PROFILE`)
 */
export interface UserProfileRecord {
  ownerSub: string;
  email: string;
  fullName: string;
  preferredName: string;
  homeCity: string;
  preferredLanguage: SupportedLanguageCode;
  timeZone: string;
  theme: ThemePreference;
  onboardingCompleted: boolean;
  createdAtISO: string;
  updatedAtISO: string;
}

/**
 * 2. Travel Preferences Entity (`PK = USER#<sub>`, `SK = PREFERENCES`)
 */
export interface TravelPreferencesRecord {
  ownerSub: string;
  preferredModes: TransportMode[];
  primaryPriority: JourneyPriorityOption;
  preferredTransferBufferMinutes: number;
  walkingPace: WalkingPacePreference;
  luggagePreference: LuggagePreference;
  accessibility: AccessibilityPreferences;
  notifications: NotificationSettings;
  privacy: PrivacyPreferences;
  updatedAtISO: string;
}

/**
 * 3. Saved Journey Entity (`PK = USER#<sub>`, `SK = JOURNEY#<journeyId>`)
 */
export interface SavedJourneyRecord {
  ownerSub: string;
  journeyId: string;
  title: string;
  originName: string;
  originCode: string;
  destinationName: string;
  destinationCode: string;
  departureDateISO: string;
  departureTime24: string;
  arrivalDateISO: string;
  arrivalTime24: string;
  status: "upcoming" | "active" | "completed" | "disrupted";
  riskStatus: ConnectionRiskStatus;
  remainingTransferBufferMinutes: number;
  estimatedTotalExpenseINR: number;
  resilienceScore: number;
  weatherSummary: string;
  modesSummary: TransportMode[];
  reliability: ReliabilityTier;
  isDemoRecord?: boolean;
  createdAtISO: string;
  updatedAtISO: string;
}

/**
 * 4. Journey Segment Entity (`PK = USER#<sub>`, `SK = JOURNEY#<journeyId>#SEG#<seq>`)
 */
export interface JourneySegmentRecord {
  ownerSub: string;
  journeyId: string;
  segmentId: string;
  sequence: number;
  mode: TransportMode | "rest_window";
  operatorName: string;
  serviceCode?: string;
  fromName: string;
  fromCode: string;
  toName: string;
  toCode: string;
  scheduledDepartureISO: string;
  predictedDepartureISO: string;
  scheduledArrivalISO: string;
  predictedArrivalISO: string;
  delayMinutes: number;
  durationMinutes: number;
  estimatedCostINR: number;
  platformOrGate?: string;
  status: "completed" | "in_transit" | "upcoming" | "at_risk" | "recovered";
}

/**
 * 5. Saved Recovery Alternative Entity (`PK = USER#<sub>`, `SK = JOURNEY#<journeyId>#REC#<altId>`)
 */
export interface SavedRecoveryAlternativeRecord {
  ownerSub: string;
  journeyId: string;
  alternativeId: string;
  title: string;
  switchingStationName: string;
  switchingStationCode: string;
  departureTimeLabel: string;
  arrivalTimeLabel: string;
  additionalCostINR: number;
  decisionDeadlineLabel: string;
  modes: TransportMode[];
  isSelected: boolean;
  summary: string;
}

/**
 * 6. Traveller Notification Entity (`PK = USER#<sub>`, `SK = NOTIF#<createdAtISO>#<notifId>`)
 */
export interface TravellerNotificationRecord {
  ownerSub: string;
  notificationId: string;
  journeyId?: string;
  category:
    | "fog_advisory"
    | "connection_risk"
    | "alternative_available"
    | "departure_reminder"
    | "sleep_impact";
  severity: "info" | "warning" | "critical";
  title: string;
  message: string;
  isRead: boolean;
  createdAtISO: string;
}

/**
 * 7. Travel Expense Entity (`PK = USER#<sub>`, `SK = EXPENSE#<dateISO>#<expenseId>`)
 */
export interface TravelExpenseRecord {
  ownerSub: string;
  expenseId: string;
  journeyId?: string;
  category: "rail" | "flight" | "bus" | "metro" | "local_cab_auto" | "recovery_delta";
  label: string;
  amountINR: number;
  incurredDateISO: string;
  isRefundEligible?: boolean;
}

/**
 * 8. Journey History / Audit Event Entity (`PK = USER#<sub>`, `SK = HISTORY#<journeyId>#<ts>#<eventId>`)
 */
export interface JourneyHistoryEventRecord {
  ownerSub: string;
  eventId: string;
  journeyId?: string;
  eventType:
    | "journey_created"
    | "route_updated"
    | "alternative_selected"
    | "delay_recorded"
    | "simulation_completed";
  title: string;
  detail: string;
  occurredAtISO: string;
}

/**
 * Typed Repository Contract enforcing Cognito `sub` ownership on every operation.
 */
export interface TravelDataRepository {
  readonly isConfigured: boolean;
  getUserProfile(callerSub: string): Promise<UserProfileRecord | null>;
  upsertUserProfile(
    callerSub: string,
    profile: Omit<UserProfileRecord, "ownerSub" | "createdAtISO" | "updatedAtISO">
  ): Promise<UserProfileRecord>;
  getTravelPreferences(callerSub: string): Promise<TravelPreferencesRecord | null>;
  upsertTravelPreferences(
    callerSub: string,
    prefs: Omit<TravelPreferencesRecord, "ownerSub" | "updatedAtISO">
  ): Promise<TravelPreferencesRecord>;
  listJourneys(callerSub: string): Promise<SavedJourneyRecord[]>;
  getJourneyWithDetails(
    callerSub: string,
    journeyId: string
  ): Promise<{
    journey: SavedJourneyRecord;
    segments: JourneySegmentRecord[];
    recoveryAlternatives: SavedRecoveryAlternativeRecord[];
  } | null>;
  saveJourney(
    callerSub: string,
    journey: Omit<SavedJourneyRecord, "ownerSub" | "createdAtISO" | "updatedAtISO">,
    segments: Omit<JourneySegmentRecord, "ownerSub">[]
  ): Promise<SavedJourneyRecord>;
  deleteJourney(callerSub: string, journeyId: string): Promise<void>;
  listNotifications(callerSub: string): Promise<TravellerNotificationRecord[]>;
  listExpenses(callerSub: string): Promise<TravelExpenseRecord[]>;
  listJourneyHistory(callerSub: string): Promise<JourneyHistoryEventRecord[]>;
}
