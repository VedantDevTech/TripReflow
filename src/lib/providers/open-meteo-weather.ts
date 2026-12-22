import type {
  ProviderDataProvenance,
  ProviderDataStatus,
} from "@/lib/providers/types";
import type { DataFreshness } from "@/types/journey";

export const OPEN_METEO_FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const DEFAULT_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const REQUEST_TIMEOUT_MS = 7000;

export interface CurrentWeatherObservation {
  observedAtISO: string;
  temperatureC: number | null;
  apparentTemperatureC: number | null;
  relativeHumidityPercent: number | null;
  visibilityMeters: number | null;
  cloudCoverPercent: number | null;
  windSpeedKmh: number | null;
  windDirectionDeg: number | null;
  precipitationMm: number | null;
  rainMm: number | null;
  snowfallCm: number | null;
  weatherCode: number | null;
  weatherDescription: string;
}

export interface HourlyWeatherPoint {
  timeISO: string;
  temperatureC: number | null;
  apparentTemperatureC: number | null;
  relativeHumidityPercent: number | null;
  precipitationProbabilityPercent: number | null;
  precipitationMm: number | null;
  rainMm: number | null;
  snowfallCm: number | null;
  visibilityMeters: number | null;
  cloudCoverPercent: number | null;
  windSpeedKmh: number | null;
  windDirectionDeg: number | null;
  weatherCode: number | null;
  weatherDescription: string;
}

export interface DailyWeatherPoint {
  dateISO: string;
  weatherCode: number | null;
  weatherDescription: string;
  tempMaxC: number | null;
  tempMinC: number | null;
  sunriseISO: string | null;
  sunsetISO: string | null;
  precipitationSumMm: number | null;
  windSpeedMaxKmh: number | null;
}

export type WeatherCacheStatus =
  | "live"
  | "cached_fresh"
  | "cached_stale"
  | "unavailable";

export interface WeatherForecastResponse {
  ok: boolean;
  errorCode?:
    | "invalid_coordinates"
    | "rate_limited"
    | "provider_timeout"
    | "network_unavailable"
    | "upstream_error";
  errorMessage?: string;
  latitude: number;
  longitude: number;
  timezone: string;
  dataSource: string;
  attribution?: string;
  providerAvailable: boolean;
  cacheStatus: WeatherCacheStatus;
  freshness: DataFreshness;
  dataStatus?: ProviderDataStatus;
  coverageLimitations?: string[];
  provenance?: ProviderDataProvenance;
  forecastTimestampISO: string | null;
  fetchedAtISO: string | null;
  current: CurrentWeatherObservation | null;
  hourly: HourlyWeatherPoint[];
  daily: DailyWeatherPoint[];
}

interface CacheEntry {
  data: WeatherForecastResponse;
  storedAtEpochMs: number;
}

const weatherMemoryCache = new Map<string, CacheEntry>();
const inFlightRequests = new Map<string, Promise<WeatherForecastResponse>>();

/**
 * Maps WMO Weather Interpretation Codes (WW) used by Open-Meteo to clear English descriptions.
 */
export function describeWmoWeatherCode(code: number | null | undefined): string {
  if (code === null || code === undefined || !Number.isFinite(code)) {
    return "Weather code unavailable";
  }
  switch (code) {
    case 0:
      return "Clear sky";
    case 1:
      return "Mainly clear";
    case 2:
      return "Partly cloudy";
    case 3:
      return "Overcast";
    case 45:
      return "Fog";
    case 48:
      return "Depositing rime fog";
    case 51:
    case 53:
    case 55:
      return "Drizzle";
    case 56:
    case 57:
      return "Freezing drizzle";
    case 61:
      return "Light rain";
    case 63:
      return "Moderate rain";
    case 65:
      return "Heavy rain";
    case 66:
    case 67:
      return "Freezing rain";
    case 71:
      return "Light snowfall";
    case 73:
      return "Moderate snowfall";
    case 75:
      return "Heavy snowfall";
    case 77:
      return "Snow grains";
    case 80:
      return "Light rain showers";
    case 81:
      return "Moderate rain showers";
    case 82:
      return "Violent rain showers";
    case 85:
    case 86:
      return "Snow showers";
    case 95:
      return "Thunderstorm";
    case 96:
    case 99:
      return "Thunderstorm with hail";
    default:
      return `Weather code ${code}`;
  }
}

