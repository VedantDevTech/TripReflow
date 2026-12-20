import type { DataFreshness, WeatherCondition } from "@/types/journey";
import type {
  HourlyWeatherPoint,
  WeatherForecastResponse,
} from "@/lib/providers/open-meteo-weather";

export type WeatherAdvisoryLevel =
  | "Low"
  | "Moderate"
  | "High"
  | "Severe"
  | "Unknown";

export interface WeatherRiskHeuristicConfig {
  denseFogVisibilityMeters: number;
  moderateFogVisibilityMeters: number;
  mistVisibilityMeters: number;
  moderatePrecipMmPerHour: number;
  heavyPrecipMmPerHour: number;
  severePrecipMmPerHour: number;
  moderateWindKmh: number;
  strongWindKmh: number;
  severeWindKmh: number;
  uncertaintyLeadHoursThreshold: number;
}

export const DEFAULT_WEATHER_HEURISTIC_CONFIG: WeatherRiskHeuristicConfig = {
  denseFogVisibilityMeters: 300,
  moderateFogVisibilityMeters: 1000,
  mistVisibilityMeters: 3000,
  moderatePrecipMmPerHour: 2.5,
  heavyPrecipMmPerHour: 7.5,
  severePrecipMmPerHour: 15,
  moderateWindKmh: 35,
  strongWindKmh: 50,
  severeWindKmh: 70,
  uncertaintyLeadHoursThreshold: 48,
};

export interface WeatherExposureInput {
  visibilityMeters: number | null;
  precipitationMm: number | null;
  rainMm?: number | null;
  snowfallCm: number | null;
  windSpeedKmh: number | null;
  weatherCode: number | null;
  freshness: DataFreshness;
  forecastLeadHours?: number;
  locationLabel?: string;
  roleLabel?: "departure" | "interchange" | "intermediate" | "arrival";
}

export interface WeatherAdvisoryEvaluation {
  advisoryCategory: WeatherAdvisoryLevel;
  mappedCondition: WeatherCondition;
  recommendedExtraBufferMinutes: number;
  factors: string[];
  hasForecastHorizonUncertainty: boolean;
  headline: string;
  explanation: string;
  honestyDisclaimer: string;
}

/**
 * Preserved core visibility classifier (used by transfer & resilience modules).
 */
export function classifyVisibilityMeters(
  visibilityMeters: number | null
): WeatherCondition {
  if (visibilityMeters === null || Number.isNaN(visibilityMeters)) {
    return "clear";
  }
  if (visibilityMeters < 300) {
    return "dense_fog";
  }
  if (visibilityMeters < 1000) {
    return "moderate_fog";
  }
  if (visibilityMeters < 3000) {
    return "light_mist";
  }
  return "clear";
}

const FOG_CODES = new Set([45, 48]);
const SNOW_CODES = new Set([71, 73, 75, 77, 85, 86]);
const SEVERE_STORM_CODES = new Set([66, 67, 82, 95, 96, 99]);
const HEAVY_RAIN_CODES = new Set([63, 65, 81]);

/**
 * Module 10 — Winter Weather Intelligence Engine:
 * Evaluates visibility, fog/mist, heavy precipitation, snowfall, strong winds,
 * severe WMO weather codes, forecast lead-time uncertainty, and data freshness.
 *
 * Uses transparent prototype heuristics and keeps weather exposure strictly separate
 * from confirmed transport disruptions.
 */
