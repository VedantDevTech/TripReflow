import { DEMO_STATIONS } from "@/data/demo/stations";
import {
  buildFlightSearchCacheKey,
  getFlightExternalUsedOffset,
  getFlightMonthlyLimit,
  getFlightQuotaStatus,
  readCachedFlightSearch,
  reserveFlightQuotaUnit,
  writeCachedFlightSearch,
  type FlightQuotaSnapshot,
  type FlightQuotaStoreOptions,
} from "@/lib/providers/serpapi-flight-quota";
import { formatIsoDateToRailKit } from "@/lib/providers/railkit-rail";
import type { ProviderDataProvenance } from "@/lib/providers/types";
import { addCalendarDaysISO, diffCalendarDaysISO } from "@/lib/utils";
import type { NearbyTerminalConnector, StationHub } from "@/types/journey";

export const SERPAPI_DEFAULT_BASE_URL = "https://serpapi.com/search.json";
const SERPAPI_TIMEOUT_MS = 8500;

export type FlightCabinClassCode = 1 | 2 | 3 | 4;
export const FLIGHT_CABIN_LABELS: Record<FlightCabinClassCode, string> = {
  1: "Economy",
  2: "Premium Economy",
  3: "Business",
  4: "First",
};

/**
 * Raw SerpApi Google Flights payload shapes (matching verified `engine=google_flights` output).
 */
export interface SerpApiFlightAirportRef {
  name?: string;
  id?: string;
  time?: string; // e.g. "2026-12-29 06:15"
}

export interface SerpApiFlightLeg {
  departure_airport?: SerpApiFlightAirportRef;
  arrival_airport?: SerpApiFlightAirportRef;
  duration?: number; // minutes
  airplane?: string;
  airline?: string;
  airline_logo?: string;
  travel_class?: string;
  flight_number?: string;
  legroom?: string;
  overnight?: boolean;
}

export interface SerpApiFlightLayover {
  duration?: number; // minutes
  name?: string;
  id?: string;
  overnight?: boolean;
}

export interface SerpApiFlightOption {
  flights?: SerpApiFlightLeg[];
  layovers?: SerpApiFlightLayover[];
  total_duration?: number; // minutes
  price?: number;
  type?: string;
  airline_logo?: string;
}

export interface SerpApiFlightsResponse {
  search_metadata?: {
    status?: string;
    processed_at?: string;
    created_at?: string;
  };
  search_parameters?: {
    departure_id?: string;
    arrival_id?: string;
    outbound_date?: string;
    currency?: string;
    adults?: number;
    travel_class?: number;
  };
  best_flights?: SerpApiFlightOption[];
  other_flights?: SerpApiFlightOption[];
  error?: string;
}

export interface NormalizedFlightLeg {
  airline: string;
  flightNumber: string;
  departureAirportCode: string;
  departureAirportName: string;
  arrivalAirportCode: string;
  arrivalAirportName: string;
  departureLocalDateISO: string;
  departureLocalTime24: string;
  departureTimeZone: string;
  arrivalLocalDateISO: string;
  arrivalLocalTime24: string;
  arrivalTimeZone: string;
  durationMinutes: number;
  airplane?: string;
  travelClass: string;
  overnight: boolean;
}

export interface NormalizedFlightLayover {
  airportCode: string;
  airportName: string;
  durationMinutes: number;
  overnight: boolean;
  isAirportChange: boolean;
  nextDepartureAirportCode?: string;
}

export interface NormalizedFlightItinerary {
  id: string;
  isBestFlight: boolean;
  primaryAirline: string;
  flightNumbers: string[];
  departureAirportCode: string;
  arrivalAirportCode: string;
  departureLocalDateISO: string;
  departureLocalTime24: string;
  arrivalLocalDateISO: string;
  arrivalLocalTime24: string;
  arrivalDayOffset: number;
  totalDurationMinutes: number;
  stopsCount: number;
  hasAirportChange: boolean;
  isOvernight: boolean;
  cabinClass: string;
  /** Returned fare from provider, or `null` when omitted (NEVER invented!) */
  totalFareINR: number | null;
  currency: string;
  adultsCount: number;
  perAdultFareINR: number | null;
  legs: NormalizedFlightLeg[];
  layovers: NormalizedFlightLayover[];
  fetchedAtISO: string;
}

