import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  evaluateRouteWeatherExposure,
  evaluateWeatherExposure,
  matchForecastHourToTimestamp,
} from "@/features/weather";
import {
  clearWeatherProviderCache,
  computeWeatherFreshness,
  fetchOpenMeteoWeather,
  validateGeographicCoordinates,
} from "@/lib/providers/open-meteo-weather";

const SAMPLE_OPEN_METEO_PAYLOAD = {
  latitude: 18.525,
  longitude: 73.875,
  timezone: "Asia/Kolkata",
  current: {
    time: "2026-12-20T22:00",
    temperature_2m: 20.4,
    apparent_temperature: 20.1,
    relative_humidity_2m: 68,
    precipitation: 0,
    rain: 0,
    snowfall: 0,
    weather_code: 1,
    cloud_cover: 15,
    wind_speed_10m: 8.2,
    wind_direction_10m: 95,
    visibility: 9500,
  },
  hourly: {
    time: [
      "2026-12-20T22:00",
      "2026-12-20T23:00",
      "2026-12-21T00:00",
      "2026-12-21T06:00",
      "2026-12-21T09:00",
    ],
    temperature_2m: [20.4, 19.2, 18.1, 14.5, 19.8],
    apparent_temperature: [20.1, 18.9, 17.8, 13.9, 19.4],
    relative_humidity_2m: [68, 74, 80, 94, 82],
    precipitation_probability: [0, 0, 5, 10, 0],
    precipitation: [0, 0, 0, 0, 0],
    rain: [0, 0, 0, 0, 0],
    snowfall: [0, 0, 0, 0, 0],
    weather_code: [1, 2, 2, 45, 48],
    visibility: [9500, 8200, 6000, 720, 210],
    cloud_cover: [15, 20, 25, 85, 90],
    wind_speed_10m: [8.2, 7.5, 6.4, 5.1, 4.8],
    wind_direction_10m: [95, 100, 102, 110, 115],
  },
  daily: {
    time: ["2026-12-20", "2026-12-21"],
    weather_code: [1, 45],
    temperature_2m_max: [29.4, 28.8],
    temperature_2m_min: [15.1, 14.2],
    sunrise: ["2026-12-20T07:02", "2026-12-21T07:03"],
    sunset: ["2026-12-20T18:04", "2026-12-21T18:05"],
    precipitation_sum: [0, 0],
    wind_speed_10m_max: [14.2, 12.6],
  },
};

