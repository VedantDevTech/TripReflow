import { DEMO_STATIONS } from "@/data/demo/stations";
import { suggestLocations } from "@/features/routing/route-engine";
import { validateGeographicCoordinates } from "@/lib/providers/open-meteo-weather";
import type { ProviderDataProvenance } from "@/lib/providers/types";
import type {
  LocationCategory,
  LocationDataSource,
  StationHub,
  TransportMode,
} from "@/types/journey";

export const OPEN_METEO_GEOCODING_URL =
  "https://geocoding-api.open-meteo.com/v1/search";

const GEOCODE_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const GEOCODE_TIMEOUT_MS = 5000;

export interface StructuredGeoLocation {
  id: string;
  name: string;
  category: LocationCategory;
  city: string;
  state: string;
  country: string;
  latitude: number;
  longitude: number;
  stationCode?: string;
  aliases: string[];
  supportedTransportModes: TransportMode[];
  dataSource: LocationDataSource;
  isApproximateDemoLocation?: boolean;
  isTransitRouteCatalogSupported: boolean;
}

const geocodeCache = new Map<
  string,
  { results: StructuredGeoLocation[]; storedAt: number }
>();
const inFlightGeocode = new Map<string, Promise<StructuredGeoLocation[]>>();

export function stationHubToGeoLocation(
  hub: StationHub
): StructuredGeoLocation | null {
  if (
    typeof hub.latitude !== "number" ||
    typeof hub.longitude !== "number" ||
    !Number.isFinite(hub.latitude) ||
    !Number.isFinite(hub.longitude)
  ) {
    return null;
  }

  return {
    id: hub.id,
    name: hub.name,
    category: hub.category,
    city: hub.city,
    state: hub.state,
    country: hub.country ?? "India",
    latitude: hub.latitude,
    longitude: hub.longitude,
    stationCode: hub.code,
    aliases: hub.aliases,
    supportedTransportModes: hub.supportedModes,
    dataSource: hub.dataSource ?? "verified_station_index",
    isApproximateDemoLocation: hub.isApproximateDemoLocation,
    isTransitRouteCatalogSupported: hub.isDemoSupported,
  };
}

/**
 * Creates a structured custom map pin location from user click / manual coordinates.
 * Never performs silent city substitution.
 */
export function createCustomPinLocation(params: {
  latitude: number;
  longitude: number;
  label?: string;
  role?: "origin" | "destination" | "waypoint";
}): StructuredGeoLocation | null {
  const valid = validateGeographicCoordinates(
    params.latitude,
    params.longitude
  );
  if (!valid.valid) return null;

  const latRounded = Number(valid.lat.toFixed(5));
  const lonRounded = Number(valid.lon.toFixed(5));
  const defaultTitle =
    params.label?.trim() ||
    `Custom Pin (${latRounded.toFixed(4)}°N, ${lonRounded.toFixed(4)}°E)`;

  return {
    id: `custom-pin-${latRounded}-${lonRounded}`,
    name: defaultTitle,
    category: "custom_pin",
    city: "Custom Map Coordinates",
    state: "",
    country: "",
    latitude: latRounded,
    longitude: lonRounded,
    aliases: [],
    supportedTransportModes: ["walking", "auto_rickshaw", "taxi", "personal_vehicle"],
    dataSource: "user_custom_pin",
    isTransitRouteCatalogSupported: false,
  };
}

/**
 * Local indexed autocomplete across verified stations, airports, metro stops,
 * campuses, offices, and cities (zero external network calls; never touches Nominatim).
 */
export function searchIndexedGeoLocations(
  query: string,
  limit = 10
): StructuredGeoLocation[] {
  const matches = suggestLocations(DEMO_STATIONS, query, limit * 2);
  const out: StructuredGeoLocation[] = [];
  for (const m of matches) {
    const converted = stationHubToGeoLocation(m);
    if (converted) {
      out.push(converted);
      if (out.length >= limit) break;
    }
  }
  return out;
}

/**
 * Searches Open-Meteo's official Geocoding API (`https://geocoding-api.open-meteo.com/v1/search`)
 * for cities and regional places, combined with local indexed stations.
 * Complies strictly with Open-Meteo usage policies and never calls public Nominatim autocomplete.
 */
