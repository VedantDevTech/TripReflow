import type {
  ProviderDataProvenance,
  StandardizedScheduleStop,
} from "@/lib/providers/types";

export interface GtfsAgencyRecord {
  agencyId: string;
  agencyName: string;
  agencyUrl?: string;
  agencyTimezone: string;
}

export interface GtfsStopRecord {
  stopId: string;
  stopCode?: string;
  stopName: string;
  stopLat: number;
  stopLon: number;
  locationType?: number;
  parentStation?: string;
  namespace?: string;
}

export interface GtfsRouteRecord {
  routeId: string;
  agencyId?: string;
  routeShortName: string;
  routeLongName: string;
  routeType: number; // 0=tram, 1=metro/subway, 2=rail, 3=bus
  routeColor?: string;
  routeTextColor?: string;
  namespace?: string;
}

export interface GtfsTripRecord {
  tripId: string;
  routeId: string;
  serviceId: string;
  tripHeadsign?: string;
  directionId?: number;
  shapeId?: string;
}

export interface GtfsStopTimeRecord {
  tripId: string;
  arrivalTime24: string;
  departureTime24: string;
  /** Seconds since service-day midnight (may exceed 86,400 for overnight trips >= 24:00:00) */
  arrivalSeconds: number;
  departureSeconds: number;
  arrivalDayOffset: number;
  departureDayOffset: number;
  stopId: string;
  stopSequence: number;
}

export interface GtfsCalendarRecord {
  serviceId: string;
  days: [boolean, boolean, boolean, boolean, boolean, boolean, boolean]; // Sun=0..Sat=6
  startDateYYYYMMDD: string;
  endDateYYYYMMDD: string;
}

export interface GtfsCalendarDateException {
  serviceId: string;
  dateYYYYMMDD: string;
  exceptionType: 1 | 2; // 1 = added, 2 = removed
}

export interface GtfsShapePoint {
  lat: number;
  lon: number;
  sequence: number;
}

export interface GtfsTransferRecord {
  fromStopId: string;
  toStopId: string;
  transferType: number;
  minTransferTimeSeconds: number;
}

export interface GtfsFrequencyRecord {
  tripId: string;
  startTimeSeconds: number;
  endTimeSeconds: number;
  headwaySeconds: number;
  exactTimes: boolean;
}

export interface GtfsFareAttributeRecord {
  fareId: string;
  price: number;
  currencyType: string;
  paymentMethod: number;
  transfers?: number;
}

export interface GtfsFareRuleRecord {
  fareId: string;
  routeId?: string;
  originId?: string;
  destinationId?: string;
  containsId?: string;
}

export type GtfsCalendarHealthStatus =
  | "valid"
  | "expired"
  | "not_yet_active"
  | "missing_calendar";

export interface GtfsCalendarHealth {
  status: GtfsCalendarHealthStatus;
  earliestStartYYYYMMDD: string | null;
  latestEndYYYYMMDD: string | null;
  note: string;
}

export interface ParsedGtfsStaticBundle {
  stops: GtfsStopRecord[];
  stopTimesByTrip: Map<string, StandardizedScheduleStop[]>;
  provenance: ProviderDataProvenance;
}

export interface ParsedGtfsFeed {
  namespace: string;
  agencies: GtfsAgencyRecord[];
  stops: GtfsStopRecord[];
  routes: GtfsRouteRecord[];
  trips: GtfsTripRecord[];
  stopTimesByTrip: Map<string, GtfsStopTimeRecord[]>;
  calendars: GtfsCalendarRecord[];
  calendarDates: GtfsCalendarDateException[];
  shapesById: Map<string, GtfsShapePoint[]>;
  transfers: GtfsTransferRecord[];
  frequencies: GtfsFrequencyRecord[];
  fareAttributes: GtfsFareAttributeRecord[];
  fareRules: GtfsFareRuleRecord[];
  calendarHealth: GtfsCalendarHealth;
  provenance: ProviderDataProvenance;
}

function splitCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      fields.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

export function parseGtfsCsv(csvText: string): Record<string, string>[] {
  const lines = csvText
    .replace(/^\uFEFF/, "")
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) return [];
  const headers = splitCsvLine(lines[0]!).map((h) => h.trim());
  const rows: Record<string, string>[] = [];

  for (let idx = 1; idx < lines.length; idx += 1) {
    const values = splitCsvLine(lines[idx]!);
    const record: Record<string, string> = {};
    for (let c = 0; c < headers.length; c += 1) {
      record[headers[c]!] = values[c] ?? "";
    }
    rows.push(record);
  }
  return rows;
}

/**
 * Parses GTFS clock times including overnight services >= 24:00:00 (e.g. "25:15:00" -> dayOffset=1, 01:15).
 */
export function parseGtfsClock(raw: string): {
  time24: string;
  seconds: number;
  dayOffset: number;
} {
  const parts = raw.trim().split(":");
  const rawHours = Number(parts[0] ?? 0);
  const rawMins = Number(parts[1] ?? 0);
  const rawSecs = Number(parts[2] ?? 0);
  const safeH = Number.isFinite(rawHours) && rawHours >= 0 ? Math.floor(rawHours) : 0;
  const safeM = Number.isFinite(rawMins) && rawMins >= 0 ? Math.floor(rawMins) : 0;
  const safeS = Number.isFinite(rawSecs) && rawSecs >= 0 ? Math.floor(rawSecs) : 0;

  const seconds = safeH * 3600 + safeM * 60 + safeS;
  const dayOffset = Math.floor(seconds / 86_400);
  const modSecs = seconds % 86_400;
  const hh = String(Math.floor(modSecs / 3600)).padStart(2, "0");
  const mm = String(Math.floor((modSecs % 3600) / 60)).padStart(2, "0");
  return { time24: `${hh}:${mm}`, seconds, dayOffset };
}

function namespaceId(namespace: string, rawId: string): string {
  const clean = rawId.trim();
  if (!namespace) return clean;
  return `${namespace}:${clean}`;
}

function normalizeDateYYYYMMDD(raw: string): string | null {
  const clean = raw.trim().replace(/-/g, "");
  if (!/^\d{8}$/.test(clean)) return null;
  const y = Number(clean.slice(0, 4));
  const m = Number(clean.slice(4, 6));
  const d = Number(clean.slice(6, 8));
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() + 1 !== m ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return clean;
}

/**
 * Computes GTFS service-calendar health against a reference IST date.
 */
export function evaluateGtfsCalendarHealth(
  calendars: GtfsCalendarRecord[],
  calendarDates: GtfsCalendarDateException[],
  referenceDateYYYYMMDD: string
): GtfsCalendarHealth {
  const allDates: string[] = [];
  for (const c of calendars) {
    allDates.push(c.startDateYYYYMMDD, c.endDateYYYYMMDD);
  }
  for (const cd of calendarDates) {
    if (cd.exceptionType === 1) allDates.push(cd.dateYYYYMMDD);
  }

  if (allDates.length === 0) {
    return {
      status: "missing_calendar",
      earliestStartYYYYMMDD: null,
      latestEndYYYYMMDD: null,
      note: "Feed omits calendar.txt and added calendar_dates.txt entries; service-day filtering cannot be verified.",
    };
  }

  allDates.sort();
  const earliest = allDates[0]!;
  const latest = allDates[allDates.length - 1]!;

  if (referenceDateYYYYMMDD > latest) {
    return {
      status: "expired",
      earliestStartYYYYMMDD: earliest,
      latestEndYYYYMMDD: latest,
      note: `GTFS calendar expired on ${latest} (requested ${referenceDateYYYYMMDD}). Refresh dataset before relying on exact service days.`,
    };
  }
  if (referenceDateYYYYMMDD < earliest) {
    return {
      status: "not_yet_active",
      earliestStartYYYYMMDD: earliest,
      latestEndYYYYMMDD: latest,
      note: `GTFS calendar begins ${earliest} (requested ${referenceDateYYYYMMDD}).`,
    };
  }
  return {
    status: "valid",
    earliestStartYYYYMMDD: earliest,
    latestEndYYYYMMDD: latest,
    note: `GTFS calendar covers ${earliest} through ${latest}.`,
  };
}

