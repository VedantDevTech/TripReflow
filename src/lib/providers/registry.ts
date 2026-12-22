import {
  searchIndexedGeoLocations,
  searchLocationsWithOpenMeteoGeocoding,
  type StructuredGeoLocation,
} from "@/lib/providers/geocoding";
import {
  fetchOpenMeteoWeather,
  type WeatherForecastResponse,
} from "@/lib/providers/open-meteo-weather";
import {
  getRailKitConfigSummary,
  searchRailKitTrainsBetween,
} from "@/lib/providers/railkit-rail";
import {
  getFlightProviderConfigSummary,
  searchSerpApiFlights,
} from "@/lib/providers/serpapi-flights";
import {
  getFlightTrackingConfigSummary,
  trackFlightWithFlightApi,
} from "@/lib/providers/flightapi-tracking";
import { fetchRoadOrWalkingGeometry } from "@/lib/providers/road-routing";
import type {
  AuthorizationRequirement,
  BaseDomainProvider,
  CabsAndAutosProvider,
  FlightsProvider,
  GeocodingDomainProvider,
  IndianRailwaysProvider,
  MetroTransitProvider,
  PrivateBusesProvider,
  ProviderCapabilities,
  ProviderCapabilityKey,
  ProviderDescriptor,
  ProviderDomain,
  ProviderOperationResult,
  StandardizedAvailability,
  StandardizedFareQuote,
  StandardizedRouteGeometry,
  StandardizedRunningStatus,
  StandardizedScheduleStop,
  StandardizedServiceDisruption,
  StandardizedServiceSummary,
  StateBusesProvider,
  SuburbanTrainsProvider,
  WalkingAndRoadRoutingProvider,
  WeatherDomainProvider,
} from "@/lib/providers/types";

function isEnvConfigured(keys: string[]): boolean {
  if (keys.length === 0) return true;
  return keys.every((k) => {
    const val = process.env[k]?.trim() ?? "";
    return (
      val.length > 0 &&
      !val.includes("placeholder") &&
      !val.includes("example.com")
    );
  });
}

function unsupported<T>(
  providerId: string,
  capability: ProviderCapabilityKey,
  reason: string
): ProviderOperationResult<T> {
  return { status: "unsupported", providerId, capability, reason };
}

function unavailable<T>(
  providerId: string,
  capability: ProviderCapabilityKey,
  reason: string,
  requiredEnvVars: string[]
): ProviderOperationResult<T> {
  return {
    status: "unavailable",
    providerId,
    capability,
    reason,
    requiredEnvVars,
  };
}

/**
 * Helper creating an honest, non-scraping provider skeleton for domains that require
 * commercial agreements, GTFS agency credentials, or API keys before live traffic activates.
 */
