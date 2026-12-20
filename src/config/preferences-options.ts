import type {
  JourneyPriorityOption,
  LuggagePreference,
  SupportedLanguageCode,
  ThemePreference,
  TravelPreferencesRecord,
  WalkingPacePreference,
} from "@/types/account";
import type { TransportMode } from "@/types/journey";

export interface OnboardingModeOption {
  id: string;
  label: string;
  description: string;
  mappedModes: TransportMode[];
}

export const ONBOARDING_MODE_OPTIONS: OnboardingModeOption[] = [
  {
    id: "railways",
    label: "Railways",
    description: "Long-distance express, superfast & Vande Bharat trains",
    mappedModes: ["indian_railways"],
  },
  {
    id: "local_trains",
    label: "Local trains",
    description: "Suburban rail corridors (Central, Western & Harbour lines)",
    mappedModes: ["mumbai_local"],
  },
  {
    id: "metro",
    label: "Metro",
    description: "City metro lines for predictable urban transfers",
    mappedModes: ["metro"],
  },
  {
    id: "flights",
    label: "Flights",
    description: "Domestic air connections when rail margins run short",
    mappedModes: ["flight"],
  },
  {
    id: "buses",
    label: "Buses",
    description: "State transport (MSRTC/PMPML) & intercity AC coaches",
    mappedModes: ["bus_govt", "bus_private"],
  },
  {
    id: "cabs",
    label: "Cabs",
    description: "Point-to-point & shared cabs for hub-to-hub bridges",
    mappedModes: ["taxi", "shared_cab"],
  },
  {
    id: "autos",
    label: "Auto-rickshaws",
    description: "Fast first-mile & last-mile station drops",
    mappedModes: ["auto_rickshaw"],
  },
  {
    id: "walking",
    label: "Walking",
    description: "Short platform, skywalk & nearby interchange transfers",
    mappedModes: ["walking"],
  },
  {
    id: "personal_vehicle",
    label: "Personal vehicle",
    description: "Drive & park at origin railheads or airports",
    mappedModes: ["personal_vehicle"],
  },
];

export const JOURNEY_PRIORITY_OPTIONS: {
  value: JourneyPriorityOption;
  label: string;
  description: string;
}[] = [
  {
    value: "best_overall",
    label: "Balanced",
    description: "Best mix of arrival time, transfer cushion, and total cost",
  },
  {
    value: "cheapest",
    label: "Cheapest",
    description: "Lowest total door-to-door spend across all legs",
  },
  {
    value: "fastest",
    label: "Fastest",
    description: "Shortest total elapsed travel time",
  },
  {
    value: "minimum_transfers",
    label: "Minimum transfers",
    description: "Fewer vehicle & platform switches along the way",
  },
  {
    value: "maximum_rest",
    label: "Maximum rest",
    description: "Protects uninterrupted overnight sleep & home breaks",
  },
  {
    value: "most_reliable",
    label: "Most reliable",
    description: "Wider transfer buffers & weather-resilient corridors",
  },
  {
    value: "shortest_distance",
    label: "Shortest distance",
    description: "Most direct geographic corridor",
  },
];

export const LANGUAGE_OPTIONS: {
  value: SupportedLanguageCode;
  label: string;
  nativeLabel: string;
}[] = [
  { value: "en-IN", label: "English (India)", nativeLabel: "English" },
  { value: "hi-IN", label: "Hindi", nativeLabel: "हिन्दी" },
  { value: "mr-IN", label: "Marathi", nativeLabel: "मराठी" },
];

export const TIMEZONE_OPTIONS = [
  { value: "Asia/Kolkata", label: "India Standard Time (Asia/Kolkata, GMT+5:30)" },
  { value: "Asia/Dubai", label: "Gulf Standard Time (Asia/Dubai, GMT+4:00)" },
  { value: "Asia/Singapore", label: "Singapore Time (Asia/Singapore, GMT+8:00)" },
  { value: "Europe/London", label: "UK Time (Europe/London, GMT+0:00)" },
  { value: "UTC", label: "Coordinated Universal Time (UTC)" },
];

export const WALKING_PACE_OPTIONS: {
  value: WalkingPacePreference;
  label: string;
  detail: string;
}[] = [
  {
    value: "relaxed",
    label: "Relaxed pace",
    detail: "Adds +8 min extra platform transfer time",
  },
  {
    value: "standard",
    label: "Standard pace",
    detail: "Uses standard station transfer durations",
  },
  {
    value: "brisk",
    label: "Brisk pace",
    detail: "Comfortable with quick foot-overbridge transfers",
  },
];

export const LUGGAGE_OPTIONS: {
  value: LuggagePreference;
  label: string;
  detail: string;
}[] = [
  {
    value: "cabin_light",
    label: "Backpack / Cabin bag",
    detail: "Easy stairs, metro gates & quick auto hops",
  },
  {
    value: "medium_trolley",
    label: "Check-in trolley",
    detail: "Prefers escalators & wider transfer margins",
  },
  {
    value: "heavy_family",
    label: "Multiple / Family bags",
    detail: "Prioritizes minimal changes & cab/platform assistance",
  },
];

export const THEME_OPTIONS: {
  value: ThemePreference;
  label: string;
  detail: string;
}[] = [
  { value: "light", label: "Light", detail: "Crisp daylight interface (Default)" },
  { value: "dark", label: "Dark", detail: "Low-glare midnight navy workspace" },
  { value: "system", label: "System", detail: "Matches your device appearance" },
];

export const DEFAULT_TRAVEL_PREFERENCES: Omit<
  TravelPreferencesRecord,
  "ownerSub" | "updatedAtISO"
> = {
  preferredModes: [
    "indian_railways",
    "mumbai_local",
    "metro",
    "bus_govt",
    "bus_private",
    "auto_rickshaw",
    "walking",
  ],
  primaryPriority: "best_overall",
  preferredTransferBufferMinutes: 25,
  walkingPace: "standard",
  luggagePreference: "cabin_light",
  accessibility: {
    stepFreeAccess: false,
    elevatorRequired: false,
    minimalPlatformChanges: false,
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
};