export function evaluateWeatherExposure(
  input: WeatherExposureInput,
  config: WeatherRiskHeuristicConfig = DEFAULT_WEATHER_HEURISTIC_CONFIG
): WeatherAdvisoryEvaluation {
  const {
    visibilityMeters,
    precipitationMm,
    rainMm = null,
    snowfallCm,
    windSpeedKmh,
    weatherCode,
    freshness,
    forecastLeadHours = 0,
    locationLabel = "this location",
    roleLabel = "interchange",
  } = input;

  const honestyDisclaimer =
    "Advisory reflects prototype weather heuristics only; weather exposure does not confirm that a specific train, bus, or flight is delayed.";

  const allMetricsMissing =
    visibilityMeters === null &&
    precipitationMm === null &&
    rainMm === null &&
    snowfallCm === null &&
    windSpeedKmh === null &&
    weatherCode === null;

  if (freshness === "insufficient" || allMetricsMissing) {
    return {
      advisoryCategory: "Unknown",
      mappedCondition: "clear",
      recommendedExtraBufferMinutes: 10,
      factors: ["Live weather observations unavailable"],
      hasForecastHorizonUncertainty: false,
      headline: `Weather exposure unknown near ${locationLabel}`,
      explanation: `Live forecast metrics are currently unavailable for ${locationLabel}. Check local station or airport advisories and keep a conservative transfer margin.`,
      honestyDisclaimer,
    };
  }

  let severityRank = 0; // 0 = Low, 1 = Moderate, 2 = High, 3 = Severe
  const factors: string[] = [];

  // 1. Visibility & Fog
  if (visibilityMeters !== null) {
    if (visibilityMeters < config.denseFogVisibilityMeters) {
      severityRank = Math.max(severityRank, 3);
      factors.push(
        `Very low visibility (${(visibilityMeters / 1000).toFixed(2)} km)`
      );
    } else if (visibilityMeters < config.moderateFogVisibilityMeters) {
      severityRank = Math.max(severityRank, 2);
      factors.push(
        `Reduced visibility (${(visibilityMeters / 1000).toFixed(2)} km)`
      );
    } else if (visibilityMeters < config.mistVisibilityMeters) {
      severityRank = Math.max(severityRank, 1);
      factors.push(`Mist / haze visibility (${(visibilityMeters / 1000).toFixed(1)} km)`);
    }
  }

  if (weatherCode !== null && FOG_CODES.has(weatherCode)) {
    severityRank = Math.max(severityRank, weatherCode === 48 ? 3 : 2);
    if (!factors.some((f) => f.toLowerCase().includes("visibility"))) {
      factors.push("Fog forecast code reported");
    }
  }

  // 2. Precipitation & Rain
  const effectiveRain = Math.max(precipitationMm ?? 0, rainMm ?? 0);
  if (effectiveRain >= config.severePrecipMmPerHour) {
    severityRank = Math.max(severityRank, 3);
    factors.push(`Intense rainfall (${effectiveRain.toFixed(1)} mm/h)`);
  } else if (
    effectiveRain >= config.heavyPrecipMmPerHour ||
    (weatherCode !== null && HEAVY_RAIN_CODES.has(weatherCode))
  ) {
    severityRank = Math.max(severityRank, 2);
    factors.push(`Heavy rain (${effectiveRain.toFixed(1)} mm/h)`);
  } else if (effectiveRain >= config.moderatePrecipMmPerHour) {
    severityRank = Math.max(severityRank, 1);
    factors.push(`Moderate rain (${effectiveRain.toFixed(1)} mm/h)`);
  }

  // 3. Snowfall
  if (
    (snowfallCm !== null && snowfallCm > 0) ||
    (weatherCode !== null && SNOW_CODES.has(weatherCode))
  ) {
    const heavySnow =
      (snowfallCm !== null && snowfallCm >= 2) ||
      weatherCode === 75 ||
      weatherCode === 86;
    severityRank = Math.max(severityRank, heavySnow ? 3 : 2);
    factors.push(
      snowfallCm !== null && snowfallCm > 0
        ? `Snowfall (${snowfallCm.toFixed(1)} cm)`
        : "Snowfall forecast code"
    );
  }

  // 4. Strong Winds
  if (windSpeedKmh !== null) {
    if (windSpeedKmh >= config.severeWindKmh) {
      severityRank = Math.max(severityRank, 3);
      factors.push(`Severe winds (${Math.round(windSpeedKmh)} km/h)`);
    } else if (windSpeedKmh >= config.strongWindKmh) {
      severityRank = Math.max(severityRank, 2);
      factors.push(`Strong winds (${Math.round(windSpeedKmh)} km/h)`);
    } else if (windSpeedKmh >= config.moderateWindKmh) {
      severityRank = Math.max(severityRank, 1);
      factors.push(`Breezy conditions (${Math.round(windSpeedKmh)} km/h)`);
    }
  }

  // 5. Severe Storm WMO Codes
  if (weatherCode !== null && SEVERE_STORM_CODES.has(weatherCode)) {
    severityRank = Math.max(severityRank, 3);
    factors.push("Thunderstorm / freezing precipitation alert");
  }

  // 6. Forecast Horizon Uncertainty & Freshness Caution
  const hasForecastHorizonUncertainty =
    forecastLeadHours >= config.uncertaintyLeadHoursThreshold;
  if (hasForecastHorizonUncertainty && severityRank >= 1) {
    factors.push(
      `Extended forecast horizon (${Math.round(forecastLeadHours)}h ahead — timing may shift)`
    );
  }
  if (freshness === "stale") {
    factors.push("Forecast snapshot is older than 45 minutes");
  }

  const levels: Record<number, WeatherAdvisoryLevel> = {
    0: "Low",
    1: "Moderate",
    2: "High",
    3: "Severe",
  };
  const advisoryCategory = levels[severityRank] ?? "Low";

  const baseBuffers: Record<WeatherAdvisoryLevel, number> = {
    Low: 0,
    Moderate: 8,
    High: 18,
    Severe: 30,
    Unknown: 10,
  };
  const uncertaintyAdd =
    (hasForecastHorizonUncertainty && severityRank >= 1 ? 5 : 0) +
    (freshness === "stale" ? 5 : 0);
  const recommendedExtraBufferMinutes =
    baseBuffers[advisoryCategory] + uncertaintyAdd;

  const mappedCondition: WeatherCondition =
    severityRank >= 3
      ? "dense_fog"
      : severityRank === 2
        ? "moderate_fog"
        : severityRank === 1
          ? "light_mist"
          : "clear";

  const contextPhrase =
    roleLabel === "departure"
      ? "around your departure window"
      : roleLabel === "arrival"
        ? "around your expected arrival window"
        : "during your expected interchange window";

  let headline = `Clear travel conditions near ${locationLabel}`;
  let explanation = `Visibility, wind, and precipitation look favourable near ${locationLabel} ${contextPhrase}. Standard station transfer times apply.`;

  if (advisoryCategory === "Moderate") {
    headline = `Moderate weather caution near ${locationLabel}`;
    explanation = `${factors.join(
      ", "
    )} forecast near ${locationLabel} ${contextPhrase}. Consider allowing +${recommendedExtraBufferMinutes} extra minutes for outdoor platform or road transfers.`;
  } else if (advisoryCategory === "High") {
    headline = `High weather exposure near ${locationLabel}`;
    explanation = `Reduced visibility or adverse weather (${factors.join(
      ", "
    )}) is forecast near ${locationLabel} ${contextPhrase}. Consider allowing +${recommendedExtraBufferMinutes} minutes of extra transfer time.`;
  } else if (advisoryCategory === "Severe") {
    headline = `Severe winter/weather advisory near ${locationLabel}`;
    explanation = `Severe weather conditions (${factors.join(
      ", "
    )}) are forecast near ${locationLabel} ${contextPhrase}. Allow +${recommendedExtraBufferMinutes} minutes of extra transfer buffer and keep an independent backup option ready.`;
  }

  return {
    advisoryCategory,
    mappedCondition,
    recommendedExtraBufferMinutes,
    factors,
    hasForecastHorizonUncertainty,
    headline,
    explanation,
    honestyDisclaimer,
  };
}