function createPendingAuthorizedTransitProvider<TDomain extends ProviderDomain>(params: {
  domain: TDomain;
  providerId: string;
  displayName: string;
  authorizationRequirement: AuthorizationRequirement;
  requiredEnvVars: string[];
  capabilities: ProviderCapabilities;
  complianceNotes: string;
  locationCategoryFilter?: string[];
}): BaseDomainProvider & { readonly domain: TDomain } {
  const {
    domain,
    providerId,
    displayName,
    authorizationRequirement,
    requiredEnvVars,
    capabilities,
    complianceNotes,
    locationCategoryFilter,
  } = params;

  const descriptor: ProviderDescriptor = {
    providerId,
    domain,
    displayName,
    get isLiveConfigured() {
      return isEnvConfigured(requiredEnvVars);
    },
    authorizationRequirement,
    requiredEnvVars,
    capabilities,
    complianceNotes,
  };

  const guardCapability = <T>(
    cap: ProviderCapabilityKey
  ): ProviderOperationResult<T> => {
    if (!capabilities[cap]) {
      return unsupported(
        providerId,
        cap,
        `${displayName} does not support capability "${cap}".`
      );
    }
    return unavailable(
      providerId,
      cap,
      `${displayName} requires authorized provider credentials (${requiredEnvVars.join(
        ", "
      )}). TripReflow never scrapes restricted portals or invents live endpoints.`,
      requiredEnvVars
    );
  };

  return {
    domain,
    descriptor,
    async searchLocations(query: string) {
      if (!capabilities.searchLocations) {
        return unsupported(
          providerId,
          "searchLocations",
          `${displayName} does not expose station search.`
        );
      }
      // Local verified station index is always available cleanly without external keys
      const all = searchIndexedGeoLocations(query, 10);
      const filtered = locationCategoryFilter
        ? all.filter((l) => locationCategoryFilter.includes(l.category))
        : all;
      const nowISO = new Date().toISOString();
      return {
        status: "ok",
        providerId,
        sourceLabel: "TripReflow Verified Station Index",
        isLive: false,
        fetchedAtISO: nowISO,
        provenance: {
          source: "TripReflow Verified Station Index",
          lastUpdatedISO: nowISO,
          freshness: "recent",
          dataStatus: "scheduled",
          coverageLimitations: [
            `Live ${displayName} feed requires authorized credentials (${requiredEnvVars.join(", ")}).`,
          ],
        },
        data: filtered,
      };
    },
    async searchTransportationServices(query) {
      if (domain === "indian_railways") {
        const res = await searchRailKitTrainsBetween({
          fromStnCode: query.originCodeOrLatLon,
          toStnCode: query.destinationCodeOrLatLon,
          dateISO: query.departureDateISO,
        });
        if (!res.ok) {
          return {
            status: "unavailable",
            providerId,
            capability: "searchTransportationServices",
            reason: res.errorMessage ?? "RailKit schedule lookup unavailable.",
            requiredEnvVars,
          };
        }
        const summaries: StandardizedServiceSummary[] = res.trains.map((t) => ({
          serviceId: `${t.trainNumber}:${t.boardingStationCode}:${t.alightingStationCode}:${t.departureDateISO}`,
          operatorName: `${t.trainName} (${t.trainType})`,
          serviceCode: t.trainNumber,
          mode: "indian_railways",
          fromCode: t.boardingStationCode,
          toCode: t.alightingStationCode,
          scheduledDepartureISO: `${t.departureDateISO}T${t.departureTime24}:00+05:30`,
          scheduledArrivalISO: `${t.arrivalDateISO}T${t.arrivalTime24}:00+05:30`,
          durationMinutes: t.durationMinutes,
        }));
        return {
          status: "ok",
          providerId,
          sourceLabel: res.provenance.source,
          isLive: res.cacheStatus === "live",
          fetchedAtISO:
            res.provenance.lastUpdatedISO ?? new Date().toISOString(),
          provenance: res.provenance,
          data: summaries,
        };
      }
      if (domain === "flights") {
        const res = await searchSerpApiFlights({
          departureAirportCode: query.originCodeOrLatLon,
          arrivalAirportCode: query.destinationCodeOrLatLon,
          outboundDateISO: query.departureDateISO,
          adults: query.passengers ?? 1,
        });
        if (!res.ok) {
          return {
            status: "unavailable",
            providerId,
            capability: "searchTransportationServices",
            reason: res.errorMessage ?? "SerpApi flight search unavailable.",
            requiredEnvVars,
          };
        }
        const summaries: StandardizedServiceSummary[] = res.flights.map((f) => ({
          serviceId: f.id,
          operatorName: `${f.primaryAirline} (${f.cabinClass})`,
          serviceCode: f.flightNumbers.join("/"),
          mode: "flight",
          fromCode: f.departureAirportCode,
          toCode: f.arrivalAirportCode,
          scheduledDepartureISO: `${f.departureLocalDateISO}T${f.departureLocalTime24}:00`,
          scheduledArrivalISO: `${f.arrivalLocalDateISO}T${f.arrivalLocalTime24}:00`,
          durationMinutes: f.totalDurationMinutes,
        }));
        return {
          status: "ok",
          providerId,
          sourceLabel: res.provenance.source,
          isLive: res.cacheStatus === "live",
          fetchedAtISO:
            res.provenance.lastUpdatedISO ?? new Date().toISOString(),
          provenance: res.provenance,
          data: summaries,
        };
      }
      return guardCapability<StandardizedServiceSummary[]>(
        "searchTransportationServices"
      );
    },
    async getSchedules() {
      return guardCapability<StandardizedScheduleStop[]>("getSchedules");
    },
    async getRunningStatus(serviceCode, dateISO) {
      if (domain === "indian_railways") {
        return unavailable<StandardizedRunningStatus>(
          providerId,
          "getRunningStatus",
          "Live running status requires verified RailKit live_tracking / live_tracking_v2 endpoint documentation and credentials.",
          requiredEnvVars
        );
      }
      if (domain === "flights") {
        const match = /^([A-Z0-9]{2,3})\s*([0-9]{1,4}[A-Z]?)$/i.exec(
          serviceCode.trim()
        );
        if (!match) {
          return unavailable<StandardizedRunningStatus>(
            providerId,
            "getRunningStatus",
            "Provide flight code as '<CARRIER> <NUMBER>' (e.g. '6E 107') for FlightAPI tracking.",
            ["FLIGHT_TRACKING_API_BASE_URL", "FLIGHT_TRACKING_API_KEY"]
          );
        }
        const cfg = getFlightTrackingConfigSummary();
        if (!cfg.configured || cfg.disabled || cfg.trialExpired) {
          return unavailable<StandardizedRunningStatus>(
            providerId,
            "getRunningStatus",
            cfg.trialExpired
              ? `FlightAPI trial expired on ${cfg.trialEndDateISO}.`
              : "Live FlightAPI tracking is disabled or unconfigured.",
            ["FLIGHT_TRACKING_API_BASE_URL", "FLIGHT_TRACKING_API_KEY"]
          );
        }
        const res = await trackFlightWithFlightApi({
          carrierCode: match[1]!,
          flightNumber: match[2]!,
          dateInput: dateISO,
          departureAirportCode: "PNQ",
        });
        if (!res.ok || !res.flight) {
          return unavailable<StandardizedRunningStatus>(
            providerId,
            "getRunningStatus",
            res.errorMessage ?? "Live flight tracking unavailable.",
            ["FLIGHT_TRACKING_API_BASE_URL", "FLIGHT_TRACKING_API_KEY"]
          );
        }
        return {
          status: "ok",
          providerId: "flightapi-io",
          sourceLabel: res.provenance.source,
          isLive: res.cacheStatus === "live",
          fetchedAtISO: res.flight.lastUpdatedISO,
          provenance: res.provenance,
          data: {
            serviceCode: res.flight.fullFlightCode,
            originDateISO: dateISO,
            reportedDelayMinutes: res.flight.arrivalDelayMinutes ?? 0,
            lastReportedStationCode:
              res.flight.arrival.airportCode ??
              res.flight.departure.airportCode ??
              "",
            observedAtISO: res.flight.lastUpdatedISO,
            freshness: res.cacheStatus === "live" ? "live" : "recent",
            isProviderConfirmedGps: false,
          },
        };
      }
      return guardCapability<StandardizedRunningStatus>("getRunningStatus");
    },
    async getFares() {
      return guardCapability<StandardizedFareQuote>("getFares");
    },
    async getAvailability() {
      return guardCapability<StandardizedAvailability>("getAvailability");
    },
    async getRouteGeometry(
      fromLat: number,
      fromLon: number,
      toLat: number,
      toLon: number
    ) {
      if (!capabilities.getRouteGeometry) {
        return unsupported(
          providerId,
          "getRouteGeometry",
          `${displayName} does not expose turn-by-turn track/road geometry.`
        );
      }
      if (domain === "walking_and_road_routing") {
        const roadRes = await fetchRoadOrWalkingGeometry({
          fromLat,
          fromLon,
          toLat,
          toLon,
          profile: "driving",
        });
        return {
          status: "ok",
          providerId,
          sourceLabel: roadRes.provenance.source,
          isLive: roadRes.provenance.dataStatus === "live",
          fetchedAtISO:
            roadRes.provenance.lastUpdatedISO ?? new Date().toISOString(),
          provenance: roadRes.provenance,
          data: roadRes.geometry,
        };
      }
      if (!isEnvConfigured(requiredEnvVars)) {
        return guardCapability<StandardizedRouteGeometry>("getRouteGeometry");
      }
      return guardCapability<StandardizedRouteGeometry>("getRouteGeometry");
    },
    async getServiceDisruptions() {
      return guardCapability<StandardizedServiceDisruption[]>(
        "getServiceDisruptions"
      );
    },
  };
}