/**
 * Checks whether a namespaced `serviceId` operates on `dateInput` (`YYYY-MM-DD` or `YYYYMMDD`),
 * honoring `calendar.txt` weekday masks and `calendar_dates.txt` holiday overrides.
 */
export function isGtfsServiceActiveOnDate(
  feed: Pick<ParsedGtfsFeed, "calendars" | "calendarDates">,
  serviceId: string,
  dateInput: string
): boolean {
  const dateKey = normalizeDateYYYYMMDD(dateInput);
  if (!dateKey) return false;

  // 1. Explicit holiday / special-date exception takes highest precedence
  const exception = feed.calendarDates.find(
    (cd) => cd.serviceId === serviceId && cd.dateYYYYMMDD === dateKey
  );
  if (exception) {
    return exception.exceptionType === 1;
  }

  // 2. Weekly calendar.txt window check
  const cal = feed.calendars.find((c) => c.serviceId === serviceId);
  if (!cal) {
    // No calendar entry and no exception -> inactive on this date
    return false;
  }
  if (dateKey < cal.startDateYYYYMMDD || dateKey > cal.endDateYYYYMMDD) {
    return false;
  }
  const dt = new Date(
    Date.UTC(
      Number(dateKey.slice(0, 4)),
      Number(dateKey.slice(4, 6)) - 1,
      Number(dateKey.slice(6, 8))
    )
  );
  return cal.days[dt.getUTCDay()] === true;
}

/**
 * Expands `frequencies.txt` headway ranges into concrete scheduled departure offsets (seconds).
 */
export function expandGtfsFrequencyDepartures(
  freq: GtfsFrequencyRecord
): number[] {
  if (
    freq.headwaySeconds <= 0 ||
    freq.endTimeSeconds <= freq.startTimeSeconds
  ) {
    return [];
  }
  const result: number[] = [];
  for (
    let t = freq.startTimeSeconds;
    t < freq.endTimeSeconds && result.length < 300;
    t += freq.headwaySeconds
  ) {
    result.push(t);
  }
  return result;
}

/**
 * Parses a complete static GTFS feed from extracted `.txt` file contents, supporting all
 * core and optional tables (`agency`, `stops`, `routes`, `trips`, `stop_times`, `calendar`,
 * `calendar_dates`, `shapes`, `transfers`, `frequencies`, `fare_attributes`, `fare_rules`).
 */
