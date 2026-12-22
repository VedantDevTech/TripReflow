import { DEMO_STATIONS } from "@/data/demo/stations";
import {
  buildRailScheduleCacheKey,
  getRailKitMonthlyLimit,
  getRailKitQuotaStatus,
  readCachedRailSchedule,
  reserveRailKitQuotaUnit,
  writeCachedRailSchedule,
  type RailKitQuotaStoreOptions,
  type RailQuotaSnapshot,
} from "@/lib/providers/railkit-quota";
import type { ProviderDataProvenance } from "@/lib/providers/types";
import { addCalendarDaysISO, parseClockToMinutes } from "@/lib/utils";
import type {
  CandidateRoute,
  NearbyTerminalConnector,
  StationHub,
} from "@/types/journey";

export const RAILKIT_DEFAULT_BASE_URL =
  "https://railkit-indian-railway-data.p.rapidapi.com";
export const RAILKIT_RAPIDAPI_HOST =
  "railkit-indian-railway-data.p.rapidapi.com";
const RAILKIT_TIMEOUT_MS = 6500;

/**
 * Exact verified response record from:
 * GET /api/v1/trains/between/{fromStnCode}/{toStnCode}?date=DD-MM-YYYY
 */
export interface RailKitTrainRecord {
  train_no: string;
  train_name: string;
  train_type_name?: string;
  classes_of_travel?: string;
  source_stn_code?: string;
  dstn_stn_code?: string;
  from_stn_code: string;
  to_stn_code: string;
  from_time: string;
  to_time: string;
  travel_time?: string;
  running_days?: string;
  daysOfDeparture?: string;
  distance?: string | number;
  halts?: number;
}

export interface RailKitNormalizedTrain {
  trainNumber: string;
  trainName: string;
  trainType: string;
  classesOfTravel: string[];
  originalSourceCode: string;
  originalDestinationCode: string;
  boardingStationCode: string;
  alightingStationCode: string;
  isIntermediateBoarding: boolean;
  isIntermediateAlighting: boolean;
  departureTime24: string;
  arrivalTime24: string;
  departureDateISO: string;
  arrivalDateISO: string;
  arrivalDayOffset: number;
  durationMinutes: number;
  distanceKm: number;
  halts: number;
  runningDaysMask: string;
  daysOfDeparture: string;
  operatesOnRequestedDate: boolean;
}

export type RailKitEndpointCapabilityName =
  | "trains_between"
  | "train_info"
  | "live_tracking"
  | "live_tracking_v2"
  | "station_live"
  | "station_timetable"
  | "seat_availability"
  | "train_history"
  | "fare_lookup"
  | "train_delays"
  | "live_train_map"
  | "cancelled_trains";

export interface RailKitEndpointStatusDescriptor {
  endpoint: RailKitEndpointCapabilityName;
  enabled: boolean;
  verifiedSchema: boolean;
  note: string;
}

/**
 * Honest capability matrix for RailKit RapidAPI endpoints.
 * Only `trains_between` is verified and enabled. All remaining 11 endpoints stay disabled
 * until their exact paths and response schemas are confirmed against provider documentation.
 */
export const RAILKIT_ENDPOINT_CAPABILITIES: readonly RailKitEndpointStatusDescriptor[] =
  [
    {
      endpoint: "trains_between",
      enabled: true,
      verifiedSchema: true,
      note: "Verified: GET /api/v1/trains/between/{fromStnCode}/{toStnCode}?date=DD-MM-YYYY",
    },
    {
      endpoint: "train_info",
      enabled: false,
      verifiedSchema: false,
      note: "Disabled pending verified endpoint path and response schema.",
    },
    {
      endpoint: "live_tracking",
      enabled: false,
      verifiedSchema: false,
      note: "Disabled pending verified endpoint path and response schema.",
    },
    {
      endpoint: "live_tracking_v2",
      enabled: false,
      verifiedSchema: false,
      note: "Disabled pending verified endpoint path and response schema.",
    },
    {
      endpoint: "station_live",
      enabled: false,
      verifiedSchema: false,
      note: "Disabled pending verified endpoint path and response schema.",
    },
    {
      endpoint: "station_timetable",
      enabled: false,
      verifiedSchema: false,
      note: "Disabled pending verified endpoint path and response schema.",
    },
    {
      endpoint: "seat_availability",
      enabled: false,
      verifiedSchema: false,
      note: "Disabled pending verified endpoint path and response schema. Never fabricate seat counts.",
    },
    {
      endpoint: "train_history",
      enabled: false,
      verifiedSchema: false,
      note: "Disabled pending verified endpoint path and response schema.",
    },
    {
      endpoint: "fare_lookup",
      enabled: false,
      verifiedSchema: false,
      note: "Disabled pending verified endpoint path and response schema. Never fabricate live fares.",
    },
    {
      endpoint: "train_delays",
      enabled: false,
      verifiedSchema: false,
      note: "Disabled pending verified endpoint path and response schema.",
    },
    {
      endpoint: "live_train_map",
      enabled: false,
      verifiedSchema: false,
      note: "Disabled pending verified endpoint path and response schema.",
    },
    {
      endpoint: "cancelled_trains",
      enabled: false,
      verifiedSchema: false,
      note: "Disabled pending verified endpoint path and response schema.",
    },
  ] as const;