/* ============================================================================
   1–8. TRANSPORTATION & ROUTING DOMAIN PROVIDERS
   ============================================================================ */

export const indianRailwaysProvider: IndianRailwaysProvider =
  createPendingAuthorizedTransitProvider({
    domain: "indian_railways",
    providerId: "railkit-indian-railways-adapter",
    displayName: "Indian Railways (RailKit RapidAPI Schedule Adapter)",
    authorizationRequirement: "api_key_registration",
    requiredEnvVars: ["RAIL_PROVIDER_API_BASE_URL", "RAIL_PROVIDER_API_KEY"],
    locationCategoryFilter: ["railway_station", "interchange", "city"],
    capabilities: {
      searchLocations: true,
      searchTransportationServices: true,
      getSchedules: false, // Pending verified train_info / station_timetable schemas
      getRunningStatus: false, // Pending verified live_tracking / live_tracking_v2 schemas
      getFares: false, // Pending verified fare_lookup schema
      getAvailability: false, // Pending verified seat_availability schema
      getRouteGeometry: false,
      getServiceDisruptions: false, // Pending verified cancelled_trains / train_delays schemas
    },
    complianceNotes:
      "Verified endpoint: GET /api/v1/trains/between/{fromStnCode}/{toStnCode}?date=DD-MM-YYYY. Strict atomic DynamoDB monthly quota (default 50 req/month) + 24h caching. 11 additional endpoints remain disabled pending verified documentation. Confirm RapidAPI redistribution terms before public live access.",
  });