export function validateGeographicCoordinates(
  latitude: unknown,
  longitude: unknown
): { valid: true; lat: number; lon: number } | { valid: false; reason: string } {
  const lat = typeof latitude === "number" ? latitude : Number(latitude);
  const lon = typeof longitude === "number" ? longitude : Number(longitude);

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < -90 ||
    lat > 90 ||
    lon < -180 ||
    lon > 180
  ) {
    return {
      valid: false,
      reason:
        "Coordinates must be finite numbers with latitude in [-90, 90] and longitude in [-180, 180].",
    };
  }

  return { valid: true, lat, lon };
}

export function computeWeatherFreshness(
  fetchedAtISO: string | null,
  nowEpochMs = Date.now()
): DataFreshness {
  if (!fetchedAtISO) return "insufficient";
  const parsed = Date.parse(fetchedAtISO);
  if (Number.isNaN(parsed)) return "insufficient";
  const ageMinutes = Math.max(0, (nowEpochMs - parsed) / 60_000);
  if (ageMinutes <= 12) return "live";
  if (ageMinutes <= 45) return "recent";
  return "stale";
}

function toNullableNumber(val: unknown): number | null {
  return typeof val === "number" && Number.isFinite(val) ? val : null;
}

function buildCacheKey(lat: number, lon: number, timezone: string): string {
  return `${lat.toFixed(3)}:${lon.toFixed(3)}:${timezone}`;
}

export function clearWeatherProviderCache(): void {
  weatherMemoryCache.clear();
  inFlightRequests.clear();
}