export type RailKitSearchErrorCode =
  | "disabled"
  | "not_configured"
  | "build_or_test_blocked"
  | "invalid_station_code"
  | "invalid_date"
  | "quota_exhausted"
  | "auth_failed"
  | "rate_limited"
  | "upstream_timeout"
  | "upstream_unavailable"
  | "invalid_response";

export interface RailKitAlternativeTerminalSuggestion {
  stationCode: string;
  stationName: string;
  city: string;
  direction: "origin" | "destination";
  connector?: NearbyTerminalConnector;
  note: string;
}

export interface RailKitSearchResult {
  ok: boolean;
  errorCode?: RailKitSearchErrorCode;
  errorMessage?: string;
  fromStnCode: string;
  toStnCode: string;
  requestedDateISO: string;
  requestedDateDDMMYYYY: string;
  cacheStatus: "live" | "cached" | "none";
  quotaConsumed: boolean;
  quota?: RailQuotaSnapshot;
  trains: RailKitNormalizedTrain[];
  excludedNonOperatingCount: number;
  routes: CandidateRoute[];
  alternativeTerminals: RailKitAlternativeTerminalSuggestion[];
  provenance: ProviderDataProvenance;
}

const inFlightBetweenRequests = new Map<string, Promise<RailKitSearchResult>>();

export function resetRailKitInFlight(): void {
  inFlightBetweenRequests.clear();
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

function sanitizeSecret(text: string, secret?: string): string {
  if (!secret || secret.trim().length < 4) return text;
  return text.split(secret.trim()).join("[REDACTED]");
}

/**
 * Validates Indian Railways station codes strictly (2–5 uppercase ASCII letters).
 * Prevents wasting monthly API quota on typos or full city names.
 */
export function normalizeAndValidateStationCode(raw: string): string | null {
  const clean = raw.trim().toUpperCase();
  if (!/^[A-Z]{2,5}$/.test(clean)) return null;
  return clean;
}

/**
 * Converts `YYYY-MM-DD` to RailKit's required `DD-MM-YYYY` query format after validating calendar date.
 */
export function formatIsoDateToRailKit(dateISO: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateISO.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() + 1 !== month ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return `${match[3]}-${match[2]}-${match[1]}`;
}

/**
 * Computes Monday=0 ... Sunday=6 weekday index for an ISO calendar date in IST semantics.
 * Verified against RailKit sample: `"running_days": "0000100"` -> `"daysOfDeparture": "FRI"` (index 4).
 */
export function getMonZeroWeekdayIndex(dateISO: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateISO.trim());
  if (!match) return -1;
  const dt = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  );
  const sunZero = dt.getUTCDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  return (sunZero + 6) % 7; // 0 = Mon, 4 = Fri, 6 = Sun
}

const WEEKDAY_ABBR_MON_ZERO = [
  "MON",
  "TUE",
  "WED",
  "THU",
  "FRI",
  "SAT",
  "SUN",
] as const;

/**
 * Checks whether a RailKit train operates on `dateISO` using the 7-bit Mon–Sun mask
 * (`running_days`) and cross-checks `daysOfDeparture` tokens when present.
 */