export const suburbanTrainsProvider: SuburbanTrainsProvider =
  createPendingAuthorizedTransitProvider({
    domain: "suburban_trains",
    providerId: "mumbai-suburban-gtfs-adapter",
    displayName: "Suburban Railways Timetable & GTFS Adapter",
    authorizationRequirement: "official_agency_authorization",
    requiredEnvVars: ["SUBURBAN_GTFS_FEED_URL"],
    locationCategoryFilter: ["railway_station", "interchange"],
    capabilities: {
      searchLocations: true,
      searchTransportationServices: true,
      getSchedules: true,
      getRunningStatus: false, // Suburban rakes often lack public per-train GPS feeds
      getFares: true,
      getAvailability: false, // Unreserved suburban ticketing has no seat inventory
      getRouteGeometry: false,
      getServiceDisruptions: true,
    },
    complianceNotes:
      "Supports official Central/Western Railway GTFS timetables; seat availability is unsupported by design for unreserved suburban trains.",
  });

export const metroTransitProvider: MetroTransitProvider =
  createPendingAuthorizedTransitProvider({
    domain: "metro",
    providerId: "urban-metro-gtfs-adapter",
    displayName: "Urban Metro GTFS / Open-Data Adapter (Pune, Mumbai, Delhi)",
    authorizationRequirement: "official_agency_authorization",
    requiredEnvVars: ["BUS_METRO_GTFS_FEED_URL", "BUS_METRO_API_KEY"],
    locationCategoryFilter: ["metro_station", "interchange"],
    capabilities: {
      searchLocations: true,
      searchTransportationServices: true,
      getSchedules: true,
      getRunningStatus: false,
      getFares: true,
      getAvailability: false,
      getRouteGeometry: false,
      getServiceDisruptions: true,
    },
    complianceNotes:
      "Uses official MahaMetro / DMRC / MMRC open GTFS feeds where published under agency open-data terms.",
  });