export async function searchLocationsWithOpenMeteoGeocoding(params: {
  query: string;
  limit?: number;
  fetchImpl?: typeof fetch;
}): Promise<{
  indexedResults: StructuredGeoLocation[];
  geocodedCities: StructuredGeoLocation[];
  providerAvailable: boolean;
  provenance: ProviderDataProvenance;
}> {
  const rawQuery = params.query.trim();
  const limit = Math.min(15, Math.max(1, params.limit ?? 8));
  const indexedResults = searchIndexedGeoLocations(rawQuery, limit);
  const nowISO = new Date().toISOString();

  if (rawQuery.length < 2) {
    return {
      indexedResults,
      geocodedCities: [],
      providerAvailable: true,
      provenance: {
        source: "TripReflow Verified Station Index",
        lastUpdatedISO: nowISO,
        freshness: "live",
        dataStatus: "scheduled",
        coverageLimitations: [
          "Queries shorter than 2 characters search local verified stations only.",
        ],
      },
    };
  }

  const cacheKey = `${rawQuery.toLowerCase()}:${limit}`;
  const now = Date.now();
  const cached = geocodeCache.get(cacheKey);
  if (cached && now - cached.storedAt < GEOCODE_CACHE_TTL_MS) {
    return {
      indexedResults,
      geocodedCities: cached.results,
      providerAvailable: true,
      provenance: {
        source: "TripReflow Verified Station Index + Open-Meteo Geocoding API",
        lastUpdatedISO: new Date(cached.storedAt).toISOString(),
        freshness: "live",
        dataStatus: "live",
        coverageLimitations: [
          "Open-Meteo geocoding resolves cities and airports; transit timetable search requires verified corridor coverage.",
        ],
      },
    };
  }

  const existing = inFlightGeocode.get(cacheKey);
  if (existing) {
    const deduped = await existing;
    return {
      indexedResults,
      geocodedCities: deduped,
      providerAvailable: true,
      provenance: {
        source: "TripReflow Verified Station Index + Open-Meteo Geocoding API",
        lastUpdatedISO: nowISO,
        freshness: "live",
        dataStatus: "live",
        coverageLimitations: [
          "Open-Meteo geocoding resolves cities and airports; transit timetable search requires verified corridor coverage.",
        ],
      },
    };
  }

  const fetchFn = params.fetchImpl ?? fetch;
  const baseUrl =
    process.env.OPEN_METEO_GEOCODING_URL?.trim() || OPEN_METEO_GEOCODING_URL;

  const task = (async (): Promise<{
    items: StructuredGeoLocation[];
    available: boolean;
  }> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), GEOCODE_TIMEOUT_MS);
    try {
      const url = new URL(baseUrl);
      url.searchParams.set("name", rawQuery);
      url.searchParams.set("count", String(limit));
      url.searchParams.set("language", "en");
      url.searchParams.set("format", "json");

      const res = await fetchFn(url.toString(), {
        headers: { Accept: "application/json" },
        signal: controller.signal,
        cache: "no-store",
      });
      clearTimeout(timer);

      if (!res.ok) {
        return { items: [], available: false };
      }

      const json = (await res.json()) as {
        results?: {
          id?: number;
          name?: string;
          latitude?: number;
          longitude?: number;
          admin1?: string;
          country?: string;
          feature_code?: string;
        }[];
      };

      const rawItems = Array.isArray(json.results) ? json.results : [];
      const existingCoords = new Set(
        indexedResults.map(
          (i) => `${i.latitude.toFixed(1)}:${i.longitude.toFixed(1)}`
        )
      );

      const mapped: StructuredGeoLocation[] = [];
      for (const item of rawItems) {
        if (
          typeof item.name !== "string" ||
          typeof item.latitude !== "number" ||
          typeof item.longitude !== "number"
        ) {
          continue;
        }
        const coordBucket = `${item.latitude.toFixed(1)}:${item.longitude.toFixed(1)}`;
        if (existingCoords.has(coordBucket)) continue;

        mapped.push({
          id: `om-geo-${item.id ?? `${item.latitude}-${item.longitude}`}`,
          name: item.admin1 ? `${item.name}, ${item.admin1}` : item.name,
          category: item.feature_code?.startsWith("AIRP") ? "airport" : "city",
          city: item.name,
          state: item.admin1 ?? "",
          country: item.country ?? "",
          latitude: item.latitude,
          longitude: item.longitude,
          aliases: [item.name.toLowerCase()],
          supportedTransportModes: ["indian_railways", "bus_govt", "taxi"],
          dataSource: "open_meteo_geocoding",
          isTransitRouteCatalogSupported: false,
        });
      }

      geocodeCache.set(cacheKey, { results: mapped, storedAt: Date.now() });
      return { items: mapped, available: true };
    } catch {
      clearTimeout(timer);
      return { items: [], available: false };
    }
  })();

  const listPromise = task.then((r) => r.items);
  inFlightGeocode.set(cacheKey, listPromise);
  try {
    const outcome = await task;
    return {
      indexedResults,
      geocodedCities: outcome.items,
      providerAvailable: outcome.available,
      provenance: outcome.available
        ? {
            source:
              "TripReflow Verified Station Index + Open-Meteo Geocoding API",
            lastUpdatedISO: new Date().toISOString(),
            freshness: "live",
            dataStatus: "live",
            coverageLimitations: [
              "Open-Meteo geocoding resolves cities and airports worldwide; intercity schedule search covers verified Indian corridors.",
            ],
          }
        : {
            source: "TripReflow Verified Station Index (Offline Fallback)",
            lastUpdatedISO: new Date().toISOString(),
            freshness: "recent",
            dataStatus: "scheduled",
            coverageLimitations: [
              "External Open-Meteo geocoding was unreachable; showing verified local station index matches only.",
            ],
          },
    };
  } finally {
    inFlightGeocode.delete(cacheKey);
  }
}