export function doesRailKitTrainOperateOnDate(
  record: Pick<RailKitTrainRecord, "running_days" | "daysOfDeparture">,
  dateISO: string
): boolean {
  const monZeroIdx = getMonZeroWeekdayIndex(dateISO);
  if (monZeroIdx < 0) return false;
  const expectedAbbr = WEEKDAY_ABBR_MON_ZERO[monZeroIdx]!;

  const mask = (record.running_days ?? "").trim();
  if (/^[01]{7}$/.test(mask)) {
    return mask[monZeroIdx] === "1";
  }

  const daysText = (record.daysOfDeparture ?? "").trim().toUpperCase();
  if (!daysText) return true; // Unknown schedule mask — don't falsely drop
  if (daysText.includes("DAILY") || daysText.includes("ALL")) return true;
  return daysText
    .split(/[,\s/]+/)
    .map((t) => t.slice(0, 3))
    .includes(expectedAbbr);
}

/**
 * Parses RailKit duration strings such as `"04:10 hrs"`, `"27:30 hrs"`, or `"4:5"`.
 * Falls back to departure/arrival clock delta (handling overnight rollover).
 */
export function parseRailKitDurationMinutes(
  travelTimeStr: string | undefined,
  fromTime24: string,
  toTime24: string
): number {
  if (travelTimeStr) {
    const m = /(\d{1,3}):(\d{1,2})/.exec(travelTimeStr.trim());
    if (m) {
      const hrs = Number(m[1]);
      const mins = Number(m[2]);
      if (Number.isFinite(hrs) && Number.isFinite(mins) && hrs * 60 + mins > 0) {
        return hrs * 60 + mins;
      }
    }
  }
  const dep = parseClockToMinutes(fromTime24, 0);
  const arr = parseClockToMinutes(toTime24, 0);
  return arr >= dep ? arr - dep : arr + 1440 - dep;
}

function normalizeClock24(raw: string): string | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(raw.trim());
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

export function normalizeRailKitTrainRecord(
  record: RailKitTrainRecord,
  requestedDateISO: string,
  requestedFromCode: string,
  requestedToCode: string
): RailKitNormalizedTrain | null {
  const trainNumber = String(record.train_no ?? "").trim();
  const trainName = String(record.train_name ?? "").trim();
  const fromCode = String(record.from_stn_code ?? "").trim().toUpperCase();
  const toCode = String(record.to_stn_code ?? "").trim().toUpperCase();
  const dep24 = normalizeClock24(String(record.from_time ?? ""));
  const arr24 = normalizeClock24(String(record.to_time ?? ""));

  if (!trainNumber || !trainName || !fromCode || !toCode || !dep24 || !arr24) {
    return null;
  }

  // Validate actual boarding and destination stations match the requested segment strictly
  if (fromCode !== requestedFromCode || toCode !== requestedToCode) {
    return null;
  }

  const originalSourceCode = String(record.source_stn_code ?? fromCode)
    .trim()
    .toUpperCase();
  const originalDestinationCode = String(record.dstn_stn_code ?? toCode)
    .trim()
    .toUpperCase();

  const durationMinutes = parseRailKitDurationMinutes(
    record.travel_time,
    dep24,
    arr24
  );
  const depMins = parseClockToMinutes(dep24, 0);
  const arrivalDayOffset = Math.floor((depMins + durationMinutes) / 1440);
  const arrivalDateISO = addCalendarDaysISO(requestedDateISO, arrivalDayOffset);

  const rawDist =
    typeof record.distance === "number"
      ? record.distance
      : Number.parseFloat(String(record.distance ?? "0"));
  const distanceKm = Number.isFinite(rawDist) && rawDist > 0 ? rawDist : 0;

  const classesOfTravel = String(record.classes_of_travel ?? "")
    .split(",")
    .map((c) => c.trim())
    .filter(Boolean);

  return {
    trainNumber,
    trainName,
    trainType: String(record.train_type_name ?? "TRAIN").trim(),
    classesOfTravel,
    originalSourceCode,
    originalDestinationCode,
    boardingStationCode: fromCode,
    alightingStationCode: toCode,
    isIntermediateBoarding: originalSourceCode !== fromCode,
    isIntermediateAlighting: originalDestinationCode !== toCode,
    departureTime24: dep24,
    arrivalTime24: arr24,
    departureDateISO: requestedDateISO,
    arrivalDateISO,
    arrivalDayOffset,
    durationMinutes,
    distanceKm,
    halts:
      typeof record.halts === "number" && Number.isFinite(record.halts)
        ? record.halts
        : 0,
    runningDaysMask: String(record.running_days ?? "").trim(),
    daysOfDeparture: String(record.daysOfDeparture ?? "").trim(),
    operatesOnRequestedDate: doesRailKitTrainOperateOnDate(
      record,
      requestedDateISO
    ),
  };
}