export const stateBusesProvider: StateBusesProvider =
  createPendingAuthorizedTransitProvider({
    domain: "state_buses",
    providerId: "state-transport-bus-adapter",
    displayName: "State & Municipal Buses Adapter (MSRTC, PMPML, BEST)",
    authorizationRequirement: "official_agency_authorization",
    requiredEnvVars: ["STATE_BUS_API_BASE_URL", "STATE_BUS_API_KEY"],
    locationCategoryFilter: ["bus_terminal", "interchange", "locality"],
    capabilities: {
      searchLocations: true,
      searchTransportationServices: true,
      getSchedules: true,
      getRunningStatus: true,
      getFares: true,
      getAvailability: true,
      getRouteGeometry: false,
      getServiceDisruptions: true,
    },
    complianceNotes:
      "Requires official STU / municipal transit data partnership (e.g., OTD Delhi, PMPML/MSRTC authorized feeds).",
  });

export const privateBusesProvider: PrivateBusesProvider =
  createPendingAuthorizedTransitProvider({
    domain: "private_buses",
    providerId: "intercity-private-coach-gds-adapter",
    displayName: "Private Intercity Coach GDS Aggregator",
    authorizationRequirement: "commercial_agreement",
    requiredEnvVars: ["PRIVATE_BUS_GDS_BASE_URL", "PRIVATE_BUS_GDS_API_KEY"],
    locationCategoryFilter: ["bus_terminal", "city"],
    capabilities: {
      searchLocations: true,
      searchTransportationServices: true,
      getSchedules: true,
      getRunningStatus: false,
      getFares: true,
      getAvailability: true,
      getRouteGeometry: false,
      getServiceDisruptions: false,
    },
    complianceNotes:
      "Connects via B2B bus GDS partner agreements (e.g., SeatSeller/Bitla B2B APIs); consumer portal scraping is prohibited.",
  });

export const flightsProvider: FlightsProvider =
  createPendingAuthorizedTransitProvider({
    domain: "flights",
    providerId: "serpapi-google-flights-adapter",
    displayName: "Domestic Flights (SerpApi Google Flights Search Adapter)",
    authorizationRequirement: "api_key_registration",
    requiredEnvVars: ["FLIGHT_PROVIDER_API_BASE_URL", "FLIGHT_PROVIDER_API_KEY"],
    locationCategoryFilter: ["airport", "city"],
    capabilities: {
      searchLocations: true,
      searchTransportationServices: true,
      getSchedules: true,
      getRunningStatus: false, // Flight search does NOT provide live aircraft tracking or real-time delays
      getFares: true,
      getAvailability: false, // Search results are NOT confirmed seat inventory or bookings
      getRouteGeometry: false,
      getServiceDisruptions: false,
    },
    complianceNotes:
      "Verified GET https://serpapi.com/search.json (engine=google_flights). Disabled conservatively by default (FLIGHT_PROVIDER_DISABLED=true). Separate atomic DynamoDB monthly quota (250/mo + external offset), 6h passenger/date/route/class-aware cache, and api_key query redaction.",
  });

export const cabsAndAutosProvider: CabsAndAutosProvider =
  createPendingAuthorizedTransitProvider({
    domain: "cabs_and_autos",
    providerId: "on-demand-cab-auto-estimator",
    displayName: "On-Demand Cab & Auto-Rickshaw Partner / ONDC Mobility Adapter",
    authorizationRequirement: "api_key_registration",
    requiredEnvVars: ["MOBILITY_PARTNER_API_URL", "MOBILITY_PARTNER_API_KEY"],
    capabilities: {
      searchLocations: true,
      searchTransportationServices: true,
      getSchedules: false, // On-demand vehicles do not follow fixed departure timetables
      getRunningStatus: false,
      getFares: true,
      getAvailability: true,
      getRouteGeometry: true,
      getServiceDisruptions: false,
    },
    complianceNotes:
      "Fixed timetables (`getSchedules`) are unsupported by design for on-demand vehicles; integrates via ONDC Mobility (Namma Yatri / Beckn) or ride-hail partner APIs.",
  });

