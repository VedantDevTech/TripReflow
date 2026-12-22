import type {
  ConnectionRiskStatus,
  LocationCategory,
  ReliabilityTier,
  TransportMode,
  TravelPreference,
} from "@/types/journey";

export type SupportedLanguageCode = "en-IN" | "hi-IN" | "mr-IN";
export type ThemePreference = "light" | "dark" | "system";
export type WalkingPacePreference = "relaxed" | "standard" | "brisk";
export type LuggagePreference =
  | "cabin_light"
  | "medium_trolley"
  | "heavy_family";
export type TravelClassPreference =
  | "general"
  | "sleeper"
  | "ac_3tier"
  | "ac_2tier"
  | "economy"
  | "business";
export type JourneyPriorityOption = TravelPreference | "most_reliable";
export type SavedJourneyLifecycleStatus =
  | "saved"
  | "upcoming"
  | "active"
  | "completed"
  | "disrupted";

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
  defaultTravelClass?: TravelClassPreference;
  defaultBudgetINR?: number;
  accessibility: AccessibilityPreferences;
  notifications: NotificationSettings;
  privacy: PrivacyPreferences;
  updatedAtISO: string;
}

/**
 * 3. Saved / Upcoming / Completed Journey Entity (`PK = USER#<sub>`, `SK = JOURNEY#<journeyId>`)
 * Indexed on `GSI1` (`GSI1PK = USER#<sub>#STATUS#<status>`, `GSI1SK = DEP#<departureDateISO>#<departureTime24>#<journeyId>`)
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
  status: SavedJourneyLifecycleStatus;
  riskStatus: ConnectionRiskStatus;
  remainingTransferBufferMinutes: number;
  estimatedTotalExpenseINR: number;
  resilienceScore: number;
  weatherSummary: string;
  modesSummary: TransportMode[];
  reliability: ReliabilityTier;
  totalDistanceKm?: number;
  passengers?: number;
  arrivalDeadlineISO?: string;
  optimizationPreference?: JourneyPriorityOption;
  dataSourceStatus?: "live" | "scheduled" | "estimated" | "simulated";
  dataFreshnessLabel?: string;
  intermediateStops?: string[];
  notes?: string;
  idempotencyKey?: string;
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
  savedAtISO?: string;
}

/**
 * 6. Recent Search Entity (`PK = USER#<sub>`, `SK = SEARCH#<searchedAtISO>#<searchId>`)
 */
export interface RecentSearchRecord {
  ownerSub: string;
  searchId: string;
  originCode: string;
  originName: string;
  destinationCode: string;
  destinationName: string;
  intermediateStopCodes: string[];
  departureDateISO: string;
  departureTime24: string;
  passengers: number;
  preference: JourneyPriorityOption;
  modeFilter: string;
  searchedAtISO: string;
  ttlEpochSeconds?: number;
}

/**
 * 7. Favourite Destination / Route Entity (`PK = USER#<sub>`, `SK = FAVDEST#<locationId>`)
 */
export interface FavouriteDestinationRecord {
  ownerSub: string;
  locationId: string;
  name: string;
  city: string;
  stationCode?: string;
  category: LocationCategory | "route";
  tag: "home" | "work" | "frequent" | "custom";
  routeOriginName?: string;
  routeOriginCode?: string;
  routeDestinationName?: string;
  routeDestinationCode?: string;
  notes?: string;
  createdAtISO: string;
  updatedAtISO: string;
}

/**
 * 8. Notification Preferences Entity (`PK = USER#<sub>`, `SK = NOTIF_PREFS`)
 */
export interface NotificationPreferencesRecord {
  ownerSub: string;
  settings: NotificationSettings;
  alertEmail?: string;
  alertPhoneE164?: string;
  smsConsentGranted: boolean;
  smsConsentTimestampISO?: string;
  quietHoursStart24: string;
  quietHoursEnd24: string;
  updatedAtISO: string;
}

/**
 * 9. Traveller Notification Entity (`PK = USER#<sub>`, `SK = NOTIF#<createdAtISO>#<notifId>`)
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
    | "sleep_impact"
    | "deadline_warning"
    | "decision_window";
  severity: "info" | "warning" | "critical";
  title: string;
  message: string;
  isRead: boolean;
  readAtISO?: string;
  deduplicationKey?: string;
  createdAtISO: string;
  ttlEpochSeconds?: number;
}

export type ExpenseCategory =
  | "rail"
  | "flight"
  | "bus"
  | "metro"
  | "local_cab_auto"
  | "accommodation"
  | "food"
  | "miscellaneous"
  | "recovery_delta";

/**
 * 10. Travel Expense Entity (`PK = USER#<sub>`, `SK = EXPENSE#<dateISO>#<expenseId>`)
 */
export interface TravelExpenseRecord {
  ownerSub: string;
  expenseId: string;
  journeyId?: string;
  category: ExpenseCategory;
  label: string;
  amountINR: number;
  estimatedAmountINR?: number;
  incurredDateISO: string;
  notes?: string;
  isRefundEligible?: boolean;
  createdAtISO?: string;
}

/**
 * 11. Emergency Contact Entity with Mandatory User Consent (`PK = USER#<sub>`, `SK = EMERGENCY_CONTACT#<contactId>`)
 */