/**
 * Lists alternative railway terminals within the same city WITHOUT silently substituting them.
 */
export function getAlternativeRailwayTerminals(
  fromStnCode: string,
  toStnCode: string,
  stations: StationHub[] = DEMO_STATIONS
): RailKitAlternativeTerminalSuggestion[] {
  const suggestions: RailKitAlternativeTerminalSuggestion[] = [];

  const collect = (code: string, direction: "origin" | "destination") => {
    const primary = stations.find(
      (s) => s.category !== "city" && s.code.toUpperCase() === code
    );
    if (!primary) return;

    const siblings = stations.filter(
      (s) =>
        s.parentCityId === primary.parentCityId &&
        s.id !== primary.id &&
        (s.category === "railway_station" || s.category === "interchange") &&
        s.supportedModes.includes("indian_railways")
    );

    for (const sib of siblings) {
      const connector = primary.nearbyConnectors?.find(
        (c) =>
          c.targetLocationId === sib.id ||
          c.targetCode.toUpperCase() === sib.code.toUpperCase()
      );
      suggestions.push({
        stationCode: sib.code,
        stationName: sib.name,
        city: sib.city,
        direction,
        connector,
        note: connector
          ? `${connector.durationMinutes} min transfer (${connector.distanceKm} km, ~₹${connector.estimatedFareINR}) from ${primary.code}`
          : `Alternative ${sib.city} railway terminal (not substituted automatically).`,
      });
    }
  };

  collect(fromStnCode, "origin");
  collect(toStnCode, "destination");
  return suggestions;
}

/**
 * Converts a normalized RailKit schedule into TripReflow's `CandidateRoute` structure
 * while keeping fare and seat inventory honestly unverified (`0` INR placeholder + explicit note).
 */
export function railKitTrainToCandidateRoute(
  train: RailKitNormalizedTrain,
  stations: StationHub[] = DEMO_STATIONS
): CandidateRoute {
  const fromHub = stations.find(
    (s) =>
      s.category !== "city" &&
      s.code.toUpperCase() === train.boardingStationCode
  );
  const toHub = stations.find(
    (s) =>
      s.category !== "city" &&
      s.code.toUpperCase() === train.alightingStationCode
  );

  const originCity = fromHub?.city ?? train.boardingStationCode;
  const destinationCity = toHub?.city ?? train.alightingStationCode;
  const boardingNote = train.isIntermediateBoarding
    ? `Intermediate boarding (train originates at ${train.originalSourceCode})`
    : `Originates at ${train.originalSourceCode}`;
  const alightingNote = train.isIntermediateAlighting
    ? `Alight en route (train ends at ${train.originalDestinationCode})`
    : `Terminates at ${train.originalDestinationCode}`;

  return {
    id: `railkit-${train.trainNumber}-${train.boardingStationCode}-${train.alightingStationCode}-${train.departureDateISO}`,
    originCity,
    destinationCity,
    originLocationIds: fromHub ? [fromHub.id] : undefined,
    destinationLocationIds: toHub ? [toHub.id] : undefined,
    viaSummary: `${train.boardingStationCode} → ${train.alightingStationCode} (${train.halts} halts • ${train.trainType})`,
    isDirectAvailable: true,
    modeCombinationLabel: `RailKit Schedule • ${train.trainType}`,
    primaryFilterCategory: ["trains"],
    legs: [
      {
        id: `rk-leg-${train.trainNumber}`,
        mode: "indian_railways",
        operator: `${train.trainNumber} ${train.trainName} (RailKit Schedule)`,
        serviceCode: train.trainNumber,
        fromStation: fromHub?.name ?? train.boardingStationCode,
        fromCode: train.boardingStationCode,
        toStation: toHub?.name ?? train.alightingStationCode,
        toCode: train.alightingStationCode,
        departureTime24: train.departureTime24,
        departureDayOffset: 0,
        arrivalTime24: train.arrivalTime24,
        arrivalDayOffset: train.arrivalDayOffset,
        durationMinutes: train.durationMinutes,
        distanceKm: train.distanceKm,
        estimatedFareINR: 0,
        pricingModel: "per_passenger",
        platformNote: `${boardingNote} • ${alightingNote} • Fare & seat availability not fetched`,
      },
    ],
    totalDurationMinutes: train.durationMinutes,
    totalCostINR: 0,
    totalDistanceKm: train.distanceKm,
    transferCount: 0,
    minimumTransferMarginMinutes: 999,
    restOpportunityMinutes: train.arrivalDayOffset > 0 ? 360 : 0,
    reliability: "high",
    reliabilityReason:
      "Verified RailKit provider schedule (live running status disabled until endpoint schema is verified).",
    recommendedFor: ["best_overall"],
    recommendedBadge: "Provider Schedule",
    isIllustrativeDemo: true, // Keeps CandidateRoute type compatible while provenance marks `scheduled`
  };
}