describe("Phase 3A — Open-Meteo Provider & Winter Weather Intelligence Engine", () => {
  beforeEach(() => {
    clearWeatherProviderCache();
  });

  it("classifies Low, Moderate, High, Severe, and Unknown weather advisories accurately", () => {
    const low = evaluateWeatherExposure({
      visibilityMeters: 12000,
      precipitationMm: 0,
      snowfallCm: 0,
      windSpeedKmh: 12,
      weatherCode: 0,
      freshness: "live",
      locationLabel: "Pune Junction",
    });
    expect(low.advisoryCategory).toBe("Low");
    expect(low.recommendedExtraBufferMinutes).toBe(0);

    const moderateMist = evaluateWeatherExposure({
      visibilityMeters: 2100,
      precipitationMm: 0,
      snowfallCm: 0,
      windSpeedKmh: 18,
      weatherCode: 2,
      freshness: "live",
      locationLabel: "Kalyan Junction",
    });
    expect(moderateMist.advisoryCategory).toBe("Moderate");
    expect(moderateMist.recommendedExtraBufferMinutes).toBeGreaterThan(0);

    const highFog = evaluateWeatherExposure({
      visibilityMeters: 680,
      precipitationMm: 0,
      snowfallCm: 0,
      windSpeedKmh: 9,
      weatherCode: 45,
      freshness: "live",
      locationLabel: "Lonavala",
    });
    expect(highFog.advisoryCategory).toBe("High");

    const severeRimeFogOrStorm = evaluateWeatherExposure({
      visibilityMeters: 180,
      precipitationMm: 16,
      snowfallCm: 0,
      windSpeedKmh: 72,
      weatherCode: 95,
      freshness: "live",
      locationLabel: "New Delhi",
    });
    expect(severeRimeFogOrStorm.advisoryCategory).toBe("Severe");

    const unknownMissing = evaluateWeatherExposure({
      visibilityMeters: null,
      precipitationMm: null,
      snowfallCm: null,
      windSpeedKmh: null,
      weatherCode: null,
      freshness: "live",
    });
    expect(unknownMissing.advisoryCategory).toBe("Unknown");
  });

  it("evaluates weather freshness windows and rejects invalid geographic coordinates", async () => {
    const baseNow = Date.parse("2026-12-20T12:00:00Z");
    expect(computeWeatherFreshness("2026-12-20T11:55:00Z", baseNow)).toBe("live");
    expect(computeWeatherFreshness("2026-12-20T11:30:00Z", baseNow)).toBe("recent");
    expect(computeWeatherFreshness("2026-12-20T10:30:00Z", baseNow)).toBe("stale");
    expect(computeWeatherFreshness(null, baseNow)).toBe("insufficient");

    expect(validateGeographicCoordinates(18.5289, 73.8744).valid).toBe(true);
    expect(validateGeographicCoordinates(112.5, 73.8744).valid).toBe(false);
    expect(validateGeographicCoordinates(Number.NaN, 73.8744).valid).toBe(false);

    const invalidRes = await fetchOpenMeteoWeather({
      latitude: 145,
      longitude: 73.8,
    });
    expect(invalidRes.ok).toBe(false);
    expect(invalidRes.errorCode).toBe("invalid_coordinates");
  });

  it("deduplicates concurrent requests and serves cached_fresh results within TTL", async () => {
    const mockFetch = vi.fn().mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 15));
      return new Response(JSON.stringify(SAMPLE_OPEN_METEO_PAYLOAD), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const [first, second] = await Promise.all([
      fetchOpenMeteoWeather({
        latitude: 18.5289,
        longitude: 73.8744,
        fetchImpl: mockFetch as unknown as typeof fetch,
      }),
      fetchOpenMeteoWeather({
        latitude: 18.5289,
        longitude: 73.8744,
        fetchImpl: mockFetch as unknown as typeof fetch,
      }),
    ]);

    // In-flight deduplication ensures only 1 network request fired
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);

    // Subsequent call within TTL returns cached_fresh without calling fetch again
    const cachedCall = await fetchOpenMeteoWeather({
      latitude: 18.5289,
      longitude: 73.8744,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(cachedCall.cacheStatus).toBe("cached_fresh");
  });

  it("aligns overnight route forecast hours, guards Dec 18 historical dates, and flags beyond-horizon trips", async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(SAMPLE_OPEN_METEO_PAYLOAD), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    const forecast = await fetchOpenMeteoWeather({
      latitude: 18.5289,
      longitude: 73.8744,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    // 1) Dec 18 historical scenario timestamp must NOT use Dec 20 live weather
    const dec18Match = matchForecastHourToTimestamp({
      forecast,
      expectedTimestampISO: "2026-12-18T22:05:00+05:30",
    });
    expect(dec18Match.status).toBe("historical_demo_date_unmatched");
    expect(dec18Match.point).toBeNull();

    // 2) Beyond 7-day horizon must return beyond_forecast_horizon
    const farFutureMatch = matchForecastHourToTimestamp({
      forecast,
      expectedTimestampISO: "2027-01-15T10:00:00+05:30",
    });
    expect(farFutureMatch.status).toBe("beyond_forecast_horizon");

    // 3) Overnight route alignment (22:00 clear departure -> 06:00 next-morning fog interchange -> 09:00 dense fog arrival)
    const routeEval = evaluateRouteWeatherExposure([
      {
        waypointId: "wp-dep",
        locationName: "Pune Junction",
        role: "departure",
        latitude: 18.5289,
        longitude: 73.8744,
        expectedTimestampISO: "2026-12-20T22:15:00+05:30",
        forecast,
      },
      {
        waypointId: "wp-interchange",
        locationName: "Mumbai Central",
        role: "interchange",
        latitude: 18.9696,
        longitude: 72.8193,
        expectedTimestampISO: "2026-12-21T06:10:00+05:30",
        forecast,
      },
      {
        waypointId: "wp-arr",
        locationName: "New Delhi",
        role: "arrival",
        latitude: 28.6429,
        longitude: 77.2191,
        expectedTimestampISO: "2026-12-21T09:05:00+05:30",
        forecast,
      },
    ]);

    expect(routeEval.waypoints[0]?.advisory.advisoryCategory).toBe("Low");
    expect(routeEval.waypoints[1]?.advisory.advisoryCategory).toBe("High");
    expect(routeEval.waypoints[2]?.advisory.advisoryCategory).toBe("Severe");
    expect(routeEval.highestAdvisoryCategory).toBe("Severe");
    expect(routeEval.totalRecommendedExtraMarginMinutes).toBeGreaterThanOrEqual(
      18
    );
  });
});
