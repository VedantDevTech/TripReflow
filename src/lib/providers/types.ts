import type {
  CandidateRoute,
  DataFreshness,
  SearchModeFilter,
  TravelPreference,
  WeatherCondition,
} from "@/types/journey";

/**
 * Vendor-neutral provider contracts prepared for Phase 2 & Phase 3 integrations
 * (Authorized Rail/Flight/GTFS APIs, Open-Meteo, and DynamoDB shared transit cache).
 */

export interface TransitRouteQuery {
  fromCode: string;
  toCode: string;
  viaCode?: string;
  departureDateISO: string;
  departureTime24: string;
  arriveByTime24?: string;
  passengers: number;
  modeFilter: SearchModeFilter;
  preference: TravelPreference;
}

export interface LiveVehicleTelemetry {
  serviceCode: string;
  reportedDelayMinutes: number;
  lastStationCode: string;
  observedAtISO: string;
  freshness: DataFreshness;
}

export interface CorridorWeatherSnapshot {
  stationCode: string;
  condition: WeatherCondition;
  visibilityMeters: number | null;
  temperatureCelsius: number | null;
  advisoryText: string;
  source: "demo_preset" | "open_meteo";
}

export interface TransitDataProvider {
  readonly providerId: string;
  readonly isLiveFeed: boolean;
  searchInterconnectedRoutes(query: TransitRouteQuery): Promise<CandidateRoute[]>;
  getVehicleTelemetry(serviceCode: string, dateISO: string): Promise<LiveVehicleTelemetry | null>;
}

export interface WeatherIntelligenceProvider {
  readonly providerId: string;
  getCorridorWeather(stationCode: string): Promise<CorridorWeatherSnapshot>;
}