export interface EmergencyContactRecord {
  ownerSub: string;
  contactId: string;
  contactName: string;
  relationship: string;
  phoneE164: string;
  email?: string;
  notifyOnSevereDisruption: boolean;
  notifyOnMissedLastConnection: boolean;
  consentGranted: boolean;
  consentStatement: string;
  consentTimestampISO: string;
  createdAtISO: string;
  updatedAtISO: string;
}

/**
 * 12. Journey History / Audit Event Entity (`PK = USER#<sub>`, `SK = HISTORY#<journeyId>#<ts>#<eventId>`)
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
  listJourneysByStatus(
    callerSub: string,
    status: SavedJourneyLifecycleStatus
  ): Promise<SavedJourneyRecord[]>;
  listUpcomingJourneys(callerSub: string): Promise<SavedJourneyRecord[]>;
  listCompletedJourneys(callerSub: string): Promise<SavedJourneyRecord[]>;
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
  updateJourneyStatus(
    callerSub: string,
    journeyId: string,
    status: SavedJourneyLifecycleStatus
  ): Promise<SavedJourneyRecord | null>;
  updateJourneyDetails(
    callerSub: string,
    journeyId: string,
    updates: Partial<
      Pick<
        SavedJourneyRecord,
        "title" | "status" | "notes" | "estimatedTotalExpenseINR" | "arrivalDeadlineISO"
      >
    >
  ): Promise<SavedJourneyRecord | null>;
  duplicateJourney(
    callerSub: string,
    journeyId: string
  ): Promise<SavedJourneyRecord | null>;
  deleteJourney(callerSub: string, journeyId: string): Promise<void>;
  recordRecentSearch(
    callerSub: string,
    search: Omit<RecentSearchRecord, "ownerSub" | "searchedAtISO" | "ttlEpochSeconds">
  ): Promise<RecentSearchRecord>;
  listRecentSearches(
    callerSub: string,
    limit?: number
  ): Promise<RecentSearchRecord[]>;
  deleteRecentSearch(
    callerSub: string,
    searchedAtISO: string,
    searchId: string
  ): Promise<void>;
  clearAllRecentSearches(callerSub: string): Promise<number>;
  upsertFavouriteDestination(
    callerSub: string,
    favourite: Omit<
      FavouriteDestinationRecord,
      "ownerSub" | "createdAtISO" | "updatedAtISO"
    >
  ): Promise<FavouriteDestinationRecord>;
  listFavouriteDestinations(
    callerSub: string
  ): Promise<FavouriteDestinationRecord[]>;
  removeFavouriteDestination(
    callerSub: string,
    locationId: string
  ): Promise<void>;
  saveRecoveryAlternative(
    callerSub: string,
    alternative: Omit<SavedRecoveryAlternativeRecord, "ownerSub" | "savedAtISO">
  ): Promise<SavedRecoveryAlternativeRecord>;
  listSavedRecoveryAlternatives(
    callerSub: string,
    journeyId?: string
  ): Promise<SavedRecoveryAlternativeRecord[]>;
  deleteRecoveryAlternative(
    callerSub: string,
    journeyId: string,
    alternativeId: string
  ): Promise<void>;
  getNotificationPreferences(
    callerSub: string
  ): Promise<NotificationPreferencesRecord | null>;
  upsertNotificationPreferences(
    callerSub: string,
    prefs: Omit<NotificationPreferencesRecord, "ownerSub" | "updatedAtISO">
  ): Promise<NotificationPreferencesRecord>;
  saveNotification(
    callerSub: string,
    notification: Omit<TravellerNotificationRecord, "ownerSub">
  ): Promise<TravellerNotificationRecord>;
  listNotifications(callerSub: string): Promise<TravellerNotificationRecord[]>;
  markNotificationRead(
    callerSub: string,
    createdAtISO: string,
    notificationId: string
  ): Promise<void>;
  markAllNotificationsRead(callerSub: string): Promise<number>;
  recordTravelExpense(
    callerSub: string,
    expense: Omit<TravelExpenseRecord, "ownerSub" | "createdAtISO">
  ): Promise<TravelExpenseRecord>;
  updateTravelExpense(
    callerSub: string,
    previousDateISO: string,
    expense: Omit<TravelExpenseRecord, "ownerSub" | "createdAtISO">
  ): Promise<TravelExpenseRecord>;
  listExpenses(callerSub: string): Promise<TravelExpenseRecord[]>;
  deleteTravelExpense(
    callerSub: string,
    incurredDateISO: string,
    expenseId: string
  ): Promise<void>;
  upsertEmergencyContact(
    callerSub: string,
    contact: Omit<
      EmergencyContactRecord,
      "ownerSub" | "createdAtISO" | "updatedAtISO"
    >
  ): Promise<EmergencyContactRecord>;
  listEmergencyContacts(callerSub: string): Promise<EmergencyContactRecord[]>;
  deleteEmergencyContact(callerSub: string, contactId: string): Promise<void>;
  recordJourneyHistoryEvent(
    callerSub: string,
    event: Omit<JourneyHistoryEventRecord, "ownerSub">
  ): Promise<JourneyHistoryEventRecord>;
  listJourneyHistory(callerSub: string): Promise<JourneyHistoryEventRecord[]>;
}