export type ForecastMatchCoverageStatus =
  | "matched_hourly"
  | "historical_demo_date_unmatched"
  | "beyond_forecast_horizon"
  | "provider_unavailable";

export interface RouteWeatherWaypointInput {
  waypointId: string;
  locationName: string;
  stationCode?: string;
  role: "departure" | "intermediate" | "interchange" | "arrival";
  latitude: number;
  longitude: number;
  /** Expected arrival/departure timestamp in ISO-8601 format (e.g. "2026-12-21T09:30:00+05:30") */
  expectedTimestampISO: string;
  forecast: WeatherForecastResponse;
}

export interface EvaluatedRouteWeatherWaypoint {
  waypointId: string;
  locationName: string;
  stationCode?: string;
  role: "departure" | "intermediate" | "interchange" | "arrival";
  latitude: number;
  longitude: number;
  expectedTimestampISO: string;
  coverageStatus: ForecastMatchCoverageStatus;
  matchedHourlyPoint: HourlyWeatherPoint | null;
  advisory: WeatherAdvisoryEvaluation;
}

export interface RouteWeatherAnalysisSummary {
  waypoints: EvaluatedRouteWeatherWaypoint[];
  highestAdvisoryCategory: WeatherAdvisoryLevel;
  totalRecommendedExtraMarginMinutes: number;
  weatherSensitiveWaypointIds: string[];
  summaryNote: string;
}

/**
 * Parses an Open-Meteo local timestamp (`"2026-12-21T09:00"`) in IST (`+05:30`) when no offset is suffixed.
 */
function parseOpenMeteoTimeEpochMs(
  timeStr: string,
  timezone = "Asia/Kolkata"
): number {
  if (/[zZ]|[+-]\d{2}:\d{2}$/.test(timeStr)) {
    return Date.parse(timeStr);
  }
  const suffix = timezone === "Asia/Kolkata" ? ":00+05:30" : ":00Z";
  const normalized = timeStr.length === 16 ? `${timeStr}${suffix}` : timeStr;
  return Date.parse(normalized);
}

