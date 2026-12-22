import { redirect } from "next/navigation";
import {
  getServerSession,
  getTemporarySessionAccountState,
} from "@/lib/auth/session";
import { DEFAULT_TRAVEL_PREFERENCES } from "@/config/preferences-options";
import { dynamoTravelRepository } from "@/lib/db/dynamodb-repository";
import { isDynamoUnavailableError } from "@/lib/db/errors";
import type {
  FavouriteDestinationRecord,
  JourneyHistoryEventRecord,
  RecentSearchRecord,
  SavedJourneyRecord,
  TravelExpenseRecord,
  TravelPreferencesRecord,
  TravellerNotificationRecord,
  UserProfileRecord,
} from "@/types/account";

export interface AuthenticatedWorkspaceSnapshot {
  dynamoConfigured: boolean;
  profile: UserProfileRecord;
  preferences: TravelPreferencesRecord;
  journeys: SavedJourneyRecord[];
  favourites: FavouriteDestinationRecord[];
  recentSearches: RecentSearchRecord[];
  notifications: TravellerNotificationRecord[];
  expenses: TravelExpenseRecord[];
  history: JourneyHistoryEventRecord[];
}

/**
 * Loads the authenticated user's private workspace state strictly scoped to `session.sub`.
 * Never falls back to `GuestDemoDataProvider` — authenticated users without saved trips
 * see honest empty states.
 */
export async function requireAuthenticatedWorkspace(): Promise<AuthenticatedWorkspaceSnapshot> {
  const session = await getServerSession();
  if (!session) {
    redirect("/login?next=%2Fdashboard");
  }

  const nowISO = new Date().toISOString();
  const fallbackProfile: UserProfileRecord = {
    ownerSub: session.sub,
    email: session.email,
    fullName: session.name,
    preferredName: session.name,
    homeCity: "",
    preferredLanguage: "en-IN",
    timeZone: "Asia/Kolkata",
    theme: "light",
    onboardingCompleted: session.onboardingCompleted,
    createdAtISO: nowISO,
    updatedAtISO: nowISO,
  };

  const fallbackPreferences: TravelPreferencesRecord = {
    ownerSub: session.sub,
    ...DEFAULT_TRAVEL_PREFERENCES,
    updatedAtISO: nowISO,
  };

  if (!dynamoTravelRepository.isConfigured) {
    const tempState = await getTemporarySessionAccountState(session.sub);
    return {
      dynamoConfigured: false,
      profile: tempState?.profile ?? fallbackProfile,
      preferences: tempState?.preferences ?? fallbackPreferences,
      journeys: [],
      favourites: [],
      recentSearches: [],
      notifications: [],
      expenses: [],
      history: [],
    };
  }

  try {
    const [
      profile,
      preferences,
      journeys,
      favourites,
      recentSearches,
      notifications,
      expenses,
      history,
    ] = await Promise.all([
      dynamoTravelRepository.getUserProfile(session.sub),
      dynamoTravelRepository.getTravelPreferences(session.sub),
      dynamoTravelRepository.listJourneys(session.sub),
      dynamoTravelRepository.listFavouriteDestinations(session.sub),
      dynamoTravelRepository.listRecentSearches(session.sub, 15),
      dynamoTravelRepository.listNotifications(session.sub),
      dynamoTravelRepository.listExpenses(session.sub),
      dynamoTravelRepository.listJourneyHistory(session.sub),
    ]);

    return {
      dynamoConfigured: true,
      profile: profile ?? fallbackProfile,
      preferences: preferences ?? fallbackPreferences,
      journeys,
      favourites,
      recentSearches,
      notifications,
      expenses,
      history,
    };
  } catch (err) {
    if (isDynamoUnavailableError(err)) {
      const tempState = await getTemporarySessionAccountState(session.sub);
      return {
        dynamoConfigured: false,
        profile: tempState?.profile ?? fallbackProfile,
        preferences: tempState?.preferences ?? fallbackPreferences,
        journeys: [],
        favourites: [],
        recentSearches: [],
        notifications: [],
        expenses: [],
        history: [],
      };
    }
    throw err;
  }
}