export function getRailKitConfigSummary() {
  const apiKey = process.env.RAIL_PROVIDER_API_KEY;
  const baseUrl = (
    process.env.RAIL_PROVIDER_API_BASE_URL?.trim() || RAILKIT_DEFAULT_BASE_URL
  ).replace(/\/+$/, "");
  const disabled = process.env.RAIL_PROVIDER_DISABLED === "true";
  return {
    configured: isConfiguredSecret(apiKey),
    disabled,
    baseUrl,
    monthlyLimit: getRailKitMonthlyLimit(),
    endpoints: RAILKIT_ENDPOINT_CAPABILITIES,
  };
}

export interface SearchRailKitParams {
  fromStnCode: string;
  toStnCode: string;
  dateISO: string;
  quotaStore?: RailKitQuotaStoreOptions;
  bypassCache?: boolean;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

/**
 * Fetches verified Indian Railways trains between two exact station codes for a specific IST date.
 * - Enforces atomic monthly quota via DynamoDB (default 50 req/month).
 * - Deduplicates concurrent identical requests & serves 24h cached schedules for 0 quota.
 * - Never fires live HTTP calls during `next build` or automated tests without explicit `fetchImpl`.
 * - Never performs blind retries on `403`, `429`, `504`, or timeout.
 */
export async function searchRailKitTrainsBetween(
  params: SearchRailKitParams
): Promise<RailKitSearchResult> {
  const fromCode = normalizeAndValidateStationCode(params.fromStnCode);
  const toCode = normalizeAndValidateStationCode(params.toStnCode);
  const dateDDMMYYYY = formatIsoDateToRailKit(params.dateISO);
  const nowISO = new Date().toISOString();

  const buildError = (
    errorCode: RailKitSearchErrorCode,
    errorMessage: string,
    quota?: RailQuotaSnapshot
  ): RailKitSearchResult => ({
    ok: false,
    errorCode,
    errorMessage,
    fromStnCode: fromCode ?? params.fromStnCode,
    toStnCode: toCode ?? params.toStnCode,
    requestedDateISO: params.dateISO,
    requestedDateDDMMYYYY: dateDDMMYYYY ?? "",
    cacheStatus: "none",
    quotaConsumed: false,
    quota,
    trains: [],
    excludedNonOperatingCount: 0,
    routes: [],
    alternativeTerminals:
      fromCode && toCode
        ? getAlternativeRailwayTerminals(fromCode, toCode)
        : [],
    provenance: {
      source: "RailKit Indian Railway Data (RapidAPI)",
      lastUpdatedISO: nowISO,
      freshness: "insufficient",
      dataStatus: "scheduled",
      coverageLimitations: [errorMessage],
    },
  });

  if (!fromCode || !toCode || fromCode === toCode) {
    return buildError(
      "invalid_station_code",
      "Provide two distinct valid Indian Railways station codes (2–5 letters, e.g., PUNE and CSMT)."
    );
  }
  if (!dateDDMMYYYY) {
    return buildError(
      "invalid_date",
      "Provide a valid calendar journey date in YYYY-MM-DD format."
    );
  }

  if (process.env.RAIL_PROVIDER_DISABLED === "true") {
    return buildError(
      "disabled",
      "Live RailKit railway lookups are currently disabled via RAIL_PROVIDER_DISABLED=true."
    );
  }

  const apiKey = process.env.RAIL_PROVIDER_API_KEY;
  if (!isConfiguredSecret(apiKey)) {
    return buildError(
      "not_configured",
      "RAIL_PROVIDER_API_KEY is not configured on the server."
    );
  }

  // Block accidental live API consumption during Next.js build or automated tests
  const isBuildOrTest =
    process.env.NEXT_PHASE === "phase-production-build" ||
    (process.env.NODE_ENV === "test" && !params.fetchImpl);
  if (isBuildOrTest) {
    return buildError(
      "build_or_test_blocked",
      "Live RailKit HTTP requests are blocked during builds and automated tests."
    );
  }

  const cacheKey = buildRailScheduleCacheKey(fromCode, toCode, dateDDMMYYYY);

  // 1. Check 24h persistent cache FIRST (0 quota consumed!)
  if (!params.bypassCache) {
    const cached = await readCachedRailSchedule<RailKitTrainRecord[]>(
      cacheKey,
      params.quotaStore
    );
    if (cached) {
      const parsed = buildSuccessResult({
        rawTrains: cached.payload,
        fromCode,
        toCode,
        dateISO: params.dateISO,
        dateDDMMYYYY,
        cacheStatus: "cached",
        fetchedAtISO: cached.fetchedAtISO,
        quotaConsumed: false,
        quota: await getRailKitQuotaStatus(params.quotaStore),
      });
      return parsed;
    }
  }

  // 2. Coalesce duplicate concurrent requests into 1 upstream call (1 quota unit max)
  const existingFlight = inFlightBetweenRequests.get(cacheKey);
  if (!params.bypassCache && existingFlight) {
    return existingFlight;
  }

  const task = (async (): Promise<RailKitSearchResult> => {
    // 3. Atomically reserve 1 request unit BEFORE making the HTTP call
    const reservation = await reserveRailKitQuotaUnit(params.quotaStore);
    if (!reservation.allowed) {
      return buildError(
        "quota_exhausted",
        reservation.reason ?? "RailKit monthly API quota exhausted.",
        reservation.snapshot
      );
    }

    const baseUrl = (
      process.env.RAIL_PROVIDER_API_BASE_URL?.trim() || RAILKIT_DEFAULT_BASE_URL
    ).replace(/\/+$/, "");
    const url = `${baseUrl}/api/v1/trains/between/${encodeURIComponent(
      fromCode
    )}/${encodeURIComponent(toCode)}?date=${encodeURIComponent(dateDDMMYYYY)}`;

    const fetchFn = params.fetchImpl ?? fetch;
    const timeoutMs = params.timeoutMs ?? RAILKIT_TIMEOUT_MS;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetchFn(url, {
        method: "GET",
        headers: {
          Accept: "application/json",
          "x-rapidapi-host": RAILKIT_RAPIDAPI_HOST,
          "x-rapidapi-key": apiKey.trim(),
        },
        signal: controller.signal,
        cache: "no-store",
      });
      clearTimeout(timer);

      if (res.status === 401 || res.status === 403) {
        return {
          ...buildError(
            "auth_failed",
            `RailKit rejected server credentials (HTTP ${res.status}).`,
            reservation.snapshot
          ),
          quotaConsumed: true,
        };
      }
      if (res.status === 429) {
        return {
          ...buildError(
            "rate_limited",
            "RailKit RapidAPI rate limit or monthly quota reached (HTTP 429).",
            reservation.snapshot
          ),
          quotaConsumed: true,
        };
      }
      if (res.status === 504 || res.status >= 500) {
        return {
          ...buildError(
            res.status === 504 ? "upstream_timeout" : "upstream_unavailable",
            `RailKit upstream error (HTTP ${res.status}). No automatic retry performed to protect monthly quota.`,
            reservation.snapshot
          ),
          quotaConsumed: true,
        };
      }
      if (!res.ok) {
        const bodyText = sanitizeSecret(
          await res.text().catch(() => ""),
          apiKey
        );
        return {
          ...buildError(
            "upstream_unavailable",
            `RailKit returned HTTP ${res.status}${bodyText ? ` (${bodyText.slice(0, 120)})` : ""}.`,
            reservation.snapshot
          ),
          quotaConsumed: true,
        };
      }

      const json = (await res.json()) as {
        success?: boolean;
        data?: RailKitTrainRecord[];
      };

      if (json.success === false || !Array.isArray(json.data)) {
        return {
          ...buildError(
            "invalid_response",
            "RailKit returned an unexpected schedule payload format.",
            reservation.snapshot
          ),
          quotaConsumed: true,
        };
      }

      // Cache raw verified provider array (24h TTL) so repeat requests consume 0 quota
      await writeCachedRailSchedule(cacheKey, json.data, params.quotaStore);

      return buildSuccessResult({
        rawTrains: json.data,
        fromCode,
        toCode,
        dateISO: params.dateISO,
        dateDDMMYYYY,
        cacheStatus: "live",
        fetchedAtISO: new Date().toISOString(),
        quotaConsumed: true,
        quota: reservation.snapshot,
      });
    } catch (err) {
      clearTimeout(timer);
      const isAbort =
        err instanceof Error &&
        (err.name === "AbortError" ||
          err.message.toLowerCase().includes("abort"));
      return {
        ...buildError(
          isAbort ? "upstream_timeout" : "upstream_unavailable",
          isAbort
            ? `RailKit request timed out after ${timeoutMs} ms. No automatic retry performed to protect monthly quota.`
            : "RailKit provider unreachable due to a network error.",
          reservation.snapshot
        ),
        quotaConsumed: true,
      };
    }
  })();