/**
 * Matches an expected journey waypoint timestamp to the closest hourly forecast slot.
 * Strictly guards against:
 * - Historical demonstration dates prior to the forecast start (`historical_demo_date_unmatched` — e.g. Dec 18 demo)
 * - Dates beyond the 7-day Open-Meteo forecast horizon (`beyond_forecast_horizon`)
 */
export function matchForecastHourToTimestamp(params: {
  forecast: WeatherForecastResponse;
  expectedTimestampISO: string;
}): {
  status: ForecastMatchCoverageStatus;
  point: HourlyWeatherPoint | null;
  leadHours: number;
} {
  const { forecast, expectedTimestampISO } = params;
  if (!forecast.ok || forecast.hourly.length === 0) {
    return { status: "provider_unavailable", point: null, leadHours: 0 };
  }

  const targetEpoch = Date.parse(expectedTimestampISO);
  if (Number.isNaN(targetEpoch)) {
    return { status: "provider_unavailable", point: null, leadHours: 0 };
  }

  const slotEpochs = forecast.hourly.map((h) => ({
    point: h,
    epoch: parseOpenMeteoTimeEpochMs(h.timeISO, forecast.timezone),
  }));

  const firstEpoch = slotEpochs[0]!.epoch;
  const lastEpoch = slotEpochs[slotEpochs.length - 1]!.epoch;

  // Never substitute today's live weather for an earlier historical/demo date (such as Dec 18)!
  if (targetEpoch < firstEpoch - 60 * 60 * 1000) {
    return {
      status: "historical_demo_date_unmatched",
      point: null,
      leadHours: 0,
    };
  }

  // Handle journeys beyond available 7-day forecast coverage
  if (targetEpoch > lastEpoch + 90 * 60 * 1000) {
    return {
      status: "beyond_forecast_horizon",
      point: null,
      leadHours: 0,
    };
  }

  let closest = slotEpochs[0]!;
  let minDiff = Math.abs(targetEpoch - closest.epoch);
  for (const candidate of slotEpochs) {
    const diff = Math.abs(targetEpoch - candidate.epoch);
    if (diff < minDiff) {
      minDiff = diff;
      closest = candidate;
    }
  }

  const fetchedEpoch = forecast.fetchedAtISO
    ? Date.parse(forecast.fetchedAtISO)
    : Date.now();
  const leadHours = Math.max(0, (targetEpoch - fetchedEpoch) / 3_600_000);

  return {
    status: "matched_hourly",
    point: closest.point,
    leadHours,
  };
}

const ADVISORY_SEVERITY_ORDER: Record<WeatherAdvisoryLevel, number> = {
  Unknown: 0,
  Low: 1,
  Moderate: 2,
  High: 3,
  Severe: 4,
};

/**
 * Evaluates route-level weather exposure separately for departure, intermediate,
 * interchange, and arrival locations (never using destination weather for the whole route).
 */