export interface AlternativeAirportSuggestion {
  airportCode: string;
  airportName: string;
  city: string;
  direction: "origin" | "destination";
  connector?: NearbyTerminalConnector;
  note: string;
}

export type FlightSearchErrorCode =
  | "disabled"
  | "not_configured"
  | "build_or_test_blocked"
  | "invalid_airport_code"
  | "invalid_date"
  | "invalid_passengers"
  | "quota_exhausted"
  | "auth_failed"
  | "rate_limited"
  | "upstream_timeout"
  | "upstream_unavailable"
  | "invalid_response";

export interface SerpApiFlightSearchResult {
  ok: boolean;
  errorCode?: FlightSearchErrorCode;
  errorMessage?: string;
  departureAirportCode: string;
  arrivalAirportCode: string;
  outboundDateISO: string;
  adults: number;
  travelClass: FlightCabinClassCode;
  cacheStatus: "live" | "cached" | "none";
  quotaConsumed: boolean;
  quota?: FlightQuotaSnapshot;
  flights: NormalizedFlightItinerary[];
  deduplicatedCount: number;
  alternativeAirports: AlternativeAirportSuggestion[];
  provenance: ProviderDataProvenance;
}

const inFlightFlightRequests = new Map<
  string,
  Promise<SerpApiFlightSearchResult>
>();

export function resetSerpApiFlightInFlight(): void {
  inFlightFlightRequests.clear();
}

/**
 * Redacts SerpApi credentials from URLs, error bodies, and messages so `api_key=...`
 * can never leak into logs, responses, analytics, or client code.
 */
