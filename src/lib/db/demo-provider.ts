import type {
  JourneyHistoryEventRecord,
  SavedJourneyRecord,
  TravelExpenseRecord,
  TravelPreferencesRecord,
  TravellerNotificationRecord,
  UserProfileRecord,
} from "@/types/account";
import { UnauthorizedOwnershipError } from "@/lib/db/errors";

export const GUEST_DEMO_SUB = "GUEST_DEMO_ISOLATED";

/**
 * Strictly isolated Guest Demonstration Data Provider.
 * Rejects any attempt to read or write real authenticated Cognito accounts so real user
 * data can NEVER leak into or out of the demonstration dataset.
 */
export function assertGuestDemoContext(callerSub: string): void {
  if (callerSub !== GUEST_DEMO_SUB) {
    throw new UnauthorizedOwnershipError(
      "GuestDemoDataProvider is isolated to GUEST_DEMO_ISOLATED and cannot be used for authenticated user accounts."
    );
  }
}

export const GUEST_DEMO_PROFILE: UserProfileRecord = {
  ownerSub: GUEST_DEMO_SUB,
  email: "guest-demo@tripreflow.example",
  fullName: "Guest Traveller (Demo)",
  preferredName: "Guest Explorer",
  homeCity: "Pune",
  preferredLanguage: "en-IN",
  timeZone: "Asia/Kolkata",
  theme: "light",
  onboardingCompleted: true,
  createdAtISO: "2026-12-20T08:00:00.000Z",
  updatedAtISO: "2026-12-20T08:00:00.000Z",
};

export const GUEST_DEMO_PREFERENCES: TravelPreferencesRecord = {
  ownerSub: GUEST_DEMO_SUB,
  preferredModes: [
    "indian_railways",
    "mumbai_local",
    "metro",
    "bus_govt",
    "auto_rickshaw",
    "flight",
  ],
  primaryPriority: "best_overall",
  preferredTransferBufferMinutes: 25,
  walkingPace: "standard",
  luggagePreference: "cabin_light",
  accessibility: {
    stepFreeAccess: false,
    elevatorRequired: false,
    minimalPlatformChanges: true,
    wheelchairAssistance: false,
  },
  notifications: {
    disruptionAlerts: true,
    decisionWindowReminders: true,
    weatherAdvisories: true,
    departureReminders: true,
    quietHoursDuringSleep: true,
    channels: {
      inApp: true,
      email: true,
      sms: false,
    },
  },
  privacy: {
    shareAnonymousDelayTelemetry: false,
    allowLiveJourneyLinkSharing: true,
  },
  updatedAtISO: "2026-12-20T08:00:00.000Z",
};

export const GUEST_DEMO_JOURNEYS: SavedJourneyRecord[] = [
  {
    ownerSub: GUEST_DEMO_SUB,
    journeyId: "demo-fog-pune-delhi",
    title: "Pune → Mumbai → New Delhi (Winter Fog Connection)",
    originName: "Pune Junction",
    originCode: "PUNE",
    destinationName: "New Delhi",
    destinationCode: "NDLS",
    departureDateISO: "2026-12-21",
    departureTime24: "06:15",
    arrivalDateISO: "2026-12-22",
    arrivalTime24: "04:15",
    status: "active",
    riskStatus: "tight",
    remainingTransferBufferMinutes: 15,
    estimatedTotalExpenseINR: 3035,
    resilienceScore: 68,
    weatherSummary: "Moderate morning fog in Lonavala ghat section",
    modesSummary: ["auto_rickshaw", "indian_railways", "walking", "indian_railways"],
    reliability: "high",
    isDemoRecord: true,
    createdAtISO: "2026-12-19T14:20:00.000Z",
    updatedAtISO: "2026-12-20T08:30:00.000Z",
  },
  {
    ownerSub: GUEST_DEMO_SUB,
    journeyId: "demo-iitb-hackathon",
    title: "Mumbai to Pune Overnight Journey (Event Venue, Powai → Office, Pune)",
    originName: "Event Venue, Powai",
    originCode: "POW",
    destinationName: "Office, Pune",
    destinationCode: "VMN",
    departureDateISO: "2026-12-21",
    departureTime24: "22:05",
    arrivalDateISO: "2026-12-22",
    arrivalTime24: "08:31",
    status: "upcoming",
    riskStatus: "safe",
    remainingTransferBufferMinutes: 27,
    estimatedTotalExpenseINR: 1125,
    resilienceScore: 82,
    weatherSummary: "Clear night; light morning mist in Pune",
    modesSummary: [
      "auto_rickshaw",
      "mumbai_local",
      "indian_railways",
      "bus_govt",
      "metro",
    ],
    reliability: "high",
    isDemoRecord: true,
    createdAtISO: "2026-12-19T18:10:00.000Z",
    updatedAtISO: "2026-12-20T09:00:00.000Z",
  },
  {
    ownerSub: GUEST_DEMO_SUB,
    journeyId: "demo-nashik-bengaluru",
    title: "Nashik Road → Thane Hub → Bengaluru Airport",
    originName: "Nashik Road",
    originCode: "NK",
    destinationName: "Bengaluru Airport",
    destinationCode: "BLR",
    departureDateISO: "2026-12-27",
    departureTime24: "07:10",
    arrivalDateISO: "2026-12-27",
    arrivalTime24: "13:45",
    status: "upcoming",
    riskStatus: "safe",
    remainingTransferBufferMinutes: 85,
    estimatedTotalExpenseINR: 4890,
    resilienceScore: 89,
    weatherSummary: "Clear skies across Western & Southern air corridor",
    modesSummary: ["indian_railways", "taxi", "flight"],
    reliability: "high",
    isDemoRecord: true,
    createdAtISO: "2026-12-20T07:45:00.000Z",
    updatedAtISO: "2026-12-20T07:45:00.000Z",
  },
];