export interface FetchOpenMeteoOptions {
  latitude: number;
  longitude: number;
  timezone?: string;
  bypassCache?: boolean;
  cacheTtlMs?: number;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

const OPEN_METEO_COVERAGE_LIMITATIONS = [
  "Forecast horizon is 7 days (up to 16 days max on Open-Meteo); journeys beyond forecast window fall back to seasonal advisories.",
  "Visibility values reflect gridded meteorological model output rather than trackside railway signal or airport RVR sensors.",
];

/**
 * Fetches live current, hourly, and 7-day forecast data from Open-Meteo (`https://api.open-meteo.com/v1/forecast`)
 * with coordinate validation, in-flight request deduplication, configurable TTL caching, retry, and honest fallback states.
 */
export async function fetchOpenMeteoWeather(
  options: FetchOpenMeteoOptions
): Promise<WeatherForecastResponse> {
  const coordCheck = validateGeographicCoordinates(
    options.latitude,
    options.longitude
  );
  const timezone = options.timezone?.trim() || "Asia/Kolkata";

  if (!coordCheck.valid) {
    return {
      ok: false,
      errorCode: "invalid_coordinates",
      errorMessage: coordCheck.reason,
      latitude: Number(options.latitude) || 0,
      longitude: Number(options.longitude) || 0,
      timezone,
      dataSource: "Open-Meteo Forecast API",
      attribution: "Weather data by Open-Meteo.com (CC BY 4.0)",
      providerAvailable: false,
      cacheStatus: "unavailable",
      freshness: "insufficient",
      dataStatus: "estimated",
      coverageLimitations: [coordCheck.reason],
      provenance: {
        source: "Open-Meteo Forecast API",
        lastUpdatedISO: null,
        freshness: "insufficient",
        dataStatus: "estimated",
        coverageLimitations: [coordCheck.reason],
      },
      forecastTimestampISO: null,
      fetchedAtISO: null,
      current: null,
      hourly: [],
      daily: [],
    };
  }

  const { lat, lon } = coordCheck;
  const ttlMs =
    options.cacheTtlMs ??
    (Number(process.env.WEATHER_CACHE_TTL_MS) > 0
      ? Number(process.env.WEATHER_CACHE_TTL_MS)
      : DEFAULT_CACHE_TTL_MS);

  const key = buildCacheKey(lat, lon, timezone);
  const now = Date.now();
  const cached = weatherMemoryCache.get(key);

  if (!options.bypassCache && cached && now - cached.storedAtEpochMs < ttlMs) {
    const fresh = computeWeatherFreshness(cached.data.fetchedAtISO, now);
    return {
      ...cached.data,
      cacheStatus: "cached_fresh",
      freshness: fresh,
      dataStatus: "live",
      provenance: {
        source: cached.data.dataSource,
        lastUpdatedISO: cached.data.fetchedAtISO,
        freshness: fresh,
        dataStatus: "live",
        coverageLimitations:
          cached.data.coverageLimitations ?? OPEN_METEO_COVERAGE_LIMITATIONS,
      },
    };
  }

  const existingInFlight = inFlightRequests.get(key);
  if (existingInFlight && !options.bypassCache) {
    return existingInFlight;
  }

  const baseUrl =
    process.env.OPEN_METEO_FORECAST_URL?.trim() || OPEN_METEO_FORECAST_URL;

  const url = new URL(baseUrl);
  url.searchParams.set("latitude", String(lat));
  url.searchParams.set("longitude", String(lon));
  url.searchParams.set("timezone", timezone);
  url.searchParams.set("forecast_days", "7");
  url.searchParams.set(
    "current",
    [
      "temperature_2m",
      "apparent_temperature",
      "relative_humidity_2m",
      "precipitation",
      "rain",
      "snowfall",
      "weather_code",
      "cloud_cover",
      "wind_speed_10m",
      "wind_direction_10m",
      "visibility",
    ].join(",")
  );
  url.searchParams.set(
    "hourly",
    [
      "temperature_2m",
      "apparent_temperature",
      "relative_humidity_2m",
      "precipitation_probability",
      "precipitation",
      "rain",
      "snowfall",
      "weather_code",
      "visibility",
      "cloud_cover",
      "wind_speed_10m",
      "wind_direction_10m",
    ].join(",")
  );
  url.searchParams.set(
    "daily",
    [
      "weather_code",
      "temperature_2m_max",
      "temperature_2m_min",
      "sunrise",
      "sunset",
      "precipitation_sum",
      "wind_speed_10m_max",
    ].join(",")
  );

  const fetchFn = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;

  const executePromise = (async (): Promise<WeatherForecastResponse> => {
    let lastErrorCode: WeatherForecastResponse["errorCode"] =
      "network_unavailable";
    let lastErrorMessage =
      "Live Open-Meteo weather service could not be reached.";

    for (let attempt = 0; attempt < 2; attempt++) {
      const controller = new AbortController();
      const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const res = await fetchFn(url.toString(), {
          method: "GET",
          headers: { Accept: "application/json" },
          signal: controller.signal,
          cache: "no-store",
        });
        clearTimeout(timeoutHandle);

        if (res.status === 429) {
          lastErrorCode = "rate_limited";
          lastErrorMessage =
            "Open-Meteo rate limit reached. Try again in a moment.";
          break;
        }

        if (!res.ok) {
          lastErrorCode = "upstream_error";
          lastErrorMessage = `Open-Meteo returned HTTP ${res.status}.`;
          if (res.status >= 500 && attempt === 0) {
            continue;
          }
          break;
        }

        const raw = (await res.json()) as Record<string, unknown>;
        const fetchedAtISO = new Date().toISOString();
        const parsed = normalizeOpenMeteoPayload({
          raw,
          lat,
          lon,
          fallbackTimezone: timezone,
          fetchedAtISO,
        });

        weatherMemoryCache.set(key, {
          data: parsed,
          storedAtEpochMs: Date.now(),
        });

        return parsed;
      } catch (err) {
        clearTimeout(timeoutHandle);
        const isAbort =
          typeof err === "object" &&
          err !== null &&
          "name" in err &&
          (err as { name?: string }).name === "AbortError";

        lastErrorCode = isAbort ? "provider_timeout" : "network_unavailable";
        lastErrorMessage = isAbort
          ? "Open-Meteo weather request timed out."
          : "Live weather feed is currently unreachable.";

        if (attempt === 0 && !isAbort) {
          continue;
        }
      }
    }

    // Serve cached stale data transparently if available instead of failing hard
    if (cached) {
      const staleFreshness = computeWeatherFreshness(
        cached.data.fetchedAtISO,
        Date.now()
      );
      const effectiveFreshness =
        staleFreshness === "live" ? "recent" : staleFreshness;
      const staleLimitations = [
        ...OPEN_METEO_COVERAGE_LIMITATIONS,
        `Upstream refresh failed (${lastErrorCode}); serving last cached forecast from ${cached.data.fetchedAtISO}.`,
      ];
      return {
        ...cached.data,
        providerAvailable: false,
        cacheStatus: "cached_stale",
        freshness: effectiveFreshness,
        dataStatus: "estimated",
        coverageLimitations: staleLimitations,
        provenance: {
          source: cached.data.dataSource,
          lastUpdatedISO: cached.data.fetchedAtISO,
          freshness: effectiveFreshness,
          dataStatus: "estimated",
          coverageLimitations: staleLimitations,
        },
        errorCode: lastErrorCode,
        errorMessage: `${lastErrorMessage} Showing last cached forecast from ${cached.data.fetchedAtISO}.`,
      };
    }

    const unavailableLimitations = [
      ...OPEN_METEO_COVERAGE_LIMITATIONS,
      lastErrorMessage,
    ];

    return {
      ok: false,
      errorCode: lastErrorCode,
      errorMessage: lastErrorMessage,
      latitude: lat,
      longitude: lon,
      timezone,
      dataSource: "Open-Meteo Forecast API (https://api.open-meteo.com/v1/forecast)",
      attribution: "Weather data by Open-Meteo.com (CC BY 4.0)",
      providerAvailable: false,
      cacheStatus: "unavailable",
      freshness: "insufficient",
      dataStatus: "estimated",
      coverageLimitations: unavailableLimitations,
      provenance: {
        source: "Open-Meteo Forecast API (https://api.open-meteo.com/v1/forecast)",
        lastUpdatedISO: null,
        freshness: "insufficient",
        dataStatus: "estimated",
        coverageLimitations: unavailableLimitations,
      },
      forecastTimestampISO: null,
      fetchedAtISO: null,
      current: null,
      hourly: [],
      daily: [],
    };
  })();

