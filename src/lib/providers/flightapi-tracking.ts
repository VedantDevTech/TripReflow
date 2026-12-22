import {
  buildFlightTrackingCacheKey,
  getCurrentIstDateISO,
  getFlightTrackingCreditLimit,
  getFlightTrackingExternalUsedOffset,
  getFlightTrackingQuotaStatus,
  getFlightTrackingTrialEndDateISO,
  isFlightTrackingTrialExpired,
  readCachedFlightTracking,
  reserveFlightTrackingCredit,
  writeCachedFlightTracking,
  type FlightTrackingQuotaSnapshot,
  type FlightTrackingQuotaStoreOptions,
} from "@/lib/providers/flightapi-tracking-quota";
import type { ProviderDataProvenance } from "@/lib/providers/types";

export const FLIGHTAPI_DEFAULT_BASE_URL = "https://api.flightapi.io/airline";
const FLIGHTAPI_TIMEOUT_MS = 7500;

export type NormalizedFlightStatus =
  | "scheduled"
  | "en_route"
  | "landed"
  | "arrived"
  | "delayed"
  | "cancelled"
  | "diverted"
  | "unknown";

export interface FlightTrackingTimingBlock {
  airportCode: string | null;
  airportName: string | null;
  terminal: string | null;
  gate: string | null;
  baggage: string | null;
  scheduledTime: string | null;
  estimatedTime: string | null;
  /** Actual gate pushback/departure (`outGateTime`) — NEVER populated from takeoff */
  outGateTime: string | null;
  /** Actual runway takeoff (`offGroundTime`) — kept strictly separate from gate departure */
  offGroundTime: string | null;
  /** Actual runway landing (`onGroundTime`) */
  onGroundTime: string | null;
  /** Actual gate arrival (`inGateTime`) */
  inGateTime: string | null;
}

export interface NormalizedTrackedFlight {
  providerId: string;
  carrierCode: string;
  flightNumber: string;
  fullFlightCode: string;
  queryDateYYYYMMDD: string;
  statusRaw: string;
  status: NormalizedFlightStatus;
  aircraft: string | null;
  departure: FlightTrackingTimingBlock;
  arrival: FlightTrackingTimingBlock;
  /** Gate departure delay (`outGateTime - scheduledTime`); null if either is missing */
  departureGateDelayMinutes: number | null;
  /** Takeoff delay (`offGroundTime - scheduledTime`); null if either is missing */
  takeoffDelayMinutes: number | null;
  /** Arrival delay (`(inGateTime ?? estimatedTime ?? onGroundTime) - scheduledTime`); null if missing */
  arrivalDelayMinutes: number | null;
  arrivalDelayBasis:
    | "in_gate_actual"
    | "estimated"
    | "on_ground_actual"
    | "unavailable";
  isOvernight: boolean;
  lastUpdatedISO: string;
}

export type FlightTrackingErrorCode =
  | "disabled"
  | "not_configured"
  | "trial_expired"
  | "build_or_test_blocked"
  | "invalid_query"
  | "quota_exhausted"
  | "auth_failed"
  | "not_found"
  | "rate_limited"
  | "upstream_timeout"
  | "upstream_unavailable"
  | "invalid_response";

export interface FlightTrackingResult {
  ok: boolean;
  errorCode?: FlightTrackingErrorCode;
  errorMessage?: string;
  cacheStatus: "live" | "cached" | "none";
  creditConsumed: boolean;
  quota?: FlightTrackingQuotaSnapshot;
  flight: NormalizedTrackedFlight | null;
  provenance: ProviderDataProvenance;
}

export interface FlightTrackingQueryParams {
  carrierCode: string; // e.g., "6E"
  flightNumber: string; // e.g., "107"
  dateInput: string; // "YYYY-MM-DD" or "YYYYMMDD"
  departureAirportCode: string; // e.g., "PNQ"
  quotaStore?: FlightTrackingQuotaStoreOptions;
  bypassCache?: boolean;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  now?: Date;
}