export const GUEST_DEMO_NOTIFICATIONS: TravellerNotificationRecord[] = [
  {
    ownerSub: GUEST_DEMO_SUB,
    notificationId: "notif-demo-1",
    journeyId: "demo-fog-pune-delhi",
    category: "fog_advisory",
    severity: "warning",
    title: "Winter fog slowing trains near Lonavala (Sample)",
    message:
      "Morning visibility is below 900m on the ghat stretch. Expect 20–35 minutes of extra running time into Mumbai.",
    isRead: false,
    createdAtISO: "2026-12-20T08:45:00.000Z",
  },
  {
    ownerSub: GUEST_DEMO_SUB,
    notificationId: "notif-demo-2",
    journeyId: "demo-fog-pune-delhi",
    category: "connection_risk",
    severity: "critical",
    title: "Connecting train transfer getting tight (Sample)",
    message:
      "Your Mumbai Central transfer cushion has narrowed to 15 minutes. Decide before Kalyan Junction (09:12 AM) whether to switch early.",
    isRead: false,
    createdAtISO: "2026-12-20T08:52:00.000Z",
  },
  {
    ownerSub: GUEST_DEMO_SUB,
    notificationId: "notif-demo-3",
    journeyId: "demo-fog-pune-delhi",
    category: "alternative_available",
    severity: "info",
    title: "Alternative connection option via Kalyan → Vasai Road (Sample)",
    message:
      "Connecting cab route (+₹640 est.) reaches Vasai Road 32 minutes before Train 12951 departs; subject to boarding-point modification rules and operator availability.",
    isRead: false,
    createdAtISO: "2026-12-20T08:54:00.000Z",
  },
  {
    ownerSub: GUEST_DEMO_SUB,
    notificationId: "notif-demo-4",
    journeyId: "demo-iitb-hackathon",
    category: "departure_reminder",
    severity: "info",
    title: "Departure reminder: Leave Event Venue, Powai by 10:05 PM (Sample)",
    message:
      "Leaving on time keeps a 27-minute transfer window at Thane for your 11:20 PM Pune Express.",
    isRead: true,
    createdAtISO: "2026-12-20T07:30:00.000Z",
  },
  {
    ownerSub: GUEST_DEMO_SUB,
    notificationId: "notif-demo-5",
    journeyId: "demo-iitb-hackathon",
    category: "sleep_impact",
    severity: "warning",
    title: "Available rest tip for your Mumbai to Pune overnight journey (Sample)",
    message:
      "If your evening event runs past 10:30 PM, your home rest duration drops below 3 hours—consider taking an early morning AC coach instead.",
    isRead: true,
    createdAtISO: "2026-12-20T06:15:00.000Z",
  },
];