  inFlightBetweenRequests.set(cacheKey, task);
  try {
    return await task;
  } finally {
    inFlightBetweenRequests.delete(cacheKey);
  }
}

function buildSuccessResult(params: {
  rawTrains: RailKitTrainRecord[];
  fromCode: string;
  toCode: string;
  dateISO: string;
  dateDDMMYYYY: string;
  cacheStatus: "live" | "cached";
  fetchedAtISO: string;
  quotaConsumed: boolean;
  quota: RailQuotaSnapshot;
}): RailKitSearchResult {
  const normalized = params.rawTrains
    .map((r) =>
      normalizeRailKitTrainRecord(
        r,
        params.dateISO,
        params.fromCode,
        params.toCode
      )
    )
    .filter((t): t is RailKitNormalizedTrain => t !== null);

  const operatingTrains = normalized.filter((t) => t.operatesOnRequestedDate);
  const excludedNonOperatingCount = normalized.length - operatingTrains.length;

  const routes = operatingTrains.map((t) => railKitTrainToCandidateRoute(t));

  return {
    ok: true,
    fromStnCode: params.fromCode,
    toStnCode: params.toCode,
    requestedDateISO: params.dateISO,
    requestedDateDDMMYYYY: params.dateDDMMYYYY,
    cacheStatus: params.cacheStatus,
    quotaConsumed: params.quotaConsumed,
    quota: params.quota,
    trains: operatingTrains,
    excludedNonOperatingCount,
    routes,
    alternativeTerminals: getAlternativeRailwayTerminals(
      params.fromCode,
      params.toCode
    ),
    provenance: {
      source: "RailKit Indian Railway Data (RapidAPI)",
      lastUpdatedISO: params.fetchedAtISO,
      freshness: params.cacheStatus === "live" ? "live" : "recent",
      dataStatus: "scheduled",
      coverageLimitations: [
        "Timetable schedule only — live running status, delays, fares, and seat availability are NOT fetched on this endpoint.",
        "Confirm provider redistribution & commercial terms before opening public live lookups.",
      ],
    },
  };
}

/**
 * Disabled modular stubs for the 11 additional unverified RailKit endpoints.
 * None of these invent paths, schemas, or mock live data.
 */
export function callUnverifiedRailKitEndpoint(
  endpoint: Exclude<RailKitEndpointCapabilityName, "trains_between">
) {
  const desc = RAILKIT_ENDPOINT_CAPABILITIES.find((e) => e.endpoint === endpoint);
  return {
    status: "unavailable" as const,
    endpoint,
    verifiedSchema: false,
    reason:
      desc?.note ??
      `RailKit endpoint '${endpoint}' is disabled pending verified provider documentation.`,
  };
}