/**
 * Replaceable flight-tracking provider contract so future providers (Cirium, FlightAware,
 * AviationStack) can swap in cleanly without changing risk or UI layers.
 */
export interface FlightTrackingProviderAdapter {
  readonly providerId: string;
  readonly displayName: string;
  trackFlight(params: FlightTrackingQueryParams): Promise<FlightTrackingResult>;
}

const inFlightTrackingRequests = new Map<
  string,
  Promise<FlightTrackingResult>
>();

export function resetFlightApiInFlight(): void {
  inFlightTrackingRequests.clear();
}

/**
 * Redacts FlightAPI path credentials (`/airline/{API_KEY}`) and raw keys from
 * URLs, error bodies, logs, and responses.
 */
export function redactFlightTrackingSecret(
  text: string,
  apiKey?: string
): string {
  let clean = text.replace(/\/airline\/[^/?#\s"']+/gi, "/airline/[REDACTED]");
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
    trimmed.length > 6 &&
    !lower.includes("placeholder") &&
    !lower.includes("replace_with") &&
    !lower.includes("your_")
  );
}

export function normalizeTrackingDateToYYYYMMDD(raw: string): string | null {
  const clean = raw.trim();
  if (/^\d{8}$/.test(clean)) {
    const y = Number(clean.slice(0, 4));
    const m = Number(clean.slice(4, 6));
    const d = Number(clean.slice(6, 8));
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (
      dt.getUTCFullYear() === y &&
      dt.getUTCMonth() + 1 === m &&
      dt.getUTCDate() === d
    ) {
      return clean;
    }
    return null;
  }
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (!iso) return null;
  const compact = `${iso[1]}${iso[2]}${iso[3]}`;
  return normalizeTrackingDateToYYYYMMDD(compact);
}

function pickNonEmptyString(val: unknown): string | null {
  if (typeof val === "string") {
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (typeof val === "number" && Number.isFinite(val)) {
    return String(val);
  }
  return null;
}

/**
 * Parses timestamps returned by FlightAPI (`"2026-12-22 00:05"`, `"2026-12-22T00:05:00+05:30"`,
 * `"00:05"`, ISO strings, or epoch seconds/ms) into epoch ms for accurate delay deltas.
 * Never fabricates a value when input is null or unparseable.
 */
export function parseFlightApiTimestampMs(
  raw: string | null,
  anchorDateYYYYMMDD: string,
  defaultUtcOffset = "+05:30"
): number | null {
  if (!raw) return null;
  const clean = raw.trim();
  if (!clean) return null;

  // ISO with explicit timezone (Z or +/-HH:MM)
  if (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(clean)) {
    const ms = Date.parse(clean);
    return Number.isFinite(ms) ? ms : null;
  }

  // "YYYY-MM-DD HH:MM(:SS)" or "YYYY-MM-DDTHH:MM(:SS)" without timezone -> assume airport offset
  const dtMatch = /^(\d{4}-\d{2}-\d{2})[ T](\d{1,2}:\d{2}(?::\d{2})?)$/.exec(
    clean
  );
  if (dtMatch) {
    const iso = `${dtMatch[1]}T${dtMatch[2]!.length === 4 ? `0${dtMatch[2]}` : dtMatch[2]}${defaultUtcOffset}`;
    const ms = Date.parse(iso);
    return Number.isFinite(ms) ? ms : null;
  }

  // Human format e.g. "Dec 22, 00:05" or "22 Dec 2026 00:05"
  const genericMs = Date.parse(
    `${clean} ${defaultUtcOffset === "+05:30" ? "GMT+0530" : ""}`.trim()
  );
  if (Number.isFinite(genericMs) && /\d{4}/.test(clean)) {
    return genericMs;
  }

  // Clock-only "HH:MM" anchored on query date
  const timeMatch = /^(\d{1,2}):(\d{2})$/.exec(clean);
  if (timeMatch && /^\d{8}$/.test(anchorDateYYYYMMDD)) {
    const y = anchorDateYYYYMMDD.slice(0, 4);
    const m = anchorDateYYYYMMDD.slice(4, 6);
    const d = anchorDateYYYYMMDD.slice(6, 8);
    const hh = String(Number(timeMatch[1])).padStart(2, "0");
    const iso = `${y}-${m}-${d}T${hh}:${timeMatch[2]}:00${defaultUtcOffset}`;
    const ms = Date.parse(iso);
    return Number.isFinite(ms) ? ms : null;
  }

  return null;
}

function computeDelayMinutes(
  scheduledRaw: string | null,
  actualOrEstRaw: string | null,
  anchorDateYYYYMMDD: string
): number | null {
  const schedMs = parseFlightApiTimestampMs(scheduledRaw, anchorDateYYYYMMDD);
  const actualMs = parseFlightApiTimestampMs(
    actualOrEstRaw,
    anchorDateYYYYMMDD
  );
  if (schedMs === null || actualMs === null) return null;

  let diffMs = actualMs - schedMs;
  // Clock-only overnight rollover guard (e.g., scheduled 23:50, actual 00:20)
  if (
    scheduledRaw &&
    actualOrEstRaw &&
    /^\d{1,2}:\d{2}$/.test(scheduledRaw.trim()) &&
    /^\d{1,2}:\d{2}$/.test(actualOrEstRaw.trim()) &&
    diffMs < -12 * 3_600_000
  ) {
    diffMs += 24 * 3_600_000;
  }
  return Math.round(diffMs / 60_000);
}

function mapNormalizedStatus(raw: string): NormalizedFlightStatus {
  const lower = raw.toLowerCase();
  if (lower.includes("cancel")) return "cancelled";
  if (lower.includes("divert")) return "diverted";
  if (lower.includes("arrived") || lower.includes("at gate")) return "arrived";
  if (lower.includes("landed") || lower.includes("on ground")) return "landed";
  if (lower.includes("delay")) return "delayed";
  if (
    lower.includes("en route") ||
    lower.includes("in flight") ||
    lower.includes("airborne") ||
    lower.includes("departed")
  ) {
    return "en_route";
  }
  if (lower.includes("scheduled") || lower.includes("on time")) {
    return "scheduled";
  }
  return "unknown";
}

function extractTimingBlock(
  obj: Record<string, unknown>,
  dateKeys: string[]
): FlightTrackingTimingBlock {
  const scheduled =
    pickNonEmptyString(obj.scheduledTime) ??
    dateKeys.map((k) => pickNonEmptyString(obj[k])).find(Boolean) ??
    null;

  return {
    airportCode: pickNonEmptyString(obj.airportCode)?.toUpperCase() ?? null,
    airportName:
      pickNonEmptyString(obj.airportName) ??
      pickNonEmptyString(obj.airport) ??
      null,
    terminal: pickNonEmptyString(obj.terminal),
    gate: pickNonEmptyString(obj.gate),
    baggage:
      pickNonEmptyString(obj.baggage) ??
      pickNonEmptyString(obj.baggageClaim) ??
      null,
    scheduledTime: scheduled,
    estimatedTime: pickNonEmptyString(obj.estimatedTime),
    outGateTime: pickNonEmptyString(obj.outGateTime),
    offGroundTime: pickNonEmptyString(obj.offGroundTime),
    onGroundTime: pickNonEmptyString(obj.onGroundTime),
    inGateTime: pickNonEmptyString(obj.inGateTime),
  };
}

/**
 * Parses FlightAPI's JSON array response strictly BY OBJECT KEYS — NEVER by fixed array indices.
 * Handles shuffled array ordering, separate departure/arrival/aircraft/status objects,
 * missing fields, and `null` timestamps gracefully.
 */
export function parseFlightApiAirlinePayload(params: {
  rawJson: unknown;
  carrierCode: string;
  flightNumber: string;
  dateYYYYMMDD: string;
  departureAirportCode: string;
  fetchedAtISO: string;
}): NormalizedTrackedFlight | null {
  if (!Array.isArray(params.rawJson) || params.rawJson.length === 0) {
    return null;
  }

  let depObj: Record<string, unknown> | null = null;
  let arrObj: Record<string, unknown> | null = null;
  let aircraftName: string | null = null;
  let statusRaw: string | null = null;

  for (const item of params.rawJson) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;

    if (
      rec.departure &&
      typeof rec.departure === "object" &&
      !Array.isArray(rec.departure)
    ) {
      depObj = rec.departure as Record<string, unknown>;
    }
    if (
      rec.arrival &&
      typeof rec.arrival === "object" &&
      !Array.isArray(rec.arrival)
    ) {
      arrObj = rec.arrival as Record<string, unknown>;
    }

    // Handle direct key-typed objects (`{ aircraft: ... }` or `{ name: "Airbus A320neo", type: ... }`)
    if (typeof rec.aircraft === "string") {
      aircraftName = aircraftName ?? pickNonEmptyString(rec.aircraft);
    } else if (
      rec.aircraft &&
      typeof rec.aircraft === "object" &&
      !Array.isArray(rec.aircraft)
    ) {
      const aRec = rec.aircraft as Record<string, unknown>;
      aircraftName =
        aircraftName ??
        pickNonEmptyString(aRec.name) ??
        pickNonEmptyString(aRec.model) ??
        pickNonEmptyString(aRec.type);
    }

    if (typeof rec.status === "string") {
      statusRaw = statusRaw ?? pickNonEmptyString(rec.status);
    } else if (typeof rec.flightStatus === "string") {
      statusRaw = statusRaw ?? pickNonEmptyString(rec.flightStatus);
    } else if (
      rec.status &&
      typeof rec.status === "object" &&
      !Array.isArray(rec.status)
    ) {
      const sRec = rec.status as Record<string, unknown>;
      statusRaw =
        statusRaw ??
        pickNonEmptyString(sRec.status) ??
        pickNonEmptyString(sRec.text) ??
        pickNonEmptyString(sRec.description);
    }

    // Flat fallback if an element directly contains `departureDateTime` / `arrivalDateTime`
    if (!depObj && "departureDateTime" in rec) {
      depObj = rec;
    }
    if (!arrObj && "arrivalDateTime" in rec) {
      arrObj = rec;
    }
  }

  if (!depObj && !arrObj && !statusRaw && !aircraftName) {
    return null;
  }

  const departure = extractTimingBlock(depObj ?? {}, ["departureDateTime"]);
  const arrival = extractTimingBlock(arrObj ?? {}, ["arrivalDateTime"]);

  if (!departure.airportCode) {
    departure.airportCode = params.departureAirportCode.toUpperCase();
  }

  // Strictly separate gate departure (outGateTime) from runway takeoff (offGroundTime)
  const departureGateDelayMinutes = computeDelayMinutes(
    departure.scheduledTime,
    departure.outGateTime,
    params.dateYYYYMMDD
  );
  const takeoffDelayMinutes = computeDelayMinutes(
    departure.scheduledTime,
    departure.offGroundTime,
    params.dateYYYYMMDD
  );

  let arrivalDelayMinutes: number | null = null;
  let arrivalDelayBasis: NormalizedTrackedFlight["arrivalDelayBasis"] =
    "unavailable";

  if (arrival.inGateTime && arrival.scheduledTime) {
    arrivalDelayMinutes = computeDelayMinutes(
      arrival.scheduledTime,
      arrival.inGateTime,
      params.dateYYYYMMDD
    );
    if (arrivalDelayMinutes !== null) arrivalDelayBasis = "in_gate_actual";
  }
  if (
    arrivalDelayMinutes === null &&
    arrival.estimatedTime &&
    arrival.scheduledTime
  ) {
    arrivalDelayMinutes = computeDelayMinutes(
      arrival.scheduledTime,
      arrival.estimatedTime,
      params.dateYYYYMMDD
    );
    if (arrivalDelayMinutes !== null) arrivalDelayBasis = "estimated";
  }
  if (
    arrivalDelayMinutes === null &&
    arrival.onGroundTime &&
    arrival.scheduledTime
  ) {
    arrivalDelayMinutes = computeDelayMinutes(
      arrival.scheduledTime,
      arrival.onGroundTime,
      params.dateYYYYMMDD
    );
    if (arrivalDelayMinutes !== null) arrivalDelayBasis = "on_ground_actual";
  }

  const depMs = parseFlightApiTimestampMs(
    departure.scheduledTime,
    params.dateYYYYMMDD
  );
  const arrMs = parseFlightApiTimestampMs(
    arrival.inGateTime ?? arrival.estimatedTime ?? arrival.scheduledTime,
    params.dateYYYYMMDD
  );
  const isOvernight =
    depMs !== null &&
    arrMs !== null &&
    getCurrentIstDateISO(new Date(depMs)) !==
      getCurrentIstDateISO(new Date(arrMs));

  const resolvedStatusRaw = statusRaw ?? "Status unavailable";
  let status = mapNormalizedStatus(resolvedStatusRaw);
  if (
    status === "scheduled" &&
    arrivalDelayMinutes !== null &&
    arrivalDelayMinutes >= 15
  ) {
    status = "delayed";
  }

  return {
    providerId: "flightapi-io",
    carrierCode: params.carrierCode.toUpperCase(),
    flightNumber: params.flightNumber.toUpperCase(),
    fullFlightCode: `${params.carrierCode.toUpperCase()} ${params.flightNumber.toUpperCase()}`,
    queryDateYYYYMMDD: params.dateYYYYMMDD,
    statusRaw: resolvedStatusRaw,
    status,
    aircraft: aircraftName,
    departure,
    arrival,
    departureGateDelayMinutes,
    takeoffDelayMinutes,
    arrivalDelayMinutes,
    arrivalDelayBasis,
    isOvernight,
    lastUpdatedISO: params.fetchedAtISO,
  };
}

export function getFlightTrackingConfigSummary(now = new Date()) {
  const apiKey = process.env.FLIGHT_TRACKING_API_KEY;
  const baseUrl = (
    process.env.FLIGHT_TRACKING_API_BASE_URL?.trim() ||
    FLIGHTAPI_DEFAULT_BASE_URL
  ).replace(/\/+$/, "");
  const disabled = process.env.FLIGHT_TRACKING_DISABLED !== "false";
  const trialEndDateISO = getFlightTrackingTrialEndDateISO();
  const trialExpired = isFlightTrackingTrialExpired(trialEndDateISO, now);

  return {
    providerId: "flightapi-io",
    providerName: "FlightAPI Real-Time Airline Status",
    configured: isConfiguredSecret(apiKey),
    disabled,
    baseUrl,
    creditLimit: getFlightTrackingCreditLimit(),
    externalUsedOffset: getFlightTrackingExternalUsedOffset(),
    trialEndDateISO,
    trialExpired,
  };
}

export async function trackFlightWithFlightApi(
  params: FlightTrackingQueryParams
): Promise<FlightTrackingResult> {
  const carrier = params.carrierCode.trim().toUpperCase();
  const num = params.flightNumber.trim().toUpperCase();
  const depap = params.departureAirportCode.trim().toUpperCase();
  const dateYYYYMMDD = normalizeTrackingDateToYYYYMMDD(params.dateInput);
  const nowISO = new Date().toISOString();

  const buildError = (
    errorCode: FlightTrackingErrorCode,
    errorMessage: string,
    quota?: FlightTrackingQuotaSnapshot
  ): FlightTrackingResult => ({
    ok: false,
    errorCode,
    errorMessage,
    cacheStatus: "none",
    creditConsumed: false,
    quota,
    flight: null,
    provenance: {
      source: "FlightAPI Real-Time Tracking",
      lastUpdatedISO: nowISO,
      freshness: "insufficient",
      dataStatus: "live",
      coverageLimitations: [errorMessage],
    },
  });

  if (
    !/^[A-Z0-9]{2,3}$/.test(carrier) ||
    !/^[0-9]{1,4}[A-Z]?$/.test(num) ||
    !/^[A-Z]{3}$/.test(depap) ||
    !dateYYYYMMDD
  ) {
    return buildError(
      "invalid_query",
      "Provide valid carrier code (e.g. 6E), flight number (e.g. 107), date (YYYY-MM-DD or YYYYMMDD), and 3-letter departure airport (e.g. PNQ)."
    );
  }

  if (process.env.FLIGHT_TRACKING_DISABLED !== "false") {
    return buildError(
      "disabled",
      "Live FlightAPI tracking is disabled via FLIGHT_TRACKING_DISABLED=true. Use manual delay simulation or re-enable on server."
    );
  }

  const trialEnd =
    params.quotaStore?.trialEndDateISO ?? getFlightTrackingTrialEndDateISO();
  if (isFlightTrackingTrialExpired(trialEnd, params.now)) {
    return buildError(
      "trial_expired",
      `FlightAPI trial expired on ${trialEnd}. Live tracking is disabled until reconfigured; saved journeys and manual delay simulation remain available.`,
      await getFlightTrackingQuotaStatus(params.quotaStore)
    );
  }

  const apiKey = process.env.FLIGHT_TRACKING_API_KEY;
  if (!isConfiguredSecret(apiKey)) {
    return buildError(
      "not_configured",
      "FLIGHT_TRACKING_API_KEY is not configured on the server."
    );
  }

  const isBuildOrTest =
    process.env.NEXT_PHASE === "phase-production-build" ||
    (process.env.NODE_ENV === "test" && !params.fetchImpl);
  if (isBuildOrTest) {
    return buildError(
      "build_or_test_blocked",
      "Live FlightAPI requests are blocked during builds and automated tests."
    );
  }

  const cacheKey = buildFlightTrackingCacheKey({
    carrierCode: carrier,
    flightNumber: num,
    dateYYYYMMDD,
    departureAirportCode: depap,
  });

  if (!params.bypassCache) {
    const cached = await readCachedFlightTracking<unknown>(
      cacheKey,
      params.quotaStore
    );
    if (cached) {
      const parsed = parseFlightApiAirlinePayload({
        rawJson: cached.payload,
        carrierCode: carrier,
        flightNumber: num,
        dateYYYYMMDD,
        departureAirportCode: depap,
        fetchedAtISO: cached.fetchedAtISO,
      });
      if (parsed) {
        return {
          ok: true,
          cacheStatus: "cached",
          creditConsumed: false,
          quota: await getFlightTrackingQuotaStatus(params.quotaStore),
          flight: parsed,
          provenance: {
            source: "FlightAPI Real-Time Tracking (Cached)",
            lastUpdatedISO: cached.fetchedAtISO,
            freshness: "recent",
            dataStatus: "live",
            coverageLimitations: [
              "Does not provide live GPS map coordinates or automatic ticket rebooking.",
              "Cached up to 10 minutes to conserve trial credits.",
            ],
          },
        };
      }
    }
  }

  const existing = inFlightTrackingRequests.get(cacheKey);
  if (!params.bypassCache && existing) {
    return existing;
  }

  const task = (async (): Promise<FlightTrackingResult> => {
    const reservation = await reserveFlightTrackingCredit({
      ...params.quotaStore,
      now: params.now,
    });
    if (!reservation.allowed) {
      return buildError(
        reservation.snapshot.trialExpired ? "trial_expired" : "quota_exhausted",
        reservation.reason ?? "FlightAPI trial credits exhausted.",
        reservation.snapshot
      );
    }

    const baseUrl = (
      process.env.FLIGHT_TRACKING_API_BASE_URL?.trim() ||
      FLIGHTAPI_DEFAULT_BASE_URL
    ).replace(/\/+$/, "");
    const qs = new URLSearchParams({
      num,
      name: carrier,
      date: dateYYYYMMDD,
      depap,
    });
    const url = `${baseUrl}/${encodeURIComponent(apiKey.trim())}?${qs.toString()}`;

    const fetchFn = params.fetchImpl ?? fetch;
    const timeoutMs = params.timeoutMs ?? FLIGHTAPI_TIMEOUT_MS;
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
            `FlightAPI rejected credentials (HTTP ${res.status}).`,
            reservation.snapshot
          ),
          creditConsumed: true,
        };
      }
      if (res.status === 404) {
        return {
          ...buildError(
            "not_found",
            `No tracking record found for ${carrier} ${num} on ${dateYYYYMMDD} from ${depap}.`,
            reservation.snapshot
          ),
          creditConsumed: true,
        };
      }
      if (res.status === 429) {
        return {
          ...buildError(
            "rate_limited",
            "FlightAPI rate limit or credit exhaustion reached (HTTP 429).",
            reservation.snapshot
          ),
          creditConsumed: true,
        };
      }
      if (res.status >= 500) {
        return {
          ...buildError(
            "upstream_unavailable",
            `FlightAPI upstream error (HTTP ${res.status}). No automatic retry performed to conserve trial credits.`,
            reservation.snapshot
          ),
          creditConsumed: true,
        };
      }
      if (!res.ok) {
        const body = redactFlightTrackingSecret(
          await res.text().catch(() => ""),
          apiKey
        );
        return {
          ...buildError(
            "upstream_unavailable",
            `FlightAPI returned HTTP ${res.status}${body ? ` (${body.slice(0, 100)})` : ""}.`,
            reservation.snapshot
          ),
          creditConsumed: true,
        };
      }

      const rawJson = (await res.json()) as unknown;
      const fetchedAtISO = new Date().toISOString();
      const parsed = parseFlightApiAirlinePayload({
        rawJson,
        carrierCode: carrier,
        flightNumber: num,
        dateYYYYMMDD,
        departureAirportCode: depap,
        fetchedAtISO,
      });

      if (!parsed) {
        return {
          ...buildError(
            "invalid_response",
            "FlightAPI returned an unrecognized or empty tracking payload.",
            reservation.snapshot
          ),
          creditConsumed: true,
        };
      }

      await writeCachedFlightTracking(cacheKey, rawJson, params.quotaStore);

      return {
        ok: true,
        cacheStatus: "live",
        creditConsumed: true,
        quota: reservation.snapshot,
        flight: parsed,
        provenance: {
          source: "FlightAPI Real-Time Tracking",
          lastUpdatedISO: fetchedAtISO,
          freshness: "live",
          dataStatus: "live",
          coverageLimitations: [
            "Live status & timing snapshots only — no live GPS aircraft coordinates or automatic rebooking.",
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
          ? redactFlightTrackingSecret(err.message, apiKey)
          : "Network error";
      return {
        ...buildError(
          isAbort ? "upstream_timeout" : "upstream_unavailable",
          isAbort
            ? `FlightAPI timed out after ${timeoutMs} ms. No automatic retry performed to conserve trial credits.`
            : `FlightAPI could not be reached (${safeErr}).`,
          reservation.snapshot
        ),
        creditConsumed: true,
      };
    }
  })();

  inFlightTrackingRequests.set(cacheKey, task);
  try {
    return await task;
  } finally {
    inFlightTrackingRequests.delete(cacheKey);
  }
}

export const flightApiTrackingAdapter: FlightTrackingProviderAdapter = {
  providerId: "flightapi-io",
  displayName: "FlightAPI Real-Time Airline Status",
  trackFlight: trackFlightWithFlightApi,
};
