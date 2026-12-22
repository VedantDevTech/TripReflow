import type { StructuredGeoLocation } from "@/lib/providers/geocoding";
import type { WeatherForecastResponse } from "@/lib/providers/open-meteo-weather";
import type {
  AlternativeSeatAvailability,
  DataFreshness,
  SearchModeFilter,
  TransportMode,
  TravelPreference,
  WeatherCondition,
} from "@/types/journey";

export type ProviderDataStatus =
  | "live"
  | "scheduled"
  | "estimated"
  | "simulated";

export interface ProviderDataProvenance {
  source: string;
  lastUpdatedISO: string | null;
  freshness: DataFreshness;
  dataStatus: ProviderDataStatus;
  coverageLimitations: string[];
}

/**
 * Standardized outcome envelope for all external transportation, routing, weather,
 * and geocoding providers. Never invents endpoints or scrapes restricted portals.
 */
export type ProviderOperationResult<T> =
  | {
      status: "ok";
      providerId: string;
      sourceLabel: string;
      isLive: boolean;
      fetchedAtISO: string;
      provenance?: ProviderDataProvenance;
      data: T;
    }
  | {
      status: "unsupported";
      providerId: string;
      capability: ProviderCapabilityKey;
      reason: string;
    }
  | {
      status: "unavailable";
      providerId: string;
      capability: ProviderCapabilityKey;
      reason: string;
      requiredEnvVars?: string[];
    };

export type ProviderDomain =
  | "indian_railways"
  | "suburban_trains"
  | "metro"
  | "state_buses"
  | "private_buses"
  | "flights"
  | "cabs_and_autos"
  | "walking_and_road_routing"
  | "weather"
  | "geocoding";

export type ProviderCapabilityKey =
  | "searchLocations"
  | "searchTransportationServices"
  | "getSchedules"
  | "getRunningStatus"
  | "getFares"
  | "getAvailability"
  | "getRouteGeometry"
  | "getServiceDisruptions";

export type AuthorizationRequirement =
  | "public_no_key"
  | "api_key_registration"
  | "commercial_agreement"
  | "official_agency_authorization";

export interface ProviderCapabilities {
  searchLocations: boolean;
  searchTransportationServices: boolean;
  getSchedules: boolean;
  getRunningStatus: boolean;
  getFares: boolean;
  getAvailability: boolean;
  getRouteGeometry: boolean;
  getServiceDisruptions: boolean;
}

export interface ProviderDescriptor {
  providerId: string;
  domain: ProviderDomain;
  displayName: string;
  isLiveConfigured: boolean;
  authorizationRequirement: AuthorizationRequirement;
  requiredEnvVars: string[];
  capabilities: ProviderCapabilities;
  complianceNotes: string;
}

export interface StandardizedServiceSummary {
  serviceId: string;
  operatorName: string;
  serviceCode: string;
  mode: TransportMode;
  fromCode: string;
  toCode: string;
  scheduledDepartureISO: string;
  scheduledArrivalISO: string;
  durationMinutes: number;
}

export interface StandardizedScheduleStop {
  stationCode: string;
  stationName: string;
  sequence: number;
  scheduledArrival24?: string;
  scheduledDeparture24?: string;
  platform?: string;
}

export interface StandardizedRunningStatus {
  serviceCode: string;
  originDateISO: string;
  reportedDelayMinutes: number;
  lastReportedStationCode: string;
  observedAtISO: string;
  freshness: DataFreshness;
  isProviderConfirmedGps: boolean;
}

export interface StandardizedFareQuote {
  serviceId: string;
  currency: "INR";
  amountINR: number;
  pricingModel: "per_passenger" | "per_vehicle";
  fareClass?: string;
}

export interface StandardizedAvailability {
  serviceId: string;
  status: AlternativeSeatAvailability;
  availableCount: number | null;
  bookingCutoffMinutes: number;
}

export interface StandardizedRouteGeometry {
  geometryType: "schematic_station_arc" | "road_polyline" | "rail_shape";
  coordinatesLatLon: [number, number][];
  distanceKm: number;
  durationMinutes: number;
}

export interface StandardizedServiceDisruption {
  disruptionId: string;
  severity: "info" | "warning" | "critical";
  affectedCorridor: string;
  headline: string;
  reportedAtISO: string;
}

export interface ServiceSearchQuery {
  originCodeOrLatLon: string;
  destinationCodeOrLatLon: string;
  departureDateISO: string;
  passengers?: number;
}

/**
 * Base contract implemented by each of the 10 transportation & geospatial domain providers.
 */
export interface BaseDomainProvider {
  readonly descriptor: ProviderDescriptor;
  searchLocations(
    query: string
  ): Promise<ProviderOperationResult<StructuredGeoLocation[]>>;
  searchTransportationServices(
    query: ServiceSearchQuery
  ): Promise<ProviderOperationResult<StandardizedServiceSummary[]>>;
  getSchedules(
    serviceCode: string,
    dateISO: string
  ): Promise<ProviderOperationResult<StandardizedScheduleStop[]>>;
  getRunningStatus(
    serviceCode: string,
    dateISO: string
  ): Promise<ProviderOperationResult<StandardizedRunningStatus>>;
  getFares(
    serviceId: string,
    passengers: number
  ): Promise<ProviderOperationResult<StandardizedFareQuote>>;
  getAvailability(
    serviceId: string,
    dateISO: string
  ): Promise<ProviderOperationResult<StandardizedAvailability>>;
  getRouteGeometry(
    fromLat: number,
    fromLon: number,
    toLat: number,
    toLon: number
  ): Promise<ProviderOperationResult<StandardizedRouteGeometry>>;
  getServiceDisruptions(
    corridorOrCity?: string
  ): Promise<ProviderOperationResult<StandardizedServiceDisruption[]>>;
}

export interface IndianRailwaysProvider extends BaseDomainProvider {
  readonly domain: "indian_railways";
}
export interface SuburbanTrainsProvider extends BaseDomainProvider {
  readonly domain: "suburban_trains";
}
export interface MetroTransitProvider extends BaseDomainProvider {
  readonly domain: "metro";
}
export interface StateBusesProvider extends BaseDomainProvider {
  readonly domain: "state_buses";
}
export interface PrivateBusesProvider extends BaseDomainProvider {
  readonly domain: "private_buses";
}
export interface FlightsProvider extends BaseDomainProvider {
  readonly domain: "flights";
}
export interface CabsAndAutosProvider extends BaseDomainProvider {
  readonly domain: "cabs_and_autos";
}
export interface WalkingAndRoadRoutingProvider extends BaseDomainProvider {
  readonly domain: "walking_and_road_routing";
}
export interface WeatherDomainProvider extends BaseDomainProvider {
  readonly domain: "weather";
  getForecast(
    latitude: number,
    longitude: number,
    timezone?: string
  ): Promise<ProviderOperationResult<WeatherForecastResponse>>;
}
export interface GeocodingDomainProvider extends BaseDomainProvider {
  readonly domain: "geocoding";
}

// Preserved legacy Phase 1/2 types for backwards compatibility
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

export interface CorridorWeatherSnapshot {
  stationCode: string;
  condition: WeatherCondition;
  visibilityMeters: number | null;
  temperatureCelsius: number | null;
  advisoryText: string;
  source: "demo_preset" | "open_meteo";
}