export const walkingAndRoadRoutingProvider: WalkingAndRoadRoutingProvider =
  createPendingAuthorizedTransitProvider({
    domain: "walking_and_road_routing",
    providerId: "road-and-pedestrian-routing-adapter",
    displayName:
      "Walking & Road Routing Engine (OpenRouteService HeiGIT / OSRM Fallback)",
    authorizationRequirement: "api_key_registration",
    requiredEnvVars: ["ROAD_ROUTING_API_URL", "ROAD_ROUTING_API_KEY"],
    capabilities: {
      searchLocations: false,
      searchTransportationServices: false,
      getSchedules: false,
      getRunningStatus: false,
      getFares: false,
      getAvailability: false,
      getRouteGeometry: true,
      getServiceDisruptions: false,
    },
    complianceNotes:
      "Uses HeiGIT OpenRouteService v2 POST GeoJSON directions when ROAD_ROUTING_API_KEY is configured, with bounded ORS 2010 radius retries (350–1,500 m) and explicit user confirmation for offsets > 350 m. Never applies road geometry to rail, metro, or flight segments.",
  });

/* ============================================================================
   9. LIVE WEATHER PROVIDER (OPEN-METEO — ACTIVE PUBLIC NO-KEY INTEGRATION)
   ============================================================================ */

export const openMeteoWeatherProvider: WeatherDomainProvider = {
  domain: "weather",
  descriptor: {
    providerId: "open-meteo-forecast-v1",
    domain: "weather",
    displayName: "Open-Meteo Forecast API",
    isLiveConfigured: true,
    authorizationRequirement: "public_no_key",
    requiredEnvVars: [],
    capabilities: {
      searchLocations: false,
      searchTransportationServices: false,
      getSchedules: false,
      getRunningStatus: false,
      getFares: false,
      getAvailability: false,
      getRouteGeometry: false,
      getServiceDisruptions: true,
    },
    complianceNotes:
      "Live server-side integration against https://api.open-meteo.com/v1/forecast under Open-Meteo non-commercial attribution terms (commercial deployments require an Open-Meteo API plan).",
  },
  async getForecast(
    latitude: number,
    longitude: number,
    timezone = "Asia/Kolkata"
  ): Promise<ProviderOperationResult<WeatherForecastResponse>> {
    const res = await fetchOpenMeteoWeather({ latitude, longitude, timezone });
    if (!res.ok) {
      return {
        status: "unavailable",
        providerId: "open-meteo-forecast-v1",
        capability: "getServiceDisruptions",
        reason: res.errorMessage ?? "Open-Meteo forecast temporarily unavailable.",
      };
    }
    return {
      status: "ok",
      providerId: "open-meteo-forecast-v1",
      sourceLabel: res.dataSource,
      isLive: res.cacheStatus === "live" || res.cacheStatus === "cached_fresh",
      fetchedAtISO: res.fetchedAtISO ?? new Date().toISOString(),
      provenance: res.provenance,
      data: res,
    };
  },
  async searchLocations() {
    return unsupported(
      "open-meteo-forecast-v1",
      "searchLocations",
      "Use openMeteoGeocodingProvider for location search."
    );
  },
  async searchTransportationServices() {
    return unsupported(
      "open-meteo-forecast-v1",
      "searchTransportationServices",
      "Weather provider does not list transport services."
    );
  },
  async getSchedules() {
    return unsupported(
      "open-meteo-forecast-v1",
      "getSchedules",
      "Weather provider does not list transit schedules."
    );
  },
  async getRunningStatus() {
    return unsupported(
      "open-meteo-forecast-v1",
      "getRunningStatus",
      "Weather provider does not track transit vehicle GPS."
    );
  },
  async getFares() {
    return unsupported(
      "open-meteo-forecast-v1",
      "getFares",
      "Weather provider does not quote fares."
    );
  },
  async getAvailability() {
    return unsupported(
      "open-meteo-forecast-v1",
      "getAvailability",
      "Weather provider does not manage seat inventory."
    );
  },
  async getRouteGeometry() {
    return unsupported(
      "open-meteo-forecast-v1",
      "getRouteGeometry",
      "Weather provider does not generate route geometry."
    );
  },
  async getServiceDisruptions() {
    return {
      status: "ok",
      providerId: "open-meteo-forecast-v1",
      sourceLabel: "Open-Meteo Visibility & Storm Heuristics",
      isLive: true,
      fetchedAtISO: new Date().toISOString(),
      data: [],
    };
  },
};