export function parseCompleteGtfsFeed(params: {
  namespace: string;
  agencySourceLabel: string;
  files: Map<string, string>;
  referenceDateISO?: string;
  fetchedAtISO?: string;
}): ParsedGtfsFeed {
  const ns = params.namespace.trim().toLowerCase();
  const fetchedAtISO = params.fetchedAtISO ?? new Date().toISOString();
  const refDateKey =
    normalizeDateYYYYMMDD(params.referenceDateISO ?? fetchedAtISO.slice(0, 10)) ??
    "20261222";

  const getTable = (name: string) =>
    parseGtfsCsv(params.files.get(name.toLowerCase()) ?? "");

  const agencies: GtfsAgencyRecord[] = getTable("agency.txt").map((row) => ({
    agencyId: namespaceId(ns, row.agency_id || "default"),
    agencyName: row.agency_name || params.agencySourceLabel,
    agencyUrl: row.agency_url || undefined,
    agencyTimezone: row.agency_timezone || "Asia/Kolkata",
  }));

  const stops: GtfsStopRecord[] = [];
  for (const row of getTable("stops.txt")) {
    const rawId = row.stop_id ?? "";
    const stopName = row.stop_name ?? "";
    const lat = Number(row.stop_lat);
    const lon = Number(row.stop_lon);
    if (!rawId || !stopName || !Number.isFinite(lat) || !Number.isFinite(lon)) {
      continue;
    }
    stops.push({
      stopId: namespaceId(ns, rawId),
      stopCode: row.stop_code || rawId,
      stopName,
      stopLat: lat,
      stopLon: lon,
      locationType: row.location_type ? Number(row.location_type) : undefined,
      parentStation: row.parent_station
        ? namespaceId(ns, row.parent_station)
        : undefined,
      namespace: ns,
    });
  }

  const routes: GtfsRouteRecord[] = [];
  for (const row of getTable("routes.txt")) {
    const rawId = row.route_id ?? "";
    if (!rawId) continue;
    const shortName = (row.route_short_name ?? "").trim();
    const longName = (row.route_long_name ?? "").trim();
    const routeType = Number(row.route_type);
    routes.push({
      routeId: namespaceId(ns, rawId),
      agencyId: row.agency_id ? namespaceId(ns, row.agency_id) : undefined,
      routeShortName: shortName || longName || rawId,
      routeLongName: longName || shortName || rawId,
      routeType: Number.isFinite(routeType) ? routeType : 3,
      routeColor: row.route_color ? `#${row.route_color.replace(/^#/, "")}` : undefined,
      routeTextColor: row.route_text_color
        ? `#${row.route_text_color.replace(/^#/, "")}`
        : undefined,
      namespace: ns,
    });
  }

  const trips: GtfsTripRecord[] = [];
  for (const row of getTable("trips.txt")) {
    const rawTripId = row.trip_id ?? "";
    const rawRouteId = row.route_id ?? "";
    const rawServiceId = row.service_id ?? "";
    if (!rawTripId || !rawRouteId || !rawServiceId) continue;
    trips.push({
      tripId: namespaceId(ns, rawTripId),
      routeId: namespaceId(ns, rawRouteId),
      serviceId: namespaceId(ns, rawServiceId),
      tripHeadsign: row.trip_headsign || undefined,
      directionId: row.direction_id !== undefined && row.direction_id !== "" ? Number(row.direction_id) : undefined,
      shapeId: row.shape_id ? namespaceId(ns, row.shape_id) : undefined,
    });
  }

  const stopTimesByTrip = new Map<string, GtfsStopTimeRecord[]>();
  for (const row of getTable("stop_times.txt")) {
    const rawTripId = row.trip_id ?? "";
    const rawStopId = row.stop_id ?? "";
    const seq = Number(row.stop_sequence);
    if (!rawTripId || !rawStopId || !Number.isFinite(seq)) continue;
    const tripId = namespaceId(ns, rawTripId);
    const arr = parseGtfsClock(row.arrival_time ?? row.departure_time ?? "00:00:00");
    const dep = parseGtfsClock(row.departure_time ?? row.arrival_time ?? "00:00:00");
    const list = stopTimesByTrip.get(tripId) ?? [];
    list.push({
      tripId,
      stopId: namespaceId(ns, rawStopId),
      stopSequence: seq,
      arrivalTime24: arr.time24,
      departureTime24: dep.time24,
      arrivalSeconds: arr.seconds,
      departureSeconds: dep.seconds,
      arrivalDayOffset: arr.dayOffset,
      departureDayOffset: dep.dayOffset,
    });
    stopTimesByTrip.set(tripId, list);
  }
  for (const list of stopTimesByTrip.values()) {
    list.sort((a, b) => a.stopSequence - b.stopSequence);
  }

  const calendars: GtfsCalendarRecord[] = [];
  for (const row of getTable("calendar.txt")) {
    const rawSid = row.service_id ?? "";
    const start = normalizeDateYYYYMMDD(row.start_date ?? "");
    const end = normalizeDateYYYYMMDD(row.end_date ?? "");
    if (!rawSid || !start || !end) continue;
    calendars.push({
      serviceId: namespaceId(ns, rawSid),
      days: [
        row.sunday === "1",
        row.monday === "1",
        row.tuesday === "1",
        row.wednesday === "1",
        row.thursday === "1",
        row.friday === "1",
        row.saturday === "1",
      ],
      startDateYYYYMMDD: start,
      endDateYYYYMMDD: end,
    });
  }

  const calendarDates: GtfsCalendarDateException[] = [];
  for (const row of getTable("calendar_dates.txt")) {
    const rawSid = row.service_id ?? "";
    const dt = normalizeDateYYYYMMDD(row.date ?? "");
    const type = Number(row.exception_type);
    if (!rawSid || !dt || (type !== 1 && type !== 2)) continue;
    calendarDates.push({
      serviceId: namespaceId(ns, rawSid),
      dateYYYYMMDD: dt,
      exceptionType: type,
    });
  }

  const shapesById = new Map<string, GtfsShapePoint[]>();
  for (const row of getTable("shapes.txt")) {
    const rawShape = row.shape_id ?? "";
    const lat = Number(row.shape_pt_lat);
    const lon = Number(row.shape_pt_lon);
    const seq = Number(row.shape_pt_sequence);
    if (!rawShape || !Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(seq)) {
      continue;
    }
    const shapeId = namespaceId(ns, rawShape);
    const list = shapesById.get(shapeId) ?? [];
    list.push({ lat, lon, sequence: seq });
    shapesById.set(shapeId, list);
  }
  for (const pts of shapesById.values()) {
    pts.sort((a, b) => a.sequence - b.sequence);
  }

  const transfers: GtfsTransferRecord[] = [];
  for (const row of getTable("transfers.txt")) {
    if (!row.from_stop_id || !row.to_stop_id) continue;
    transfers.push({
      fromStopId: namespaceId(ns, row.from_stop_id),
      toStopId: namespaceId(ns, row.to_stop_id),
      transferType: Number(row.transfer_type ?? 0) || 0,
      minTransferTimeSeconds: Math.max(0, Number(row.min_transfer_time ?? 0) || 0),
    });
  }

  const frequencies: GtfsFrequencyRecord[] = [];
  for (const row of getTable("frequencies.txt")) {
    if (!row.trip_id || !row.start_time || !row.end_time) continue;
    const start = parseGtfsClock(row.start_time);
    const end = parseGtfsClock(row.end_time);
    const headway = Number(row.headway_secs ?? 0);
    if (!Number.isFinite(headway) || headway <= 0) continue;
    frequencies.push({
      tripId: namespaceId(ns, row.trip_id),
      startTimeSeconds: start.seconds,
      endTimeSeconds: end.seconds,
      headwaySeconds: Math.round(headway),
      exactTimes: row.exact_times === "1",
    });
  }

  const fareAttributes: GtfsFareAttributeRecord[] = [];
  for (const row of getTable("fare_attributes.txt")) {
    const rawId = row.fare_id ?? "";
    const price = Number(row.price);
    if (!rawId || !Number.isFinite(price) || price < 0) continue;
    fareAttributes.push({
      fareId: namespaceId(ns, rawId),
      price,
      currencyType: (row.currency_type || "INR").toUpperCase(),
      paymentMethod: Number(row.payment_method ?? 0) || 0,
      transfers: row.transfers !== undefined && row.transfers !== "" ? Number(row.transfers) : undefined,
    });
  }

  const fareRules: GtfsFareRuleRecord[] = [];
  for (const row of getTable("fare_rules.txt")) {
    if (!row.fare_id) continue;
    fareRules.push({
      fareId: namespaceId(ns, row.fare_id),
      routeId: row.route_id ? namespaceId(ns, row.route_id) : undefined,
      originId: row.origin_id || undefined,
      destinationId: row.destination_id || undefined,
      containsId: row.contains_id || undefined,
    });
  }

  const calendarHealth = evaluateGtfsCalendarHealth(
    calendars,
    calendarDates,
    refDateKey
  );

  const limitations = [
    "Static GTFS provides published/community-compiled schedules (`scheduled`), not live GPS tracking, actual delays, or confirmed seat availability.",
  ];
  if (calendarHealth.status !== "valid") {
    limitations.push(calendarHealth.note);
  }

  return {
    namespace: ns,
    agencies,
    stops,
    routes,
    trips,
    stopTimesByTrip,
    calendars,
    calendarDates,
    shapesById,
    transfers,
    frequencies,
    fareAttributes,
    fareRules,
    calendarHealth,
    provenance: {
      source: params.agencySourceLabel,
      lastUpdatedISO: fetchedAtISO,
      freshness: calendarHealth.status === "valid" ? "recent" : "stale",
      dataStatus: "scheduled",
      coverageLimitations: limitations,
    },
  };
}