export const GUEST_DEMO_EXPENSES: TravelExpenseRecord[] = [
  {
    ownerSub: GUEST_DEMO_SUB,
    expenseId: "exp-1",
    journeyId: "demo-fog-pune-delhi",
    category: "rail",
    label: "Pune → Mumbai → New Delhi Rail Tickets (Sample)",
    amountINR: 2740,
    incurredDateISO: "2026-12-21",
    isRefundEligible: true,
  },
  {
    ownerSub: GUEST_DEMO_SUB,
    expenseId: "exp-2",
    journeyId: "demo-fog-pune-delhi",
    category: "local_cab_auto",
    label: "Pune Station Auto & Delhi Venue Drop (Sample)",
    amountINR: 295,
    incurredDateISO: "2026-12-21",
  },
  {
    ownerSub: GUEST_DEMO_SUB,
    expenseId: "exp-3",
    journeyId: "demo-iitb-hackathon",
    category: "rail",
    label: "Mumbai Suburban + Thane–Pune Express (Sample)",
    amountINR: 700,
    incurredDateISO: "2026-12-21",
  },
  {
    ownerSub: GUEST_DEMO_SUB,
    expenseId: "exp-4",
    journeyId: "demo-iitb-hackathon",
    category: "metro",
    label: "PMPML Bus + Pune Metro Aqua Line (Sample)",
    amountINR: 55,
    incurredDateISO: "2026-12-22",
  },
  {
    ownerSub: GUEST_DEMO_SUB,
    expenseId: "exp-5",
    journeyId: "demo-iitb-hackathon",
    category: "local_cab_auto",
    label: "Powai, Home & Office, Pune Auto Rides (Sample)",
    amountINR: 370,
    incurredDateISO: "2026-12-22",
  },
  {
    ownerSub: GUEST_DEMO_SUB,
    expenseId: "exp-6",
    journeyId: "demo-nashik-bengaluru",
    category: "flight",
    label: "Mumbai T2 → Bengaluru Flight Ticket (Sample)",
    amountINR: 4100,
    incurredDateISO: "2026-12-27",
  },
  {
    ownerSub: GUEST_DEMO_SUB,
    expenseId: "exp-7",
    journeyId: "demo-nashik-bengaluru",
    category: "rail",
    label: "Nashik Road → Thane Morning Express (Sample)",
    amountINR: 280,
    incurredDateISO: "2026-12-27",
  },
  {
    ownerSub: GUEST_DEMO_SUB,
    expenseId: "exp-8",
    journeyId: "demo-nashik-bengaluru",
    category: "local_cab_auto",
    label: "Thane → Mumbai T2 Connecting Cab (Sample)",
    amountINR: 510,
    incurredDateISO: "2026-12-27",
  },
];

export const GUEST_DEMO_HISTORY: JourneyHistoryEventRecord[] = [
  {
    ownerSub: GUEST_DEMO_SUB,
    eventId: "hist-1",
    journeyId: "demo-fog-pune-delhi",
    eventType: "simulation_completed",
    title: "Delay simulation tested (+55m winter fog)",
    detail: "Verified Kalyan → Vasai Road connecting cab saves New Delhi arrival.",
    occurredAtISO: "2026-12-20T09:05:00.000Z",
  },
  {
    ownerSub: GUEST_DEMO_SUB,
    eventId: "hist-2",
    journeyId: "demo-fog-pune-delhi",
    eventType: "delay_recorded",
    title: "25m morning fog slowdown noted near Lonavala",
    detail: "Mumbai Central transfer cushion updated from 40m to 15m.",
    occurredAtISO: "2026-12-20T08:50:00.000Z",
  },
  {
    ownerSub: GUEST_DEMO_SUB,
    eventId: "hist-3",
    journeyId: "demo-fog-pune-delhi",
    eventType: "alternative_selected",
    title: "Bookmarked Kalyan → Vasai Road backup connection",
    detail: "Decision reminder set for 08:37 AM before Kalyan arrival.",
    occurredAtISO: "2026-12-20T08:35:00.000Z",
  },
  {
    ownerSub: GUEST_DEMO_SUB,
    eventId: "hist-4",
    journeyId: "demo-iitb-hackathon",
    eventType: "route_updated",
    title: "Added 3h 40m home rest stop to Mumbai to Pune overnight journey",
    detail: "Kept total spend at ₹1,125 within ₹1,500 travel budget.",
    occurredAtISO: "2026-12-19T21:15:00.000Z",
  },
  {
    ownerSub: GUEST_DEMO_SUB,
    eventId: "hist-5",
    journeyId: "demo-nashik-bengaluru",
    eventType: "journey_created",
    title: "Created connected Nashik → Bengaluru trip",
    detail: "Combined rail, hub cab, and flight where no direct train ran.",
    occurredAtISO: "2026-12-19T18:00:00.000Z",
  },
];

export function getGuestDemoSnapshot(callerSub = GUEST_DEMO_SUB) {
  assertGuestDemoContext(callerSub);
  return {
    profile: GUEST_DEMO_PROFILE,
    preferences: GUEST_DEMO_PREFERENCES,
    journeys: GUEST_DEMO_JOURNEYS,
    notifications: GUEST_DEMO_NOTIFICATIONS,
    expenses: GUEST_DEMO_EXPENSES,
    history: GUEST_DEMO_HISTORY,
  };
}