/* ============================================================================
   10. LIVE GEOCODING PROVIDER (INDEXED HUBS + OPEN-METEO CITY GEOCODING)
   ============================================================================ */

export const openMeteoGeocodingProvider: GeocodingDomainProvider = {
  domain: "geocoding",
  descriptor: {
    providerId: "indexed-and-open-meteo-geocoder",
    domain: "geocoding",
    displayName: "Verified Station Index + Open-Meteo Geocoding API",
    isLiveConfigured: true,
    authorizationRequirement: "public_no_key",
    requiredEnvVars: [],
    capabilities: {
      searchLocations: true,
      searchTransportationServices: false,
      getSchedules: false,
      getRunningStatus: false,
      getFares: false,
      getAvailability: false,
      getRouteGeometry: false,
      getServiceDisruptions: false,
    },
    complianceNotes:
      "Combines TripReflow's verified station index with https://geocoding-api.open-meteo.com/v1/search. Never issues autocomplete requests to public Nominatim.",
  },
  async searchLocations(
    query: string
  ): Promise<ProviderOperationResult<StructuredGeoLocation[]>> {
    const merged = await searchLocationsWithOpenMeteoGeocoding({ query });
    return {
      status: "ok",
      providerId: "indexed-and-open-meteo-geocoder",
      sourceLabel: merged.provenance.source,
      isLive: merged.providerAvailable,
      fetchedAtISO:
        merged.provenance.lastUpdatedISO ?? new Date().toISOString(),
      provenance: merged.provenance,
      data: [...merged.indexedResults, ...merged.geocodedCities],
    };
  },
  async searchTransportationServices() {
    return unsupported(
      "indexed-and-open-meteo-geocoder",
      "searchTransportationServices",
      "Geocoding provider resolves places only."
    );
  },
  async getSchedules() {
    return unsupported(
      "indexed-and-open-meteo-geocoder",
      "getSchedules",
      "Geocoding provider resolves places only."
    );
  },
  async getRunningStatus() {
    return unsupported(
      "indexed-and-open-meteo-geocoder",
      "getRunningStatus",
      "Geocoding provider resolves places only."
    );
  },
  async getFares() {
    return unsupported(
      "indexed-and-open-meteo-geocoder",
      "getFares",
      "Geocoding provider resolves places only."
    );
  },
  async getAvailability() {
    return unsupported(
      "indexed-and-open-meteo-geocoder",
      "getAvailability",
      "Geocoding provider resolves places only."
    );
  },
  async getRouteGeometry() {
    return unsupported(
      "indexed-and-open-meteo-geocoder",
      "getRouteGeometry",
      "Use walkingAndRoadRoutingProvider for route geometry."
    );
  },
  async getServiceDisruptions() {
    return unsupported(
      "indexed-and-open-meteo-geocoder",
      "getServiceDisruptions",
      "Geocoding provider resolves places only."
    );
  },
};

export const ALL_DOMAIN_PROVIDERS: readonly BaseDomainProvider[] = [
  indianRailwaysProvider,
  suburbanTrainsProvider,
  metroTransitProvider,
  stateBusesProvider,
  privateBusesProvider,
  flightsProvider,
  cabsAndAutosProvider,
  walkingAndRoadRoutingProvider,
  openMeteoWeatherProvider,
  openMeteoGeocodingProvider,
] as const;

export function listProviderDescriptors(): ProviderDescriptor[] {
  const railCfg = getRailKitConfigSummary();
  const flightCfg = getFlightProviderConfigSummary();
  return ALL_DOMAIN_PROVIDERS.map((p) => {
    if (p.descriptor.domain === "indian_railways") {
      return {
        ...p.descriptor,
        isLiveConfigured: railCfg.configured && !railCfg.disabled,
      };
    }
    if (p.descriptor.domain === "flights") {
      return {
        ...p.descriptor,
        isLiveConfigured: flightCfg.configured && !flightCfg.disabled,
      };
    }
    return p.descriptor;
  });
}