/**
 * Legacy helper preserved for existing tests & callers (`stops.txt` + `stop_times.txt`).
 */
export function parseGtfsStaticTables(params: {
  agencySourceLabel: string;
  stopsCsv: string;
  stopTimesCsv: string;
  fetchedAtISO?: string;
}): ParsedGtfsStaticBundle {
  const fetchedAtISO = params.fetchedAtISO ?? new Date().toISOString();
  const rawStops = parseGtfsCsv(params.stopsCsv);
  const rawStopTimes = parseGtfsCsv(params.stopTimesCsv);

  const stopsById = new Map<string, GtfsStopRecord>();
  const stops: GtfsStopRecord[] = [];

  for (const row of rawStops) {
    const stopId = row.stop_id ?? "";
    const stopName = row.stop_name ?? "";
    const lat = Number(row.stop_lat);
    const lon = Number(row.stop_lon);
    if (!stopId || !stopName || !Number.isFinite(lat) || !Number.isFinite(lon)) {
      continue;
    }
    const rec: GtfsStopRecord = {
      stopId,
      stopCode: row.stop_code || stopId,
      stopName,
      stopLat: lat,
      stopLon: lon,
    };
    stopsById.set(stopId, rec);
    stops.push(rec);
  }

  const groupedRaw = new Map<string, GtfsStopTimeRecord[]>();
  for (const row of rawStopTimes) {
    const tripId = row.trip_id ?? "";
    const stopId = row.stop_id ?? "";
    const seq = Number(row.stop_sequence);
    if (!tripId || !stopId || !Number.isFinite(seq)) continue;
    const arr = parseGtfsClock(row.arrival_time ?? "00:00:00");
    const dep = parseGtfsClock(row.departure_time ?? "00:00:00");
    const list = groupedRaw.get(tripId) ?? [];
    list.push({
      tripId,
      stopId,
      stopSequence: seq,
      arrivalTime24: arr.time24,
      departureTime24: dep.time24,
      arrivalSeconds: arr.seconds,
      departureSeconds: dep.seconds,
      arrivalDayOffset: arr.dayOffset,
      departureDayOffset: dep.dayOffset,
    });
    groupedRaw.set(tripId, list);
  }

  const stopTimesByTrip = new Map<string, StandardizedScheduleStop[]>();
  for (const [tripId, items] of groupedRaw.entries()) {
    items.sort((a, b) => a.stopSequence - b.stopSequence);
    stopTimesByTrip.set(
      tripId,
      items.map((st) => {
        const stopMeta = stopsById.get(st.stopId);
        return {
          stationCode: stopMeta?.stopCode ?? st.stopId,
          stationName: stopMeta?.stopName ?? st.stopId,
          sequence: st.stopSequence,
          scheduledArrival24: st.arrivalTime24,
          scheduledDeparture24: st.departureTime24,
        };
      })
    );
  }

  return {
    stops,
    stopTimesByTrip,
    provenance: {
      source: params.agencySourceLabel,
      lastUpdatedISO: fetchedAtISO,
      freshness: "recent",
      dataStatus: "scheduled",
      coverageLimitations: [
        "Static GTFS provides published agency timetables (`scheduled`), not real-time vehicle GPS (`GTFS-RT`).",
      ],
    },
  };
}