  inFlightRequests.set(key, executePromise);
  try {
    return await executePromise;
  } finally {
    inFlightRequests.delete(key);
  }
}

function normalizeOpenMeteoPayload(params: {
  raw: Record<string, unknown>;
  lat: number;
  lon: number;
  fallbackTimezone: string;
  fetchedAtISO: string;
}): WeatherForecastResponse {
  const { raw, lat, lon, fallbackTimezone, fetchedAtISO } = params;
  const resolvedTz =
    typeof raw.timezone === "string" ? raw.timezone : fallbackTimezone;

  const hourlyRaw = (raw.hourly ?? {}) as Record<string, unknown[]>;
  const hourlyTimes = Array.isArray(hourlyRaw.time)
    ? (hourlyRaw.time as string[])
    : [];

  const hourly: HourlyWeatherPoint[] = hourlyTimes.map((timeStr, idx) => {
    const code = toNullableNumber(hourlyRaw.weather_code?.[idx]);
    return {
      timeISO: String(timeStr),
      temperatureC: toNullableNumber(hourlyRaw.temperature_2m?.[idx]),
      apparentTemperatureC: toNullableNumber(
        hourlyRaw.apparent_temperature?.[idx]
      ),
      relativeHumidityPercent: toNullableNumber(
        hourlyRaw.relative_humidity_2m?.[idx]
      ),
      precipitationProbabilityPercent: toNullableNumber(
        hourlyRaw.precipitation_probability?.[idx]
      ),
      precipitationMm: toNullableNumber(hourlyRaw.precipitation?.[idx]),
      rainMm: toNullableNumber(hourlyRaw.rain?.[idx]),
      snowfallCm: toNullableNumber(hourlyRaw.snowfall?.[idx]),
      visibilityMeters: toNullableNumber(hourlyRaw.visibility?.[idx]),
      cloudCoverPercent: toNullableNumber(hourlyRaw.cloud_cover?.[idx]),
      windSpeedKmh: toNullableNumber(hourlyRaw.wind_speed_10m?.[idx]),
      windDirectionDeg: toNullableNumber(hourlyRaw.wind_direction_10m?.[idx]),
      weatherCode: code,
      weatherDescription: describeWmoWeatherCode(code),
    };
  });

  const dailyRaw = (raw.daily ?? {}) as Record<string, unknown[]>;
  const dailyDates = Array.isArray(dailyRaw.time)
    ? (dailyRaw.time as string[])
    : [];

  const daily: DailyWeatherPoint[] = dailyDates.map((dateStr, idx) => {
    const code = toNullableNumber(dailyRaw.weather_code?.[idx]);
    return {
      dateISO: String(dateStr),
      weatherCode: code,
      weatherDescription: describeWmoWeatherCode(code),
      tempMaxC: toNullableNumber(dailyRaw.temperature_2m_max?.[idx]),
      tempMinC: toNullableNumber(dailyRaw.temperature_2m_min?.[idx]),
      sunriseISO:
        typeof dailyRaw.sunrise?.[idx] === "string"
          ? (dailyRaw.sunrise[idx] as string)
          : null,
      sunsetISO:
        typeof dailyRaw.sunset?.[idx] === "string"
          ? (dailyRaw.sunset[idx] as string)
          : null,
      precipitationSumMm: toNullableNumber(dailyRaw.precipitation_sum?.[idx]),
      windSpeedMaxKmh: toNullableNumber(dailyRaw.wind_speed_10m_max?.[idx]),
    };
  });

  const currentObj = (raw.current ?? null) as Record<string, unknown> | null;
  let current: CurrentWeatherObservation | null = null;

  if (currentObj && typeof currentObj.time === "string") {
    const currentCode = toNullableNumber(currentObj.weather_code);
    // Use current.visibility if returned by model; otherwise match the exact hourly slot if present
    let visibilityMeters = toNullableNumber(currentObj.visibility);
    if (visibilityMeters === null) {
      const currentHourPrefix = currentObj.time.slice(0, 13);
      const matchingHour = hourly.find((h) =>
        h.timeISO.startsWith(currentHourPrefix)
      );
      visibilityMeters = matchingHour?.visibilityMeters ?? null;
    }

    current = {
      observedAtISO: currentObj.time,
      temperatureC: toNullableNumber(currentObj.temperature_2m),
      apparentTemperatureC: toNullableNumber(currentObj.apparent_temperature),
      relativeHumidityPercent: toNullableNumber(
        currentObj.relative_humidity_2m
      ),
      visibilityMeters,
      cloudCoverPercent: toNullableNumber(currentObj.cloud_cover),
      windSpeedKmh: toNullableNumber(currentObj.wind_speed_10m),
      windDirectionDeg: toNullableNumber(currentObj.wind_direction_10m),
      precipitationMm: toNullableNumber(currentObj.precipitation),
      rainMm: toNullableNumber(currentObj.rain),
      snowfallCm: toNullableNumber(currentObj.snowfall),
      weatherCode: currentCode,
      weatherDescription: describeWmoWeatherCode(currentCode),
    };
  }

  return {
    ok: true,
    latitude: typeof raw.latitude === "number" ? raw.latitude : lat,
    longitude: typeof raw.longitude === "number" ? raw.longitude : lon,
    timezone: resolvedTz,
    dataSource: "Open-Meteo Forecast API (https://api.open-meteo.com/v1/forecast)",
    attribution: "Weather data by Open-Meteo.com (CC BY 4.0)",
    providerAvailable: true,
    cacheStatus: "live",
    freshness: "live",
    dataStatus: "live",
    coverageLimitations: OPEN_METEO_COVERAGE_LIMITATIONS,
    provenance: {
      source: "Open-Meteo Forecast API (https://api.open-meteo.com/v1/forecast)",
      lastUpdatedISO: fetchedAtISO,
      freshness: "live",
      dataStatus: "live",
      coverageLimitations: OPEN_METEO_COVERAGE_LIMITATIONS,
    },
    forecastTimestampISO: current?.observedAtISO ?? hourly[0]?.timeISO ?? null,
    fetchedAtISO,
    current,
    hourly,
    daily,
  };
}