export function redactFlightApiKey(text: string, apiKey?: string): string {
  let clean = text.replace(/api_key=[^&\s"']+/gi, "api_key=[REDACTED]");
  if (apiKey && apiKey.trim().length >= 4) {
    const raw = apiKey.trim();
    clean = clean.split(raw).join("[REDACTED]");
    clean = clean.split(encodeURIComponent(raw)).join("[REDACTED]");
  }
  return clean;
}

function isConfiguredSecret(raw: string | undefined): raw is string {
  if (!raw) return false;
  const trimmed = raw.trim();
  const lower = trimmed.toLowerCase();
  return (
    trimmed.length > 8 &&
    !lower.includes("placeholder") &&
    !lower.includes("replace_with") &&
    !lower.includes("your_")
  );
}

/**
 * Strict 3-letter IATA airport code validation before touching SerpApi quota.
 */
export function normalizeAndValidateAirportCode(raw: string): string | null {
  const clean = raw.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(clean)) return null;
  return clean;
}

const AIRPORT_TIMEZONES: Record<string, string> = {
  PNQ: "Asia/Kolkata",
  BOM: "Asia/Kolkata",
  DEL: "Asia/Kolkata",
  BLR: "Asia/Kolkata",
  HYD: "Asia/Kolkata",
  MAA: "Asia/Kolkata",
  CCU: "Asia/Kolkata",
  GOI: "Asia/Kolkata",
  GOX: "Asia/Kolkata",
  AMD: "Asia/Kolkata",
  COK: "Asia/Kolkata",
  JAI: "Asia/Kolkata",
  ISK: "Asia/Kolkata",
  DXB: "Asia/Dubai",
  SIN: "Asia/Singapore",
  LHR: "Europe/London",
  JFK: "America/New_York",
};

function parseSerpApiLocalDateTime(
  raw: string | undefined,
  fallbackDateISO: string
): { dateISO: string; time24: string } | null {
  if (!raw) return null;
  const match = /^(\d{4}-\d{2}-\d{2})\s+(\d{1,2}):(\d{2})/.exec(raw.trim());
  if (match) {
    const hh = String(Number(match[2])).padStart(2, "0");
    return { dateISO: match[1]!, time24: `${hh}:${match[3]!}` };
  }
  const timeOnly = /^(\d{1,2}):(\d{2})/.exec(raw.trim());
  if (timeOnly) {
    const hh = String(Number(timeOnly[1])).padStart(2, "0");
    return { dateISO: fallbackDateISO, time24: `${hh}:${timeOnly[2]!}` };
  }
  return null;
}

/**
 * Normalizes and deduplicates SerpApi `best_flights` and `other_flights` without
 * inventing missing fares, terminals, aircraft, or seat availability.
 */
export function normalizeSerpApiFlights(params: {
  payload: SerpApiFlightsResponse;
  outboundDateISO: string;
  adults: number;
  travelClass: FlightCabinClassCode;
  fetchedAtISO: string;
}): {
  flights: NormalizedFlightItinerary[];
  deduplicatedCount: number;
} {
  const currency =
    params.payload.search_parameters?.currency?.trim().toUpperCase() || "INR";
  const defaultCabin = FLIGHT_CABIN_LABELS[params.travelClass];

  const combined: { option: SerpApiFlightOption; isBest: boolean }[] = [
    ...(params.payload.best_flights ?? []).map((option) => ({
      option,
      isBest: true,
    })),
    ...(params.payload.other_flights ?? []).map((option) => ({
      option,
      isBest: false,
    })),
  ];

  const seenSignatures = new Set<string>();
  const flights: NormalizedFlightItinerary[] = [];
  let deduplicatedCount = 0;

  for (const { option, isBest } of combined) {
    const rawLegs = option.flights ?? [];
    if (rawLegs.length === 0) continue;

    const legs: NormalizedFlightLeg[] = [];
    let valid = true;

    for (const rawLeg of rawLegs) {
      const depCode = rawLeg.departure_airport?.id?.trim().toUpperCase();
      const arrCode = rawLeg.arrival_airport?.id?.trim().toUpperCase();
      const depDT = parseSerpApiLocalDateTime(
        rawLeg.departure_airport?.time,
        params.outboundDateISO
      );
      const arrDT = parseSerpApiLocalDateTime(
        rawLeg.arrival_airport?.time,
        depDT?.dateISO ?? params.outboundDateISO
      );

      if (!depCode || !arrCode || !depDT || !arrDT) {
        valid = false;
        break;
      }

      const dur =
        typeof rawLeg.duration === "number" && rawLeg.duration > 0
          ? Math.round(rawLeg.duration)
          : 0;
      const overnight =
        Boolean(rawLeg.overnight) || arrDT.dateISO !== depDT.dateISO;

      legs.push({
        airline: rawLeg.airline?.trim() || "Unknown Airline",
        flightNumber: rawLeg.flight_number?.trim() || `${depCode}-${arrCode}`,
        departureAirportCode: depCode,
        departureAirportName:
          rawLeg.departure_airport?.name?.trim() || depCode,
        arrivalAirportCode: arrCode,
        arrivalAirportName: rawLeg.arrival_airport?.name?.trim() || arrCode,
        departureLocalDateISO: depDT.dateISO,
        departureLocalTime24: depDT.time24,
        departureTimeZone: AIRPORT_TIMEZONES[depCode] ?? "Local Airport Time",
        arrivalLocalDateISO: arrDT.dateISO,
        arrivalLocalTime24: arrDT.time24,
        arrivalTimeZone: AIRPORT_TIMEZONES[arrCode] ?? "Local Airport Time",
        durationMinutes: dur,
        airplane: rawLeg.airplane?.trim() || undefined,
        travelClass: rawLeg.travel_class?.trim() || defaultCabin,
        overnight,
      });
    }

    if (!valid || legs.length === 0) continue;

    const signature = legs
      .map(
        (l) =>
          `${l.flightNumber}|${l.departureAirportCode}@${l.departureLocalDateISO}T${l.departureLocalTime24}|${l.arrivalAirportCode}@${l.arrivalLocalDateISO}T${l.arrivalLocalTime24}`
      )
      .join("::");

    if (seenSignatures.has(signature)) {
      deduplicatedCount += 1;
      continue;
    }
    seenSignatures.add(signature);

    const layovers: NormalizedFlightLayover[] = [];
    let hasAirportChange = false;
    for (let i = 0; i < legs.length - 1; i += 1) {
      const currentLeg = legs[i]!;
      const nextLeg = legs[i + 1]!;
      const rawLayover = option.layovers?.[i];
      const isAirportChange =
        currentLeg.arrivalAirportCode !== nextLeg.departureAirportCode;
      if (isAirportChange) hasAirportChange = true;

      layovers.push({
        airportCode: rawLayover?.id?.trim().toUpperCase() || currentLeg.arrivalAirportCode,
        airportName:
          rawLayover?.name?.trim() || currentLeg.arrivalAirportName,
        durationMinutes:
          typeof rawLayover?.duration === "number" && rawLayover.duration >= 0
            ? Math.round(rawLayover.duration)
            : 0,
        overnight:
          Boolean(rawLayover?.overnight) ||
          currentLeg.arrivalLocalDateISO !== nextLeg.departureLocalDateISO,
        isAirportChange,
        nextDepartureAirportCode: isAirportChange
          ? nextLeg.departureAirportCode
          : undefined,
      });
    }

    const firstLeg = legs[0]!;
    const lastLeg = legs[legs.length - 1]!;
    const sumDuration =
      legs.reduce((acc, l) => acc + l.durationMinutes, 0) +
      layovers.reduce((acc, lo) => acc + lo.durationMinutes, 0);
    const totalDurationMinutes =
      typeof option.total_duration === "number" && option.total_duration > 0
        ? Math.round(option.total_duration)
        : sumDuration;

    const computedDayDiff = diffCalendarDaysISO(
      lastLeg.arrivalLocalDateISO,
      firstLeg.departureLocalDateISO
    );
    const arrivalDayOffset = Math.max(
      0,
      computedDayDiff >= 0 ? computedDayDiff : 0
    );
    const isOvernight =
      arrivalDayOffset > 0 ||
      legs.some((l) => l.overnight) ||
      layovers.some((lo) => lo.overnight);

    // Strictly preserve null when provider omits fare — never fabricate missing prices!
    const totalFareINR =
      typeof option.price === "number" &&
      Number.isFinite(option.price) &&
      option.price > 0
        ? Math.round(option.price)
        : null;
    const perAdultFareINR =
      totalFareINR !== null
        ? Math.round(totalFareINR / Math.max(1, params.adults))
        : null;

    const safeIdKey = legs
      .map((l) => l.flightNumber.replace(/\s+/g, ""))
      .join("-");

    flights.push({
      id: `serpapi-${safeIdKey}-${firstLeg.departureAirportCode}-${lastLeg.arrivalAirportCode}-${firstLeg.departureLocalDateISO}-${firstLeg.departureLocalTime24.replace(":", "")}`,
      isBestFlight: isBest,
      primaryAirline: firstLeg.airline,
      flightNumbers: legs.map((l) => l.flightNumber),
      departureAirportCode: firstLeg.departureAirportCode,
      arrivalAirportCode: lastLeg.arrivalAirportCode,
      departureLocalDateISO: firstLeg.departureLocalDateISO,
      departureLocalTime24: firstLeg.departureLocalTime24,
      arrivalLocalDateISO:
        lastLeg.arrivalLocalDateISO ||
        addCalendarDaysISO(firstLeg.departureLocalDateISO, arrivalDayOffset),
      arrivalLocalTime24: lastLeg.arrivalLocalTime24,
      arrivalDayOffset,
      totalDurationMinutes,
      stopsCount: Math.max(0, legs.length - 1),
      hasAirportChange,
      isOvernight,
      cabinClass: firstLeg.travelClass,
      totalFareINR,
      currency,
      adultsCount: params.adults,
      perAdultFareINR,
      legs,
      layovers,
      fetchedAtISO: params.fetchedAtISO,
    });
  }

  return { flights, deduplicatedCount };
}

/**
 * Lists alternative airports in the same region without ever silently substituting airports.
 */
export function getAlternativeAirports(
  departureCode: string,
  arrivalCode: string,
  stations: StationHub[] = DEMO_STATIONS
): AlternativeAirportSuggestion[] {
  const results: AlternativeAirportSuggestion[] = [];
  const regionalAlternatives: Record<string, string[]> = {
    PNQ: ["BOM"],
    BOM: ["PNQ"],
  };

  const inspect = (code: string, direction: "origin" | "destination") => {
    const primary = stations.find(
      (s) => s.category === "airport" && s.code.toUpperCase() === code
    );
    if (!primary) return;

    const altCodes = regionalAlternatives[code] ?? [];
    for (const altCode of altCodes) {
      const alt = stations.find(
        (s) => s.category === "airport" && s.code.toUpperCase() === altCode
      );
      if (!alt) continue;
      results.push({
        airportCode: alt.code,
        airportName: alt.name,
        city: alt.city,
        direction,
        note: `Nearby regional airport option (${alt.city}) — requires explicit user selection and intercity surface transfer (not substituted automatically).`,
      });
    }
  };

  inspect(departureCode, "origin");
  inspect(arrivalCode, "destination");
  return results;
}

export function getFlightProviderConfigSummary() {
  const apiKey = process.env.FLIGHT_PROVIDER_API_KEY;
  const baseUrl =
    process.env.FLIGHT_PROVIDER_API_BASE_URL?.trim() || SERPAPI_DEFAULT_BASE_URL;
  const disabled = process.env.FLIGHT_PROVIDER_DISABLED !== "false";
  return {
    configured: isConfiguredSecret(apiKey),
    disabled,
    baseUrl,
    monthlyLimit: getFlightMonthlyLimit(),
    externalUsedOffset: getFlightExternalUsedOffset(),
    providerName: "SerpApi Google Flights",
  };
}

export interface SearchSerpApiFlightsParams {
  departureAirportCode: string;
  arrivalAirportCode: string;
  outboundDateISO: string;
  adults?: number;
  travelClass?: FlightCabinClassCode;
  quotaStore?: FlightQuotaStoreOptions;
  bypassCache?: boolean;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

/**
 * Searches real flight options via SerpApi Google Flights (`GET https://serpapi.com/search.json`).
 * - Disabled by default unless `FLIGHT_PROVIDER_DISABLED=false`.
 * - Atomic monthly quota tracking on `PROVIDER#SERPAPI_FLIGHTS` (250/mo default + external offset).
 * - Passenger/date/route/class-aware 6h caching + concurrent request deduplication.
 * - Strictly redacts `api_key` from URLs, errors, and logs.
 * - Blocks live calls during `next build` and automated tests without injected `fetchImpl`.
 */
export async function searchSerpApiFlights(
  params: SearchSerpApiFlightsParams
): Promise<SerpApiFlightSearchResult> {
  const depCode = normalizeAndValidateAirportCode(params.departureAirportCode);
  const arrCode = normalizeAndValidateAirportCode(params.arrivalAirportCode);
  const adults = Math.round(params.adults ?? 1);
  const travelClass: FlightCabinClassCode = params.travelClass ?? 1;
  const nowISO = new Date().toISOString();

  const buildError = (
    errorCode: FlightSearchErrorCode,
    errorMessage: string,
    quota?: FlightQuotaSnapshot
  ): SerpApiFlightSearchResult => ({
    ok: false,
    errorCode,
    errorMessage,
    departureAirportCode: depCode ?? params.departureAirportCode,
    arrivalAirportCode: arrCode ?? params.arrivalAirportCode,
    outboundDateISO: params.outboundDateISO,
    adults: Number.isFinite(adults) ? adults : 1,
    travelClass,
    cacheStatus: "none",
    quotaConsumed: false,
    quota,
    flights: [],
    deduplicatedCount: 0,
    alternativeAirports:
      depCode && arrCode ? getAlternativeAirports(depCode, arrCode) : [],
    provenance: {
      source: "SerpApi Google Flights",
      lastUpdatedISO: nowISO,
      freshness: "insufficient",
      dataStatus: "scheduled",
      coverageLimitations: [errorMessage],
    },
  });

  if (!depCode || !arrCode || depCode === arrCode) {
    return buildError(
      "invalid_airport_code",
      "Provide two distinct valid 3-letter IATA airport codes (e.g., PNQ and BLR)."
    );
  }
  if (!formatIsoDateToRailKit(params.outboundDateISO)) {
    return buildError(
      "invalid_date",
      "Provide a valid outbound date in YYYY-MM-DD format."
    );
  }
  if (!Number.isFinite(adults) || adults < 1 || adults > 9) {
    return buildError(
      "invalid_passengers",
      "Passenger count must be between 1 and 9 adults."
    );
  }

  // Disabled conservatively by default to preserve monthly credits
  if (process.env.FLIGHT_PROVIDER_DISABLED !== "false") {
    return buildError(
      "disabled",
      "Live SerpApi Google Flights search is disabled via FLIGHT_PROVIDER_DISABLED=true."
    );
  }

  const apiKey = process.env.FLIGHT_PROVIDER_API_KEY;
  if (!isConfiguredSecret(apiKey)) {
    return buildError(
      "not_configured",
      "FLIGHT_PROVIDER_API_KEY is not configured on the server."
    );
  }

  // Block live SerpApi calls during builds and automated tests
  const isBuildOrTest =
    process.env.NEXT_PHASE === "phase-production-build" ||
    (process.env.NODE_ENV === "test" && !params.fetchImpl);
  if (isBuildOrTest) {
    return buildError(
      "build_or_test_blocked",
      "Live SerpApi requests are blocked during builds and automated tests."
    );
  }

  const cacheKey = buildFlightSearchCacheKey({
    departureId: depCode,
    arrivalId: arrCode,
    outboundDateISO: params.outboundDateISO,
    adults,
    travelClass,
  });

  // 1. Check passenger/date/route/class-aware cache FIRST (0 credits consumed!)
  if (!params.bypassCache) {
    const cached = await readCachedFlightSearch<SerpApiFlightsResponse>(
      cacheKey,
      params.quotaStore
    );
    if (cached) {
      const normalized = normalizeSerpApiFlights({
        payload: cached.payload,
        outboundDateISO: params.outboundDateISO,
        adults,
        travelClass,
        fetchedAtISO: cached.fetchedAtISO,
      });
      return {
        ok: true,
        departureAirportCode: depCode,
        arrivalAirportCode: arrCode,
        outboundDateISO: params.outboundDateISO,
        adults,
        travelClass,
        cacheStatus: "cached",
        quotaConsumed: false,
        quota: await getFlightQuotaStatus(params.quotaStore),
        flights: normalized.flights,
        deduplicatedCount: normalized.deduplicatedCount,
        alternativeAirports: getAlternativeAirports(depCode, arrCode),
        provenance: {
          source: "SerpApi Google Flights (Cached)",
          lastUpdatedISO: cached.fetchedAtISO,
          freshness: "recent",
          dataStatus: "scheduled",
          coverageLimitations: [
            "Search results are not confirmed bookings, live aircraft tracking, or guaranteed seat availability.",
            "Cached fare snapshots may change prior to booking.",
          ],
        },
      };
    }
  }

  // 2. Deduplicate identical concurrent searches into 1 credit max
  const existingFlight = inFlightFlightRequests.get(cacheKey);
  if (!params.bypassCache && existingFlight) {
    return existingFlight;
  }

  const task = (async (): Promise<SerpApiFlightSearchResult> => {
    const reservation = await reserveFlightQuotaUnit(params.quotaStore);
    if (!reservation.allowed) {
      return buildError(
        "quota_exhausted",
        reservation.reason ?? "SerpApi monthly flight quota exhausted.",
        reservation.snapshot
      );
    }

    const baseUrl =
      process.env.FLIGHT_PROVIDER_API_BASE_URL?.trim() ||
      SERPAPI_DEFAULT_BASE_URL;
    const qs = new URLSearchParams({
      engine: "google_flights",
      departure_id: depCode,
      arrival_id: arrCode,
      outbound_date: params.outboundDateISO,
      currency: "INR",
      gl: "in",
      hl: "en",
      type: "2",
      adults: String(adults),
      api_key: apiKey.trim(),
    });
    if (travelClass !== 1) {
      qs.set("travel_class", String(travelClass));
    }
    const url = `${baseUrl}?${qs.toString()}`;

    const fetchFn = params.fetchImpl ?? fetch;
    const timeoutMs = params.timeoutMs ?? SERPAPI_TIMEOUT_MS;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetchFn(url, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: controller.signal,
        cache: "no-store",
      });
      clearTimeout(timer);

      if (res.status === 401 || res.status === 403) {
        return {
          ...buildError(
            "auth_failed",
            `SerpApi rejected server credentials (HTTP ${res.status}).`,
            reservation.snapshot
          ),
          quotaConsumed: true,
        };
      }
      if (res.status === 429) {
        return {
          ...buildError(
            "rate_limited",
            "SerpApi rate limit or monthly credit exhaustion reached (HTTP 429).",
            reservation.snapshot
          ),
          quotaConsumed: true,
        };
      }
      if (res.status >= 500) {
        return {
          ...buildError(
            "upstream_unavailable",
            `SerpApi upstream error (HTTP ${res.status}). No automatic retry performed to protect monthly credits.`,
            reservation.snapshot
          ),
          quotaConsumed: true,
        };
      }
      if (!res.ok) {
        const safeBody = redactFlightApiKey(
          await res.text().catch(() => ""),
          apiKey
        );
        return {
          ...buildError(
            "upstream_unavailable",
            `SerpApi returned HTTP ${res.status}${safeBody ? ` (${safeBody.slice(0, 120)})` : ""}.`,
            reservation.snapshot
          ),
          quotaConsumed: true,
        };
      }

      const payload = (await res.json()) as SerpApiFlightsResponse;
      if (payload.error) {
        return {
          ...buildError(
            "invalid_response",
            redactFlightApiKey(String(payload.error), apiKey),
            reservation.snapshot
          ),
          quotaConsumed: true,
        };
      }

      const fetchedAtISO = new Date().toISOString();
      await writeCachedFlightSearch(cacheKey, payload, params.quotaStore);

      const normalized = normalizeSerpApiFlights({
        payload,
        outboundDateISO: params.outboundDateISO,
        adults,
        travelClass,
        fetchedAtISO,
      });

      return {
        ok: true,
        departureAirportCode: depCode,
        arrivalAirportCode: arrCode,
        outboundDateISO: params.outboundDateISO,
        adults,
        travelClass,
        cacheStatus: "live",
        quotaConsumed: true,
        quota: reservation.snapshot,
        flights: normalized.flights,
        deduplicatedCount: normalized.deduplicatedCount,
        alternativeAirports: getAlternativeAirports(depCode, arrCode),
        provenance: {
          source: "SerpApi Google Flights",
          lastUpdatedISO: fetchedAtISO,
          freshness: "live",
          dataStatus: "scheduled",
          coverageLimitations: [
            "Search results are not confirmed bookings, live aircraft tracking, or confirmed seat availability.",
            "Fares may change prior to booking with the airline or travel agency.",
          ],
        },
      };
    } catch (err) {
      clearTimeout(timer);
      const isAbort =
        err instanceof Error &&
        (err.name === "AbortError" ||
          err.message.toLowerCase().includes("abort"));
      const safeErr =
        err instanceof Error
          ? redactFlightApiKey(err.message, apiKey)
          : "Network error";
      return {
        ...buildError(
          isAbort ? "upstream_timeout" : "upstream_unavailable",
          isAbort
            ? `SerpApi request timed out after ${timeoutMs} ms. No automatic retry performed to protect monthly credits.`
            : `SerpApi could not be reached (${safeErr}).`,
          reservation.snapshot
        ),
        quotaConsumed: true,
      };
    }
  })();

  inFlightFlightRequests.set(cacheKey, task);
  try {
    return await task;
  } finally {
    inFlightFlightRequests.delete(cacheKey);
  }
}