export function evaluateRouteWeatherExposure(
  waypoints: RouteWeatherWaypointInput[]
): RouteWeatherAnalysisSummary {
  const evaluatedWaypoints: EvaluatedRouteWeatherWaypoint[] = waypoints.map(
    (wp) => {
      const matched = matchForecastHourToTimestamp({
        forecast: wp.forecast,
        expectedTimestampISO: wp.expectedTimestampISO,
      });

      if (matched.status === "historical_demo_date_unmatched") {
        return {
          waypointId: wp.waypointId,
          locationName: wp.locationName,
          stationCode: wp.stationCode,
          role: wp.role,
          latitude: wp.latitude,
          longitude: wp.longitude,
          expectedTimestampISO: wp.expectedTimestampISO,
          coverageStatus: matched.status,
          matchedHourlyPoint: null,
          advisory: {
            advisoryCategory: "Unknown",
            mappedCondition: "clear",
            recommendedExtraBufferMinutes: 0,
            factors: ["Historical demonstration date precedes live forecast window"],
            hasForecastHorizonUncertainty: false,
            headline: `Past scenario date for ${wp.locationName}`,
            explanation:
              "This scenario uses a past demonstration date (e.g., 18 Dec), so current live Open-Meteo forecasts are not substituted as historical weather.",
            honestyDisclaimer:
              "Live Open-Meteo weather is only matched to current and upcoming forecast hours.",
          },
        };
      }

      if (matched.status === "beyond_forecast_horizon") {
        return {
          waypointId: wp.waypointId,
          locationName: wp.locationName,
          stationCode: wp.stationCode,
          role: wp.role,
          latitude: wp.latitude,
          longitude: wp.longitude,
          expectedTimestampISO: wp.expectedTimestampISO,
          coverageStatus: matched.status,
          matchedHourlyPoint: null,
          advisory: {
            advisoryCategory: "Unknown",
            mappedCondition: "clear",
            recommendedExtraBufferMinutes: 10,
            factors: ["Travel timestamp is beyond Open-Meteo's 7-day hourly window"],
            hasForecastHorizonUncertainty: true,
            headline: `Beyond 7-day forecast range at ${wp.locationName}`,
            explanation: `Expected arrival at ${wp.locationName} falls beyond the 7-day hourly forecast horizon. Re-check within 7 days of travel.`,
            honestyDisclaimer:
              "Long-range travel dates are marked Unknown until hourly forecasts become available.",
          },
        };
      }

      if (matched.status !== "matched_hourly" || !matched.point) {
        return {
          waypointId: wp.waypointId,
          locationName: wp.locationName,
          stationCode: wp.stationCode,
          role: wp.role,
          latitude: wp.latitude,
          longitude: wp.longitude,
          expectedTimestampISO: wp.expectedTimestampISO,
          coverageStatus: "provider_unavailable",
          matchedHourlyPoint: null,
          advisory: evaluateWeatherExposure({
            visibilityMeters: null,
            precipitationMm: null,
            snowfallCm: null,
            windSpeedKmh: null,
            weatherCode: null,
            freshness: "insufficient",
            locationLabel: wp.locationName,
            roleLabel: wp.role,
          }),
        };
      }

      const pt = matched.point;
      const advisory = evaluateWeatherExposure({
        visibilityMeters: pt.visibilityMeters,
        precipitationMm: pt.precipitationMm,
        rainMm: pt.rainMm,
        snowfallCm: pt.snowfallCm,
        windSpeedKmh: pt.windSpeedKmh,
        weatherCode: pt.weatherCode,
        freshness: wp.forecast.freshness,
        forecastLeadHours: matched.leadHours,
        locationLabel: wp.locationName,
        roleLabel: wp.role,
      });

      return {
        waypointId: wp.waypointId,
        locationName: wp.locationName,
        stationCode: wp.stationCode,
        role: wp.role,
        latitude: wp.latitude,
        longitude: wp.longitude,
        expectedTimestampISO: wp.expectedTimestampISO,
        coverageStatus: "matched_hourly",
        matchedHourlyPoint: pt,
        advisory,
      };
    }
  );

  let highestAdvisoryCategory: WeatherAdvisoryLevel = "Unknown";
  for (const wp of evaluatedWaypoints) {
    if (
      ADVISORY_SEVERITY_ORDER[wp.advisory.advisoryCategory] >
      ADVISORY_SEVERITY_ORDER[highestAdvisoryCategory]
    ) {
      highestAdvisoryCategory = wp.advisory.advisoryCategory;
    }
  }

  const weatherSensitiveWaypointIds = evaluatedWaypoints
    .filter(
      (wp) =>
        wp.advisory.advisoryCategory === "Moderate" ||
        wp.advisory.advisoryCategory === "High" ||
        wp.advisory.advisoryCategory === "Severe"
    )
    .map((wp) => wp.waypointId);

  // Recommend additional margin anchored on interchange / highest-risk transfer points
  const totalRecommendedExtraMarginMinutes = evaluatedWaypoints.reduce(
    (maxBuf, wp) =>
      wp.role === "interchange" || wp.role === "intermediate"
        ? Math.max(maxBuf, wp.advisory.recommendedExtraBufferMinutes)
        : Math.max(maxBuf, Math.round(wp.advisory.recommendedExtraBufferMinutes * 0.5)),
    0
  );

  const summaryNote =
    weatherSensitiveWaypointIds.length > 0
      ? `${weatherSensitiveWaypointIds.length} waypoint(s) along your corridor show elevated weather exposure (peak: ${highestAdvisoryCategory}). Consider adding +${totalRecommendedExtraMarginMinutes}m transfer buffer.`
      : highestAdvisoryCategory === "Low"
        ? "All matched corridor waypoints show Low weather exposure during your expected travel windows."
        : "Some corridor waypoints are outside the active forecast window or awaiting live weather connectivity.";

  return {
    waypoints: evaluatedWaypoints,
    highestAdvisoryCategory,
    totalRecommendedExtraMarginMinutes,
    weatherSensitiveWaypointIds,
    summaryNote,
  };
}
