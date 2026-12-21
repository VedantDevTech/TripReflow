"use client";

import * as React from "react";
import {
  AlertTriangle,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  Droplets,
  Eye,
  Info,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  Sun,
  Sunrise,
  Sunset,
  Thermometer,
  Wind,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { JourneyGeoMap } from "@/components/maps/journey-geo-map";
import type {
  MapRouteSegment,
  MapStationMarker,
} from "@/components/maps/map-types";
import { DEMO_STATIONS, findStationWithCoordinates } from "@/data/demo/stations";
import type {
  RouteWeatherAnalysisSummary,
  WeatherAdvisoryEvaluation,
  WeatherAdvisoryLevel,
} from "@/features/weather";
import type { StructuredGeoLocation } from "@/lib/providers/geocoding";
import { stationHubToGeoLocation } from "@/lib/providers/geocoding";
import type { WeatherForecastResponse } from "@/lib/providers/open-meteo-weather";
import { cn } from "@/lib/utils";

interface CorridorPreset {
  id: string;
  label: string;
  stops: {
    id: string;
    code: string;
    role: "departure" | "intermediate" | "interchange" | "arrival";
    offsetMinutesFromStart: number;
  }[];
}

const CORRIDOR_WEATHER_PRESETS: CorridorPreset[] = [
  {
    id: "pune-mumbai-delhi",
    label: "Pune → Lonavala → Mumbai → Surat → New Delhi",
    stops: [
      { id: "wp-pune", code: "PUNE", role: "departure", offsetMinutesFromStart: 0 },
      { id: "wp-lnl", code: "LNL", role: "intermediate", offsetMinutesFromStart: 70 },
      { id: "wp-mmct", code: "MMCT", role: "interchange", offsetMinutesFromStart: 195 },
      { id: "wp-surat", code: "ST", role: "intermediate", offsetMinutesFromStart: 390 },
      { id: "wp-ndls", code: "NDLS", role: "arrival", offsetMinutesFromStart: 1320 },
    ],
  },
  {
    id: "powai-thane-pune-office",
    label: "Event Venue, Powai → Thane → Pune Jn → Office, Pune",
    stops: [
      { id: "wp-powai", code: "POW", role: "departure", offsetMinutesFromStart: 0 },
      { id: "wp-tna", code: "TNA", role: "interchange", offsetMinutesFromStart: 50 },
      { id: "wp-pune2", code: "PUNE", role: "interchange", offsetMinutesFromStart: 290 },
      { id: "wp-vmn", code: "VMN", role: "arrival", offsetMinutesFromStart: 625 },
    ],
  },
  {
    id: "nashik-mumbai-bengaluru",
    label: "Nashik Rd → Thane → Mumbai T2 → Bengaluru",
    stops: [
      { id: "wp-nk", code: "NK", role: "departure", offsetMinutesFromStart: 0 },
      { id: "wp-tna2", code: "TNA", role: "interchange", offsetMinutesFromStart: 165 },
      { id: "wp-bom", code: "BOM", role: "interchange", offsetMinutesFromStart: 215 },
      { id: "wp-blr", code: "BLR", role: "arrival", offsetMinutesFromStart: 395 },
    ],
  },
];

function WeatherCodeIcon({
  code,
  className = "h-5 w-5",
}: {
  code: number | null | undefined;
  className?: string;
}) {
  if (code === null || code === undefined) return <Cloud className={className} />;
  if (code === 0 || code === 1) return <Sun className={cn(className, "text-amber-500")} />;
  if (code === 45 || code === 48)
    return <CloudFog className={cn(className, "text-amber-600 dark:text-amber-400")} />;
  if (code >= 95)
    return <CloudLightning className={cn(className, "text-rose-500")} />;
  if (code >= 71 && code <= 86)
    return <CloudSnow className={cn(className, "text-sky-500")} />;
  if (code >= 51)
    return <CloudRain className={cn(className, "text-primary")} />;
  return <Cloud className={cn(className, "text-slate-500")} />;
}

function advisoryBadgeClasses(level: WeatherAdvisoryLevel): string {
  switch (level) {
    case "Low":
      return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30";
    case "Moderate":
      return "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30";
    case "High":
      return "bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30";
    case "Severe":
      return "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30";
    default:
      return "bg-secondary text-muted-foreground border-border";
  }
}

function getDefaultDepartureDateTime(): { date: string; time: string } {
  const tomorrow = new Date(Date.now() + 12 * 3_600_000);
  const yyyy = tomorrow.getFullYear();
  const mm = String(tomorrow.getMonth() + 1).padStart(2, "0");
  const dd = String(tomorrow.getDate()).padStart(2, "0");
  return { date: `${yyyy}-${mm}-${dd}`, time: "06:15" };
}

export function WeatherIntelligenceView() {
  const defaultLoc = React.useMemo(
    () => stationHubToGeoLocation(findStationWithCoordinates("NDLS")!)!,
    []
  );
  const defaultCompareLoc = React.useMemo(
    () => stationHubToGeoLocation(findStationWithCoordinates("PUNE")!)!,
    []
  );

  const [selectedLocation, setSelectedLocation] =
    React.useState<StructuredGeoLocation>(defaultLoc);
  const [compareLocation, setCompareLocation] =
    React.useState<StructuredGeoLocation>(defaultCompareLoc);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [searchResults, setSearchResults] = React.useState<
    StructuredGeoLocation[]
  >([]);

  const [weatherState, setWeatherState] = React.useState<{
    loading: boolean;
    forecast: WeatherForecastResponse | null;
    advisory: WeatherAdvisoryEvaluation | null;
  }>({ loading: true, forecast: null, advisory: null });

  const [compareState, setCompareState] = React.useState<{
    loading: boolean;
    forecast: WeatherForecastResponse | null;
    advisory: WeatherAdvisoryEvaluation | null;
  }>({ loading: true, forecast: null, advisory: null });

  // Route-level corridor weather state
  const initialDT = React.useMemo(() => getDefaultDepartureDateTime(), []);
  const [corridorId, setCorridorId] = React.useState("pune-mumbai-delhi");
  const [corridorDate, setCorridorDate] = React.useState(initialDT.date);
  const [corridorTime, setCorridorTime] = React.useState(initialDT.time);
  const [routeAnalysis, setRouteAnalysis] = React.useState<{
    loading: boolean;
    data: RouteWeatherAnalysisSummary | null;
  }>({ loading: true, data: null });

  // Debounced geocoding search with AbortController
  React.useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/geocode?q=${encodeURIComponent(q)}&limit=8`,
          { signal: controller.signal }
        );
        if (!res.ok) return;
        const json = (await res.json()) as {
          indexedResults?: StructuredGeoLocation[];
          geocodedCities?: StructuredGeoLocation[];
        };
        setSearchResults([
          ...(json.indexedResults ?? []),
          ...(json.geocodedCities ?? []),
        ]);
      } catch {
        // Aborted or offline
      }
    }, 220);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery]);

  const loadSingleLocationWeather = React.useCallback(
    async (
      loc: StructuredGeoLocation,
      setter: typeof setWeatherState,
      bypassCache = false,
      signal?: AbortSignal
    ) => {
      setter((prev) => ({ ...prev, loading: true }));
      try {
        const url = `/api/weather?lat=${loc.latitude}&lon=${loc.longitude}&name=${encodeURIComponent(
          loc.name
        )}&refresh=${bypassCache ? "1" : "0"}`;
        const res = await fetch(url, { signal });
        const json = (await res.json()) as {
          forecast?: WeatherForecastResponse;
          advisory?: WeatherAdvisoryEvaluation;
        };
        setter({
          loading: false,
          forecast: json.forecast ?? null,
          advisory: json.advisory ?? null,
        });
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setter({ loading: false, forecast: null, advisory: null });
      }
    },
    []
  );

  React.useEffect(() => {
    const controller = new AbortController();
    loadSingleLocationWeather(
      selectedLocation,
      setWeatherState,
      false,
      controller.signal
    );
    return () => controller.abort();
  }, [selectedLocation, loadSingleLocationWeather]);

  React.useEffect(() => {
    const controller = new AbortController();
    loadSingleLocationWeather(
      compareLocation,
      setCompareState,
      false,
      controller.signal
    );
    return () => controller.abort();
  }, [compareLocation, loadSingleLocationWeather]);

  // Route-level multi-waypoint forecast alignment
  const loadCorridorWeather = React.useCallback(
    async (bypassCache = false, signal?: AbortSignal) => {
      const preset =
        CORRIDOR_WEATHER_PRESETS.find((c) => c.id === corridorId) ??
        CORRIDOR_WEATHER_PRESETS[0]!;
      const startEpoch = Date.parse(`${corridorDate}T${corridorTime}:00+05:30`);
      if (Number.isNaN(startEpoch)) return;

      setRouteAnalysis((prev) => ({ ...prev, loading: true }));
      try {
        const waypoints = preset.stops
          .map((stop) => {
            const st = findStationWithCoordinates(stop.code);
            if (!st || st.latitude === undefined || st.longitude === undefined)
              return null;
            const expectedISO = new Date(
              startEpoch + stop.offsetMinutesFromStart * 60_000
            ).toISOString();
            return {
              waypointId: stop.id,
              locationName: st.name,
              stationCode: st.code,
              role: stop.role,
              latitude: st.latitude,
              longitude: st.longitude,
              expectedTimestampISO: expectedISO,
            };
          })
          .filter((x): x is NonNullable<typeof x> => x !== null);

        const res = await fetch("/api/weather", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            timezone: "Asia/Kolkata",
            bypassCache,
            waypoints,
          }),
          signal,
        });
        const json = (await res.json()) as {
          analysis?: RouteWeatherAnalysisSummary;
        };
        setRouteAnalysis({
          loading: false,
          data: json.analysis ?? null,
        });
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setRouteAnalysis({ loading: false, data: null });
      }
    },
    [corridorId, corridorDate, corridorTime]
  );

  React.useEffect(() => {
    const controller = new AbortController();
    loadCorridorWeather(false, controller.signal);
    return () => controller.abort();
  }, [loadCorridorWeather]);

  const handleRefreshAll = () => {
    loadSingleLocationWeather(selectedLocation, setWeatherState, true);
    loadSingleLocationWeather(compareLocation, setCompareState, true);
    loadCorridorWeather(true);
  };

  // Next 24h chart data from selected location
  const hourlyChartData = React.useMemo(() => {
    const list = weatherState.forecast?.hourly ?? [];
    if (list.length === 0) return [];
    const nowMs = Date.now();
    const upcoming = list.filter(
      (h) => Date.parse(`${h.timeISO}:00+05:30`) >= nowMs - 3_600_000
    );
    const slice = (upcoming.length >= 12 ? upcoming : list).slice(0, 24);
    return slice.map((pt) => ({
      hour: pt.timeISO.slice(11, 16),
      tempC: pt.temperatureC ?? 0,
      visibilityKm:
        pt.visibilityMeters !== null
          ? Number((pt.visibilityMeters / 1000).toFixed(1))
          : null,
      precipProb: pt.precipitationProbabilityPercent ?? 0,
    }));
  }, [weatherState.forecast]);

  // Build map markers & corridor segments from route weather analysis + selected location
  const { mapMarkers, mapSegments } = React.useMemo(() => {
    const wps = routeAnalysis.data?.waypoints ?? [];
    const markers: MapStationMarker[] = wps.map((wp, idx) => ({
      id: wp.waypointId,
      name: wp.locationName,
      code: wp.stationCode,
      latitude: wp.latitude,
      longitude: wp.longitude,
      role:
        idx === 0
          ? "origin"
          : idx === wps.length - 1
            ? "destination"
            : wp.role === "interchange"
              ? "interchange"
              : "intermediate",
      subtitle: `${wp.role.toUpperCase()} • Advisory: ${wp.advisory.advisoryCategory}`,
      weatherBadge:
        wp.matchedHourlyPoint
          ? `${wp.matchedHourlyPoint.temperatureC ?? "--"}°C • Vis ${
              wp.matchedHourlyPoint.visibilityMeters !== null
                ? `${(wp.matchedHourlyPoint.visibilityMeters / 1000).toFixed(1)} km`
                : "N/A"
            }`
          : wp.advisory.headline,
    }));

    // Ensure selected single location is also visible on map if not already in corridor
    const alreadyPresent = markers.some(
      (m) =>
        Math.abs(m.latitude - selectedLocation.latitude) < 0.02 &&
        Math.abs(m.longitude - selectedLocation.longitude) < 0.02
    );
    if (!alreadyPresent) {
      markers.push({
        id: `sel-${selectedLocation.id}`,
        name: selectedLocation.name,
        code: selectedLocation.stationCode,
        latitude: selectedLocation.latitude,
        longitude: selectedLocation.longitude,
        role: "alternative_hub",
        subtitle: "Inspected Weather Location",
        isSelected: true,
      });
    }

    const segments: MapRouteSegment[] = [];
    for (let i = 0; i < wps.length - 1; i++) {
      const a = wps[i]!;
      const b = wps[i + 1]!;
      const sensitive =
        a.advisory.advisoryCategory === "High" ||
        a.advisory.advisoryCategory === "Severe" ||
        b.advisory.advisoryCategory === "High" ||
        b.advisory.advisoryCategory === "Severe";
      segments.push({
        id: `wseg-${a.waypointId}-${b.waypointId}`,
        label: `${a.locationName} → ${b.locationName}`,
        fromLat: a.latitude,
        fromLon: a.longitude,
        toLat: b.latitude,
        toLon: b.longitude,
        style: sensitive ? "disrupted_segment" : "selected_route",
        detail: sensitive
          ? "Elevated visibility/weather caution along segment"
          : "Clear/moderate corridor weather",
      });
    }

    return { mapMarkers: markers, mapSegments: segments };
  }, [routeAnalysis.data, selectedLocation]);

  const cur = weatherState.forecast?.current ?? null;
  const adv = weatherState.advisory;
  const todayDaily = weatherState.forecast?.daily?.[0] ?? null;

  const quickStations = React.useMemo(
    () =>
      ["NDLS", "PUNE", "MMCT", "LNL", "TNA", "DEL", "BLR", "ADI"]
        .map((c) => findStationWithCoordinates(c))
        .filter((x): x is NonNullable<typeof x> => x !== null)
        .map((h) => stationHubToGeoLocation(h)!),
    []
  );

  return (
    <div className="space-y-6">
      {/* Header & Refresh */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">
              Weather &amp; Winter Fog Intelligence
            </h1>
            {weatherState.forecast && (
              <span
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                  weatherState.forecast.providerAvailable
                    ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    : "border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                )}
              >
                {weatherState.forecast.cacheStatus === "live"
                  ? "Live Open-Meteo"
                  : weatherState.forecast.cacheStatus === "cached_fresh"
                    ? "Cached Forecast (<10m)"
                    : weatherState.forecast.cacheStatus === "cached_stale"
                      ? "Stale Cache Fallback"
                      : "Live Weather Unavailable"}
              </span>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            Live Open-Meteo forecasts (`Asia/Kolkata`), visibility advisories, and hour-aligned route weather analysis.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleRefreshAll}
          disabled={weatherState.loading}
        >
          <RefreshCw
            className={cn(
              "h-3.5 w-3.5",
              weatherState.loading && "animate-spin"
            )}
          />
          Refresh Live Weather
        </Button>
      </div>

      {/* Explicit Data Provenance & Attribution Bar */}
      <div className="rounded-2xl border border-border bg-card p-3.5 text-xs flex flex-wrap items-center justify-between gap-2 shadow-subtle">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
            Live Data: Open-Meteo Forecast &amp; City Geocoding
          </span>
          <span className="rounded-md bg-primary/10 px-2 py-0.5 font-medium text-primary">
            Estimated Data: Corridor Hour Alignment
          </span>
          <span className="rounded-md bg-secondary px-2 py-0.5 text-muted-foreground">
            Demonstration Data: Corridor Stop Offsets
          </span>
        </div>
        <span className="text-[11px] text-muted-foreground">
          {weatherState.forecast?.fetchedAtISO
            ? `Fetched ${weatherState.forecast.fetchedAtISO.slice(11, 19)} UTC • `
            : ""}
          <a
            href="https://open-meteo.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-foreground"
          >
            Weather data by Open-Meteo.com (CC BY 4.0)
          </a>
        </span>
      </div>

      {/* Location Search & Quick Hubs */}
      <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-subtle space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search any station, airport, or city (Open-Meteo + Verified Index)..."
            aria-label="Search weather location"
            className="h-11 w-full rounded-xl border border-input bg-background pl-10 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
          {searchResults.length > 0 && (
            <ul className="absolute left-0 right-0 top-12 z-30 max-h-60 overflow-y-auto rounded-xl border border-border bg-popover p-1.5 shadow-elevated">
              {searchResults.map((loc) => (
                <li key={loc.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedLocation(loc);
                      setSearchQuery("");
                      setSearchResults([]);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs hover:bg-secondary"
                  >
                    <span className="font-medium">
                      {loc.name}
                      {loc.stationCode ? ` (${loc.stationCode})` : ""}
                    </span>
                    <span className="text-[10px] text-muted-foreground">
                      {loc.dataSource === "open_meteo_geocoding"
                        ? "Open-Meteo City"
                        : "Verified Hub"}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted-foreground mr-1">Quick hubs:</span>
          {quickStations.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setSelectedLocation(st)}
              className={cn(
                "rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors",
                selectedLocation.id === st.id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background hover:bg-secondary"
              )}
            >
              {st.city} ({st.stationCode})
            </button>
          ))}
        </div>
      </div>

      {/* Current Weather Summary + Advisory Card */}
      {weatherState.loading ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-7 h-52 rounded-2xl border border-border bg-card animate-pulse" />
          <div className="lg:col-span-5 h-52 rounded-2xl border border-border bg-card animate-pulse" />
        </div>
      ) : weatherState.forecast?.ok && cur ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <section className="lg:col-span-7 rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-subtle space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <MapPin className="h-3.5 w-3.5 text-primary" />
                  <span>
                    {selectedLocation.name} ({selectedLocation.latitude.toFixed(3)}°N,{" "}
                    {selectedLocation.longitude.toFixed(3)}°E)
                  </span>
                </p>
                <div className="flex items-center gap-3">
                  <WeatherCodeIcon code={cur.weatherCode} className="h-8 w-8" />
                  <div>
                    <p className="text-3xl font-semibold tabular-nums">
                      {cur.temperatureC !== null ? `${cur.temperatureC.toFixed(1)}°C` : "--"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {cur.weatherDescription} • Feels like{" "}
                      {cur.apparentTemperatureC !== null
                        ? `${cur.apparentTemperatureC.toFixed(1)}°C`
                        : "--"}
                    </p>
                  </div>
                </div>
              </div>

              {todayDaily && (
                <div className="flex items-center gap-3 rounded-xl border border-border bg-secondary/40 px-3 py-2 text-xs">
                  <span className="inline-flex items-center gap-1">
                    <Sunrise className="h-3.5 w-3.5 text-amber-500" />
                    {todayDaily.sunriseISO?.slice(11, 16) ?? "--"}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Sunset className="h-3.5 w-3.5 text-orange-500" />
                    {todayDaily.sunsetISO?.slice(11, 16) ?? "--"}
                  </span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-border bg-background p-3">
                <p className="text-[11px] text-muted-foreground inline-flex items-center gap-1">
                  <Eye className="h-3 w-3 text-primary" /> Visibility
                </p>
                <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums">
                  {cur.visibilityMeters !== null
                    ? `${(cur.visibilityMeters / 1000).toFixed(1)} km`
                    : "Unavailable"}
                </p>
              </div>

              <div className="rounded-xl border border-border bg-background p-3">
                <p className="text-[11px] text-muted-foreground inline-flex items-center gap-1">
                  <Droplets className="h-3 w-3 text-primary" /> Humidity
                </p>
                <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums">
                  {cur.relativeHumidityPercent !== null
                    ? `${cur.relativeHumidityPercent}%`
                    : "--"}
                </p>
              </div>

              <div className="rounded-xl border border-border bg-background p-3">
                <p className="text-[11px] text-muted-foreground inline-flex items-center gap-1">
                  <Wind className="h-3 w-3 text-primary" /> Wind
                </p>
                <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums">
                  {cur.windSpeedKmh !== null
                    ? `${cur.windSpeedKmh.toFixed(1)} km/h`
                    : "--"}
                </p>
              </div>

              <div className="rounded-xl border border-border bg-background p-3">
                <p className="text-[11px] text-muted-foreground inline-flex items-center gap-1">
                  <CloudRain className="h-3 w-3 text-primary" /> Precip
                </p>
                <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums">
                  {cur.precipitationMm !== null
                    ? `${cur.precipitationMm.toFixed(1)} mm`
                    : "0.0 mm"}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground border-t border-border pt-2.5">
              <span>Source: {weatherState.forecast.dataSource}</span>
              <span>
                Forecast slot: {weatherState.forecast.forecastTimestampISO ?? "--"} •
                Fetched:{" "}
                {weatherState.forecast.fetchedAtISO
                  ? new Date(weatherState.forecast.fetchedAtISO).toLocaleTimeString(
                      "en-IN"
                    )
                  : "--"}
              </span>
            </div>
          </section>

          {/* Advisory Card */}
          <section className="lg:col-span-5 rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-subtle flex flex-col justify-between space-y-4">
            {adv && (
              <>
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        "rounded-full border px-3 py-1 text-xs font-semibold",
                        advisoryBadgeClasses(adv.advisoryCategory)
                      )}
                    >
                      Advisory: {adv.advisoryCategory}
                    </span>
                    <span className="font-mono text-xs font-semibold text-primary tabular-nums">
                      +{adv.recommendedExtraBufferMinutes}m transfer cushion
                    </span>
                  </div>

                  <h2 className="text-base font-semibold">{adv.headline}</h2>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {adv.explanation}
                  </p>
                </div>

                <p className="rounded-xl border border-border bg-secondary/50 p-3 text-[11px] text-muted-foreground leading-relaxed">
                  {adv.honestyDisclaimer}
                </p>
              </>
            )}
          </section>
        </div>
      ) : (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-5 text-xs space-y-1.5">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            <span>Live Open-Meteo Forecast Currently Unavailable</span>
          </div>
          <p className="text-muted-foreground">
            {weatherState.forecast?.errorMessage ??
              "Could not reach api.open-meteo.com right now. No fake weather numbers are generated—click Refresh Live Weather when connectivity returns."}
          </p>
        </div>
      )}

      {/* 24-Hour Forecast Chart + 7-Day Strip */}
      {hourlyChartData.length > 0 && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <section className="xl:col-span-7 rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-subtle space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">
                24-Hour Temperature (°C) &amp; Visibility (km)
              </h2>
              <span className="text-xs text-muted-foreground">
                {selectedLocation.city}
              </span>
            </div>

            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={hourlyChartData}
                  margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="hour" tick={{ fontSize: 11, fill: "#64748B" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#64748B" }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: "12px",
                      fontSize: "12px",
                      border: "1px solid #CBD5E1",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="tempC"
                    name="Temperature (°C)"
                    stroke="#2563EB"
                    fill="#2563EB"
                    fillOpacity={0.14}
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="visibilityKm"
                    name="Visibility (km)"
                    stroke="#00B8A9"
                    fill="#00B8A9"
                    fillOpacity={0.1}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* 7-Day Multi-Day Forecast */}
          <section className="xl:col-span-5 rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-subtle space-y-3">
            <h2 className="text-base font-semibold">7-Day Outlook</h2>
            <ul className="space-y-2">
              {(weatherState.forecast?.daily ?? []).map((day) => (
                <li
                  key={day.dateISO}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border bg-background px-3 py-2 text-xs"
                >
                  <span className="font-mono font-medium w-24">
                    {day.dateISO}
                  </span>
                  <span className="inline-flex items-center gap-1.5 flex-1 truncate text-muted-foreground">
                    <WeatherCodeIcon code={day.weatherCode} className="h-4 w-4 shrink-0" />
                    <span className="truncate">{day.weatherDescription}</span>
                  </span>
                  <span className="font-mono font-semibold tabular-nums">
                    {day.tempMinC !== null ? `${Math.round(day.tempMinC)}°` : "--"} /{" "}
                    {day.tempMaxC !== null ? `${Math.round(day.tempMaxC)}°C` : "--"}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {/* ROUTE-LEVEL WEATHER ANALYSIS + INTERACTIVE CORRIDOR MAP */}
      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-subtle space-y-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="text-lg font-semibold">
              Route-Level Weather Analysis (Waypoint Forecast Alignment)
            </h2>
            <p className="text-xs text-muted-foreground">
              Matches each hub&apos;s expected arrival/interchange hour to its local Open-Meteo hourly forecast—never substituting destination weather for the whole route.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <select
              value={corridorId}
              onChange={(e) => setCorridorId(e.target.value)}
              aria-label="Select journey corridor"
              className="h-10 rounded-xl border border-input bg-background px-3 text-xs"
            >
              {CORRIDOR_WEATHER_PRESETS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>

            <input
              type="date"
              value={corridorDate}
              onChange={(e) => setCorridorDate(e.target.value)}
              aria-label="Journey departure date"
              className="h-10 rounded-xl border border-input bg-background px-3 text-xs"
            />

            <input
              type="time"
              value={corridorTime}
              onChange={(e) => setCorridorTime(e.target.value)}
              aria-label="Journey departure time"
              className="h-10 rounded-xl border border-input bg-background px-3 text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <div className="xl:col-span-6 space-y-3">
            {routeAnalysis.loading ? (
              <div className="flex items-center gap-2 rounded-xl border border-border p-6 text-xs text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                <span>Matching hourly forecasts along corridor waypoints...</span>
              </div>
            ) : routeAnalysis.data ? (
              <>
                <div className="rounded-xl border border-border bg-secondary/40 p-3.5 text-xs flex items-start gap-2">
                  <Info className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                  <span>{routeAnalysis.data.summaryNote}</span>
                </div>

                <ol className="space-y-2.5">
                  {routeAnalysis.data.waypoints.map((wp) => (
                    <li
                      key={wp.waypointId}
                      className="rounded-xl border border-border bg-background p-3.5 text-xs space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-semibold text-sm">
                            {wp.locationName}
                          </span>{" "}
                          <span className="uppercase text-[10px] font-semibold text-muted-foreground">
                            ({wp.role})
                          </span>
                        </div>
                        <span
                          className={cn(
                            "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                            advisoryBadgeClasses(wp.advisory.advisoryCategory)
                          )}
                        >
                          {wp.advisory.advisoryCategory}
                          {wp.advisory.recommendedExtraBufferMinutes > 0
                            ? ` (+${wp.advisory.recommendedExtraBufferMinutes}m)`
                            : ""}
                        </span>
                      </div>

                      {wp.matchedHourlyPoint ? (
                        <p className="font-mono text-[11px] text-foreground">
                          Matched slot {wp.matchedHourlyPoint.timeISO} •{" "}
                          {wp.matchedHourlyPoint.temperatureC ?? "--"}°C • Vis{" "}
                          {wp.matchedHourlyPoint.visibilityMeters !== null
                            ? `${(wp.matchedHourlyPoint.visibilityMeters / 1000).toFixed(
                                1
                              )} km`
                            : "N/A"}{" "}
                          • Wind {wp.matchedHourlyPoint.windSpeedKmh ?? "--"} km/h
                        </p>
                      ) : null}

                      <p className="text-muted-foreground leading-relaxed">
                        {wp.advisory.explanation}
                      </p>
                    </li>
                  ))}
                </ol>
              </>
            ) : null}
          </div>

          <div className="xl:col-span-6">
            <JourneyGeoMap
              title="Corridor Weather & Visibility Map"
              subtitle="Click any station marker to view matched temperature and visibility"
              markers={mapMarkers}
              segments={mapSegments}
              heightClassName="h-[400px]"
            />
          </div>
        </div>
      </section>

      {/* HUB-TO-HUB FORECAST COMPARISON */}
      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-subtle space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">
              Forecast Comparison Between Locations
            </h2>
            <p className="text-xs text-muted-foreground">
              Compare current conditions at <strong>{selectedLocation.city}</strong> against a second hub.
            </p>
          </div>

          <select
            value={compareLocation.id}
            onChange={(e) => {
              const found = DEMO_STATIONS.find((s) => s.id === e.target.value);
              if (found) {
                const geo = stationHubToGeoLocation(found);
                if (geo) setCompareLocation(geo);
              }
            }}
            aria-label="Select comparison hub"
            className="h-9 rounded-xl border border-input bg-background px-3 text-xs"
          >
            {quickStations.map((st) => (
              <option key={st.id} value={st.id}>
                Compare with: {st.name}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[
            { label: selectedLocation.name, state: weatherState },
            { label: compareLocation.name, state: compareState },
          ].map((col) => {
            const c = col.state.forecast?.current;
            return (
              <div
                key={col.label}
                className="rounded-xl border border-border bg-background p-4 text-xs space-y-2"
              >
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-sm">{col.label}</p>
                  {col.state.advisory && (
                    <span
                      className={cn(
                        "rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                        advisoryBadgeClasses(col.state.advisory.advisoryCategory)
                      )}
                    >
                      {col.state.advisory.advisoryCategory}
                    </span>
                  )}
                </div>
                {c ? (
                  <div className="flex flex-wrap gap-4 text-muted-foreground">
                    <span className="inline-flex items-center gap-1 text-foreground font-semibold">
                      <Thermometer className="h-3.5 w-3.5 text-primary" />
                      {c.temperatureC ?? "--"}°C
                    </span>
                    <span>
                      Visibility:{" "}
                      <strong className="text-foreground">
                        {c.visibilityMeters !== null
                          ? `${(c.visibilityMeters / 1000).toFixed(1)} km`
                          : "N/A"}
                      </strong>
                    </span>
                    <span>
                      Humidity:{" "}
                      <strong className="text-foreground">
                        {c.relativeHumidityPercent ?? "--"}%
                      </strong>
                    </span>
                    <span>
                      Wind:{" "}
                      <strong className="text-foreground">
                        {c.windSpeedKmh ?? "--"} km/h
                      </strong>
                    </span>
                  </div>
                ) : (
                  <p className="text-muted-foreground">
                    {col.state.loading ? "Loading..." : "Forecast unavailable"}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
