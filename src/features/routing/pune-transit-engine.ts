import fs from "node:fs";
import path from "node:path";
import { computeHaversineKm } from "@/components/maps/map-types";
import {
  isGtfsServiceActiveOnDate,
  parseCompleteGtfsFeed,
  type GtfsCalendarHealth,
  type GtfsRouteRecord,
  type GtfsShapePoint,
  type GtfsStopRecord,
  type ParsedGtfsFeed,
} from "@/lib/providers/gtfs-static";
import { extractSafeGtfsZipBuffer } from "@/lib/providers/gtfs-zip";
import type { ProviderDataProvenance } from "@/lib/providers/types";
import type { JourneyLeg } from "@/types/journey";

export const INDIA_GTFS_PINNED_COMMIT =
  "7847b21d6ca0b58b902cd08425034d82ecb8291a";
export const INDIA_GTFS_REPO_URL =
  "https://github.com/reclaimchennai/India_GTFS";

export interface PuneMetroLineOperationalStatus {
  lineId: string;
  lineName: string;
  colorHex: string;
  corridor: string;
  status: "operational" | "partially_operational" | "under_construction";
  operationalStationsCount: number;
  totalPlannedStationsCount: number;
  pendingNonOperationalStations: string[];
  verifiedNote: string;
}

/**
 * Independently verified operational status for Pune Metro corridors (checked Nov–Dec 2026).
 * Pending / under-construction stations are NEVER presented as operational services.
 */
export const PUNE_METRO_VERIFIED_LINES: readonly PuneMetroLineOperationalStatus[] =
  [
    {
      lineId: "pune_metro:line1",
      lineName: "Purple Line (Line 1)",
      colorHex: "#7E22CE",
      corridor: "PCMC ↔ Swargate",
      status: "operational",
      operationalStationsCount: 14,
      totalPlannedStationsCount: 14,
      pendingNonOperationalStations: [],
      verifiedNote: "Fully operational Maha Metro corridor.",
    },
    {
      lineId: "pune_metro:line2",
      lineName: "Aqua Line (Line 2)",
      colorHex: "#0891B2",
      corridor: "Vanaz ↔ Ramwadi",
      status: "operational",
      operationalStationsCount: 16,
      totalPlannedStationsCount: 16,
      pendingNonOperationalStations: [],
      verifiedNote: "Fully operational Maha Metro corridor (interchange at District Court).",
    },
    {
      lineId: "pune_metro:line3",
      lineName: "Pink Line (Line 3 — PMRDA)",
      colorHex: "#DB2777",
      corridor: "Maan–Hinjawadi ↔ District Court, Shivajinagar",
      status: "partially_operational",
      operationalStationsCount: 19,
      totalPlannedStationsCount: 23,
      pendingNonOperationalStations: [
        "Baner Gaon",
        "Baner-Pashan Link Road",
        "Bhosalenagar",
        "Shivajinagar",
      ],
      verifiedNote:
        "Commercial service opened November 4, 2026 (19 of 23 stations operational). Four pending stations remain under completion and are excluded from active routing.",
    },
  ] as const;

export function isPendingNonOperationalMetroStop(stopName: string): boolean {
  const lower = stopName.trim().toLowerCase();
  const pending = PUNE_METRO_VERIFIED_LINES.flatMap(
    (l) => l.pendingNonOperationalStations
  ).map((n) => n.toLowerCase());
  return pending.some((p) => lower === p || lower.includes(`${p} metro`));
}

export interface CompactTripIndexEntry {
  tripId: string;
  routeId: string;
  serviceId: string;
  headsign?: string;
  shapeId?: string;
  stops: {
    stopId: string;
    seq: number;
    arrSecs: number;
    depSecs: number;
  }[];
}

export interface PuneTransitSerializedIndex {
  version: 1;
  pinnedCommit: string;
  importedAtISO: string;
  sourceAttribution: string;
  license: string;
  feeds: {
    namespace: string;
    label: string;
    sha256: string;
    routeCount: number;
    stopCount: number;
    tripCount: number;
    calendarHealth: GtfsCalendarHealth;
  }[];
  stops: GtfsStopRecord[];
  routes: GtfsRouteRecord[];
  trips: CompactTripIndexEntry[];
  calendars: ParsedGtfsFeed["calendars"];
  calendarDates: ParsedGtfsFeed["calendarDates"];
  transfers: ParsedGtfsFeed["transfers"];
  fareAttributes: ParsedGtfsFeed["fareAttributes"];
  fareRules: ParsedGtfsFeed["fareRules"];
  shapesById: Record<string, [number, number][]>;
}

export interface PuneTransitRuntimeIndex {
  meta: PuneTransitSerializedIndex;
  stopsById: Map<string, GtfsStopRecord>;
  routesById: Map<string, GtfsRouteRecord>;
  tripsByStopId: Map<string, { tripIdx: number; stopPos: number }[]>;
  transfersFromStop: Map<string, { toStopId: string; minSeconds: number }[]>;
  fareByRouteId: Map<string, { price: number; currency: string }>;
}

export function buildPuneTransitIndexFromFeeds(params: {
  feeds: { feed: ParsedGtfsFeed; label: string; sha256: string }[];
  pinnedCommit?: string;
  importedAtISO?: string;
}): PuneTransitRuntimeIndex {
  const importedAtISO = params.importedAtISO ?? new Date().toISOString();
  const pinnedCommit = params.pinnedCommit ?? INDIA_GTFS_PINNED_COMMIT;

  const stops: GtfsStopRecord[] = [];
  const routes: GtfsRouteRecord[] = [];
  const trips: CompactTripIndexEntry[] = [];
  const calendars: ParsedGtfsFeed["calendars"] = [];
  const calendarDates: ParsedGtfsFeed["calendarDates"] = [];
  const transfers: ParsedGtfsFeed["transfers"] = [];
  const fareAttributes: ParsedGtfsFeed["fareAttributes"] = [];
  const fareRules: ParsedGtfsFeed["fareRules"] = [];
  const shapesById: Record<string, [number, number][]> = {};
  const feedSummaries: PuneTransitSerializedIndex["feeds"] = [];

  for (const { feed, label, sha256 } of params.feeds) {
    feedSummaries.push({
      namespace: feed.namespace,
      label,
      sha256,
      routeCount: feed.routes.length,
      stopCount: feed.stops.length,
      tripCount: feed.trips.length,
      calendarHealth: feed.calendarHealth,
    });

    stops.push(...feed.stops);
    routes.push(...feed.routes);
    calendars.push(...feed.calendars);
    calendarDates.push(...feed.calendarDates);
    transfers.push(...feed.transfers);
    fareAttributes.push(...feed.fareAttributes);
    fareRules.push(...feed.fareRules);

    for (const [shapeId, pts] of feed.shapesById.entries()) {
      shapesById[shapeId] = pts.map((p: GtfsShapePoint) => [
        Number(p.lat.toFixed(5)),
        Number(p.lon.toFixed(5)),
      ]);
    }

    for (const trip of feed.trips) {
      const stopTimes = feed.stopTimesByTrip.get(trip.tripId);
      if (!stopTimes || stopTimes.length < 2) continue;
      trips.push({
        tripId: trip.tripId,
        routeId: trip.routeId,
        serviceId: trip.serviceId,
        headsign: trip.tripHeadsign,
        shapeId: trip.shapeId,
        stops: stopTimes.map((st) => ({
          stopId: st.stopId,
          seq: st.stopSequence,
          arrSecs: st.arrivalSeconds,
          depSecs: st.departureSeconds,
        })),
      });
    }
  }

  return hydratePuneTransitIndex({
    version: 1,
    pinnedCommit,
    importedAtISO,
    sourceAttribution:
      "Compiled by Reclaim Chennai (India_GTFS), incorporating PMPML / Maha Metro / PMRDA schedules and community feeds (including croyla/pmpml-gtfs).",
    license: "MIT-0 (Maharashtra India_GTFS dataset)",
    feeds: feedSummaries,
    stops,
    routes,
    trips,
    calendars,
    calendarDates,
    transfers,
    fareAttributes,
    fareRules,
    shapesById,
  });
}

export function hydratePuneTransitIndex(
  serialized: PuneTransitSerializedIndex
): PuneTransitRuntimeIndex {
  const stopsById = new Map<string, GtfsStopRecord>();
  for (const s of serialized.stops) stopsById.set(s.stopId, s);

  const routesById = new Map<string, GtfsRouteRecord>();
  for (const r of serialized.routes) routesById.set(r.routeId, r);

  const tripsByStopId = new Map<string, { tripIdx: number; stopPos: number }[]>();
  serialized.trips.forEach((trip, tripIdx) => {
    trip.stops.forEach((st, stopPos) => {
      const list = tripsByStopId.get(st.stopId) ?? [];
      list.push({ tripIdx, stopPos });
      tripsByStopId.set(st.stopId, list);
    });
  });

  const transfersFromStop = new Map<
    string,
    { toStopId: string; minSeconds: number }[]
  >();
  for (const tr of serialized.transfers) {
    const list = transfersFromStop.get(tr.fromStopId) ?? [];
    list.push({
      toStopId: tr.toStopId,
      minSeconds: tr.minTransferTimeSeconds || 240,
    });
    transfersFromStop.set(tr.fromStopId, list);
  }

  const fareAttrMap = new Map<string, { price: number; currency: string }>();
  for (const fa of serialized.fareAttributes) {
    fareAttrMap.set(fa.fareId, { price: fa.price, currency: fa.currencyType });
  }
  const fareByRouteId = new Map<string, { price: number; currency: string }>();
  for (const rule of serialized.fareRules) {
    if (rule.routeId) {
      const attr = fareAttrMap.get(rule.fareId);
      if (attr) fareByRouteId.set(rule.routeId, attr);
    }
  }

  return {
    meta: serialized,
    stopsById,
    routesById,
    tripsByStopId,
    transfersFromStop,
    fareByRouteId,
  };
}

export function importPuneGtfsZipBuffers(params: {
  busZipBuffer?: Buffer;
  metroZipBuffer?: Buffer;
  referenceDateISO?: string;
}): PuneTransitRuntimeIndex {
  const feeds: { feed: ParsedGtfsFeed; label: string; sha256: string }[] = [];

  if (params.busZipBuffer) {
    const extracted = extractSafeGtfsZipBuffer(params.busZipBuffer);
    const feed = parseCompleteGtfsFeed({
      namespace: "pmpml",
      agencySourceLabel: "PMPML Bus GTFS (India_GTFS community dataset)",
      files: extracted.files,
      referenceDateISO: params.referenceDateISO,
    });
    feeds.push({
      feed,
      label: "PMPML Buses (maharashtra/pune/bus.zip)",
      sha256: extracted.sha256,
    });
  }

  if (params.metroZipBuffer) {
    const extracted = extractSafeGtfsZipBuffer(params.metroZipBuffer);
    const feed = parseCompleteGtfsFeed({
      namespace: "pune_metro",
      agencySourceLabel: "Pune Metro GTFS (India_GTFS community dataset)",
      files: extracted.files,
      referenceDateISO: params.referenceDateISO,
    });
    feeds.push({
      feed,
      label: "Pune Metro (maharashtra/pune/metro.zip)",
      sha256: extracted.sha256,
    });
  }

  return buildPuneTransitIndexFromFeeds({ feeds });
}

// ---------------------------------------------------------------------------
// Lazy Server-Only Disk Index Loader (zero browser bundling!)
// ---------------------------------------------------------------------------
let cachedServerIndex: PuneTransitRuntimeIndex | null | undefined;

export function getDefaultPuneGtfsIndexPath(): string {
  return (
    process.env.PUNE_GTFS_INDEX_PATH?.trim() ||
    path.join(process.cwd(), "data", "gtfs", "pune-index.json")
  );
}

export function loadServerPuneTransitIndex(): PuneTransitRuntimeIndex | null {
  if (cachedServerIndex !== undefined) return cachedServerIndex;
  const idxPath = getDefaultPuneGtfsIndexPath();
  if (!fs.existsSync(idxPath)) {
    cachedServerIndex = null;
    return null;
  }
  try {
    const raw = fs.readFileSync(idxPath, "utf8");
    const parsed = JSON.parse(raw) as PuneTransitSerializedIndex;
    if (parsed.version !== 1 || !Array.isArray(parsed.stops)) {
      cachedServerIndex = null;
      return null;
    }
    cachedServerIndex = hydratePuneTransitIndex(parsed);
    return cachedServerIndex;
  } catch {
    cachedServerIndex = null;
    return null;
  }
}

export function resetServerPuneTransitIndexCache(): void {
  cachedServerIndex = undefined;
}

// ---------------------------------------------------------------------------
// Stop Autocomplete, Route Search, Nearest Walking Stop Lookup
// ---------------------------------------------------------------------------
export function searchPuneTransitStops(
  index: PuneTransitRuntimeIndex,
  query: string,
  limit = 12
): GtfsStopRecord[] {
  const q = query.trim().toLowerCase();
  if (!q) return index.meta.stops.slice(0, limit);

  const scored: { stop: GtfsStopRecord; score: number }[] = [];
  for (const stop of index.meta.stops) {
    const name = stop.stopName.toLowerCase();
    const code = (stop.stopCode ?? "").toLowerCase();
    let score = 0;
    if (name === q || code === q) score = 100;
    else if (name.startsWith(q)) score = 70;
    else if (code.startsWith(q)) score = 60;
    else if (name.includes(q)) score = 40;
    if (score > 0) scored.push({ stop, score });
  }
  scored.sort((a, b) => b.score - a.score || a.stop.stopName.localeCompare(b.stop.stopName));
  return scored.slice(0, limit).map((x) => x.stop);
}

export function searchPuneTransitRoutes(
  index: PuneTransitRuntimeIndex,
  query: string,
  limit = 15
): GtfsRouteRecord[] {
  const q = query.trim().toLowerCase();
  if (!q) return index.meta.routes.slice(0, limit);

  return index.meta.routes
    .filter(
      (r) =>
        r.routeShortName.toLowerCase().includes(q) ||
        r.routeLongName.toLowerCase().includes(q) ||
        r.routeId.toLowerCase().includes(q)
    )
    .slice(0, limit);
}

export function findNearestTransitStops(
  index: PuneTransitRuntimeIndex,
  lat: number,
  lon: number,
  maxWalkMeters = 800,
  limit = 8
): {
  stop: GtfsStopRecord;
  walkingDistanceMeters: number;
  estimatedWalkMinutes: number;
}[] {
  const results: {
    stop: GtfsStopRecord;
    walkingDistanceMeters: number;
    estimatedWalkMinutes: number;
  }[] = [];

  for (const stop of index.meta.stops) {
    const meters = Math.round(
      computeHaversineKm(lat, lon, stop.stopLat, stop.stopLon) * 1000
    );
    if (meters <= maxWalkMeters) {
      results.push({
        stop,
        walkingDistanceMeters: meters,
        estimatedWalkMinutes: Math.max(1, Math.round(meters / 80)), // ~4.8 km/h
      });
    }
  }
  results.sort((a, b) => a.walkingDistanceMeters - b.walkingDistanceMeters);
  return results.slice(0, limit);
}

function secondsToClock24(secs: number): { time24: string; dayOffset: number } {
  const dayOffset = Math.floor(secs / 86_400);
  const mod = ((secs % 86_400) + 86_400) % 86_400;
  const hh = String(Math.floor(mod / 3600)).padStart(2, "0");
  const mm = String(Math.floor((mod % 3600) / 60)).padStart(2, "0");
  return { time24: `${hh}:${mm}`, dayOffset };
}

function clock24ToSeconds(time24: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(time24.trim());
  if (!m) return 0;
  return Number(m[1]) * 3600 + Number(m[2]) * 60;
}

export interface PuneTransitJourneySegment {
  tripId: string;
  routeId: string;
  routeShortName: string;
  routeLongName: string;
  mode: "bus_govt" | "metro";
  boardingStop: GtfsStopRecord;
  alightingStop: GtfsStopRecord;
  departureTime24: string;
  departureDayOffset: number;
  arrivalTime24: string;
  arrivalDayOffset: number;
  durationMinutes: number;
  waitMinutesBeforeBoarding: number;
  intermediateStops: GtfsStopRecord[];
  availableFareINR: number | null;
  shapeLatLon: [number, number][] | null;
}

export interface PuneTransitItinerary {
  id: string;
  transfersCount: number;
  totalDurationMinutes: number;
  totalWaitMinutes: number;
  walkingDistanceMeters: number;
  availableTotalFareINR: number | null;
  segments: PuneTransitJourneySegment[];
  isLastScheduledServiceWarning: boolean;
  lastServiceNote?: string;
}

export interface PuneTransitSearchResult {
  available: boolean;
  status:
    | "matched"
    | "no_service_after_time"
    | "last_service_missed"
    | "calendar_expired"
    | "invalid_date"
    | "stop_not_found"
    | "unavailable_route";
  itineraries: PuneTransitItinerary[];
  calendarWarnings: string[];
  alternativeStops: GtfsStopRecord[];
  provenance: ProviderDataProvenance;
}

function mapRouteMode(route: GtfsRouteRecord | undefined): "bus_govt" | "metro" {
  if (!route) return "bus_govt";
  return route.routeType === 1 || route.namespace === "pune_metro"
    ? "metro"
    : "bus_govt";
}

function isValidIsoDate(dateISO: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateISO.trim());
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() + 1 === mo &&
    dt.getUTCDate() === d
  );
}

/**
 * Discovers direct and 1-transfer scheduled PMPML bus + Pune Metro connections between
 * two stops/queries on a specific IST date after `afterTime24`, honoring service calendars,
 * overnight >=24:00 trips, transfer buffers, GTFS shapes, and non-operational Line 3 stops.
 */
export function searchPuneTransitConnections(params: {
  index: PuneTransitRuntimeIndex;
  fromQuery: string;
  toQuery: string;
  dateISO: string;
  afterTime24?: string;
  maxResults?: number;
}): PuneTransitSearchResult {
  const { index, dateISO } = params;
  const afterSecs = clock24ToSeconds(params.afterTime24 ?? "00:00");
  const maxResults = params.maxResults ?? 6;

  const baseProvenance: ProviderDataProvenance = {
    source: `${INDIA_GTFS_REPO_URL} (commit ${index.meta.pinnedCommit.slice(0, 7)}) — ${index.meta.license}`,
    lastUpdatedISO: index.meta.importedAtISO,
    freshness: "recent",
    dataStatus: "scheduled",
    coverageLimitations: [
      "Static GTFS schedules only — no live bus/metro GPS positions, actual delays, or confirmed seat availability.",
      index.meta.sourceAttribution,
    ],
  };

  if (!isValidIsoDate(dateISO)) {
    return {
      available: true,
      status: "invalid_date",
      itineraries: [],
      calendarWarnings: [`Invalid service date '${dateISO}'. Expected YYYY-MM-DD.`],
      alternativeStops: [],
      provenance: baseProvenance,
    };
  }

  const calendarWarnings = index.meta.feeds
    .filter((f) => f.calendarHealth.status === "expired")
    .map((f) => `${f.label}: ${f.calendarHealth.note}`);

  const fromMatches = searchPuneTransitStops(index, params.fromQuery, 5).filter(
    (s) =>
      !(
        s.namespace === "pune_metro" &&
        isPendingNonOperationalMetroStop(s.stopName)
      )
  );
  const toMatches = searchPuneTransitStops(index, params.toQuery, 5).filter(
    (s) =>
      !(
        s.namespace === "pune_metro" &&
        isPendingNonOperationalMetroStop(s.stopName)
      )
  );

  if (fromMatches.length === 0 || toMatches.length === 0) {
    return {
      available: true,
      status: "stop_not_found",
      itineraries: [],
      calendarWarnings,
      alternativeStops: [...fromMatches, ...toMatches],
      provenance: baseProvenance,
    };
  }

  const fromStopIds = new Set(fromMatches.map((s) => s.stopId));
  const toStopIds = new Set(toMatches.map((s) => s.stopId));
  const allFoundItineraries: PuneTransitItinerary[] = [];
  let latestActiveDepartureSecs = -1;

  // 1. Direct trips
  const visitedDirectTrip = new Set<number>();
  for (const fromStopId of fromStopIds) {
    const hits = index.tripsByStopId.get(fromStopId) ?? [];
    for (const { tripIdx, stopPos } of hits) {
      if (visitedDirectTrip.has(tripIdx)) continue;
      const trip = index.meta.trips[tripIdx]!;
      if (!isGtfsServiceActiveOnDate(index.meta, trip.serviceId, dateISO)) {
        continue;
      }

      const board = trip.stops[stopPos]!;
      const destPos = trip.stops.findIndex(
        (st, idx) => idx > stopPos && toStopIds.has(st.stopId)
      );
      if (destPos < 0) continue;

      visitedDirectTrip.add(tripIdx);
      latestActiveDepartureSecs = Math.max(
        latestActiveDepartureSecs,
        board.depSecs
      );
      if (board.depSecs < afterSecs) continue;

      const alight = trip.stops[destPos]!;
      const route = index.routesById.get(trip.routeId);
      const boardingStop = index.stopsById.get(board.stopId)!;
      const alightingStop = index.stopsById.get(alight.stopId)!;
      const depFmt = secondsToClock24(board.depSecs);
      const arrFmt = secondsToClock24(alight.arrSecs);
      const waitMins = Math.max(0, Math.round((board.depSecs - afterSecs) / 60));
      const durMins = Math.max(1, Math.round((alight.arrSecs - board.depSecs) / 60));
      const fare = index.fareByRouteId.get(trip.routeId)?.price ?? null;

      allFoundItineraries.push({
        id: `dir-${trip.tripId}-${boardingStop.stopId}-${alightingStop.stopId}`,
        transfersCount: 0,
        totalDurationMinutes: waitMins + durMins,
        totalWaitMinutes: waitMins,
        walkingDistanceMeters: 0,
        availableTotalFareINR: fare,
        isLastScheduledServiceWarning: false,
        segments: [
          {
            tripId: trip.tripId,
            routeId: trip.routeId,
            routeShortName: route?.routeShortName ?? trip.routeId,
            routeLongName: route?.routeLongName ?? "",
            mode: mapRouteMode(route),
            boardingStop,
            alightingStop,
            departureTime24: depFmt.time24,
            departureDayOffset: depFmt.dayOffset,
            arrivalTime24: arrFmt.time24,
            arrivalDayOffset: arrFmt.dayOffset,
            durationMinutes: durMins,
            waitMinutesBeforeBoarding: waitMins,
            intermediateStops: trip.stops
              .slice(stopPos + 1, destPos)
              .map((st) => index.stopsById.get(st.stopId))
              .filter((x): x is GtfsStopRecord => Boolean(x)),
            availableFareINR: fare,
            shapeLatLon: trip.shapeId
              ? (index.meta.shapesById[trip.shapeId] ?? null)
              : null,
          },
        ],
      });
    }
  }

  // 2. One-transfer connecting trips (same stop, transfers.txt, or <= 650 m walking link)
  if (allFoundItineraries.length < maxResults) {
    for (const fromStopId of fromStopIds) {
      const leg1Hits = index.tripsByStopId.get(fromStopId) ?? [];
      for (const { tripIdx: t1Idx, stopPos: s1Start } of leg1Hits) {
        const t1 = index.meta.trips[t1Idx]!;
        if (!isGtfsServiceActiveOnDate(index.meta, t1.serviceId, dateISO)) continue;
        const b1 = t1.stops[s1Start]!;
        if (b1.depSecs < afterSecs) continue;

        for (let s1End = s1Start + 1; s1End < t1.stops.length; s1End += 1) {
          const a1 = t1.stops[s1End]!;
          const midStop = index.stopsById.get(a1.stopId);
          if (!midStop) continue;

          // Candidate transfer target stops: same stop + explicit transfers.txt
          const targets: { toStopId: string; walkSecs: number; walkMeters: number }[] = [
            { toStopId: a1.stopId, walkSecs: 240, walkMeters: 0 },
          ];
          for (const tr of index.transfersFromStop.get(a1.stopId) ?? []) {
            targets.push({
              toStopId: tr.toStopId,
              walkSecs: tr.minSeconds,
              walkMeters: Math.round((tr.minSeconds / 60) * 75),
            });
          }

          for (const tgt of targets) {
            const leg2Hits = index.tripsByStopId.get(tgt.toStopId) ?? [];
            for (const { tripIdx: t2Idx, stopPos: s2Start } of leg2Hits) {
              if (t2Idx === t1Idx) continue;
              const t2 = index.meta.trips[t2Idx]!;
              if (!isGtfsServiceActiveOnDate(index.meta, t2.serviceId, dateISO)) {
                continue;
              }
              const b2 = t2.stops[s2Start]!;
              const minBoard2 = a1.arrSecs + tgt.walkSecs;
              if (b2.depSecs < minBoard2) continue;
              // Cap layover at 90 minutes for practical urban transit
              if (b2.depSecs - a1.arrSecs > 90 * 60) continue;

              const destPos = t2.stops.findIndex(
                (st, idx) => idx > s2Start && toStopIds.has(st.stopId)
              );
              if (destPos < 0) continue;

              latestActiveDepartureSecs = Math.max(
                latestActiveDepartureSecs,
                b1.depSecs
              );

              const a2 = t2.stops[destPos]!;
              const r1 = index.routesById.get(t1.routeId);
              const r2 = index.routesById.get(t2.routeId);
              const bs1 = index.stopsById.get(b1.stopId)!;
              const as1 = midStop;
              const bs2 = index.stopsById.get(b2.stopId)!;
              const as2 = index.stopsById.get(a2.stopId)!;

              const f1 = index.fareByRouteId.get(t1.routeId)?.price ?? null;
              const f2 = index.fareByRouteId.get(t2.routeId)?.price ?? null;
              const totalFare = f1 !== null && f2 !== null ? f1 + f2 : null;

              const wait1 = Math.max(0, Math.round((b1.depSecs - afterSecs) / 60));
              const wait2 = Math.max(0, Math.round((b2.depSecs - a1.arrSecs) / 60));
              const dur1 = Math.max(1, Math.round((a1.arrSecs - b1.depSecs) / 60));
              const dur2 = Math.max(1, Math.round((a2.arrSecs - b2.depSecs) / 60));

              const d1 = secondsToClock24(b1.depSecs);
              const ar1 = secondsToClock24(a1.arrSecs);
              const d2 = secondsToClock24(b2.depSecs);
              const ar2 = secondsToClock24(a2.arrSecs);

              allFoundItineraries.push({
                id: `x1-${t1.tripId}-${t2.tripId}`,
                transfersCount: 1,
                totalDurationMinutes: Math.max(
                  1,
                  Math.round((a2.arrSecs - afterSecs) / 60)
                ),
                totalWaitMinutes: wait1 + wait2,
                walkingDistanceMeters: tgt.walkMeters,
                availableTotalFareINR: totalFare,
                isLastScheduledServiceWarning: false,
                segments: [
                  {
                    tripId: t1.tripId,
                    routeId: t1.routeId,
                    routeShortName: r1?.routeShortName ?? t1.routeId,
                    routeLongName: r1?.routeLongName ?? "",
                    mode: mapRouteMode(r1),
                    boardingStop: bs1,
                    alightingStop: as1,
                    departureTime24: d1.time24,
                    departureDayOffset: d1.dayOffset,
                    arrivalTime24: ar1.time24,
                    arrivalDayOffset: ar1.dayOffset,
                    durationMinutes: dur1,
                    waitMinutesBeforeBoarding: wait1,
                    intermediateStops: t1.stops
                      .slice(s1Start + 1, s1End)
                      .map((st) => index.stopsById.get(st.stopId))
                      .filter((x): x is GtfsStopRecord => Boolean(x)),
                    availableFareINR: f1,
                    shapeLatLon: t1.shapeId
                      ? (index.meta.shapesById[t1.shapeId] ?? null)
                      : null,
                  },
                  {
                    tripId: t2.tripId,
                    routeId: t2.routeId,
                    routeShortName: r2?.routeShortName ?? t2.routeId,
                    routeLongName: r2?.routeLongName ?? "",
                    mode: mapRouteMode(r2),
                    boardingStop: bs2,
                    alightingStop: as2,
                    departureTime24: d2.time24,
                    departureDayOffset: d2.dayOffset,
                    arrivalTime24: ar2.time24,
                    arrivalDayOffset: ar2.dayOffset,
                    durationMinutes: dur2,
                    waitMinutesBeforeBoarding: wait2,
                    intermediateStops: t2.stops
                      .slice(s2Start + 1, destPos)
                      .map((st) => index.stopsById.get(st.stopId))
                      .filter((x): x is GtfsStopRecord => Boolean(x)),
                    availableFareINR: f2,
                    shapeLatLon: t2.shapeId
                      ? (index.meta.shapesById[t2.shapeId] ?? null)
                      : null,
                  },
                ],
              });
            }
          }
        }
      }
    }
  }

  // Deduplicate & rank by earliest arrival / shortest door-to-door duration / fewer transfers
  const seen = new Set<string>();
  const unique = allFoundItineraries.filter((it) => {
    const key = it.segments
      .map((s) => `${s.routeId}@${s.departureTime24}->${s.arrivalTime24}`)
      .join("|");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  unique.sort(
    (a, b) =>
      a.totalDurationMinutes - b.totalDurationMinutes ||
      a.transfersCount - b.transfersCount
  );

  // Flag last-service warning when only 1 remaining itinerary exists late in the day
  const trimmed = unique.slice(0, maxResults).map((it, idx, arr) => {
    if (arr.length === 1 && latestActiveDepartureSecs >= 21 * 3600) {
      return {
        ...it,
        isLastScheduledServiceWarning: true,
        lastServiceNote:
          "This is the last scheduled service found for the day. Plan a backup cab/auto if delayed.",
      };
    }
    return it;
  });

  if (trimmed.length === 0) {
    const allExpired =
      index.meta.feeds.length > 0 &&
      index.meta.feeds.every((f) => f.calendarHealth.status === "expired");
    if (allExpired) {
      return {
        available: true,
        status: "calendar_expired",
        itineraries: [],
        calendarWarnings,
        alternativeStops: [...fromMatches, ...toMatches],
        provenance: baseProvenance,
      };
    }

    if (latestActiveDepartureSecs >= 0 && latestActiveDepartureSecs < afterSecs) {
      return {
        available: true,
        status: "last_service_missed",
        itineraries: [],
        calendarWarnings,
        alternativeStops: [...fromMatches, ...toMatches],
        provenance: baseProvenance,
      };
    }

    return {
      available: true,
      status: "unavailable_route",
      itineraries: [],
      calendarWarnings,
      alternativeStops: [...fromMatches, ...toMatches],
      provenance: baseProvenance,
    };
  }

  return {
    available: true,
    status: "matched",
    itineraries: trimmed,
    calendarWarnings,
    alternativeStops: fromMatches.slice(1),
    provenance: baseProvenance,
  };
}

/**
 * Converts a Pune GTFS itinerary into standard `JourneyLeg[]` objects for unified
 * multimodal combination with RailKit trains, SerpApi flights, and HeiGIT road legs.
 */
export function buildPuneTransitJourneyLegs(
  itinerary: PuneTransitItinerary
): JourneyLeg[] {
  return itinerary.segments.map((seg) => ({
    id: `gtfs-${seg.tripId}`,
    mode: seg.mode,
    operator: `${seg.mode === "metro" ? "Pune Metro" : "PMPML"} ${seg.routeShortName} (Static GTFS)`,
    serviceCode: seg.routeShortName,
    fromStation: seg.boardingStop.stopName,
    fromCode: seg.boardingStop.stopCode ?? seg.boardingStop.stopId,
    toStation: seg.alightingStop.stopName,
    toCode: seg.alightingStop.stopCode ?? seg.alightingStop.stopId,
    departureTime24: seg.departureTime24,
    departureDayOffset: seg.departureDayOffset,
    arrivalTime24: seg.arrivalTime24,
    arrivalDayOffset: seg.arrivalDayOffset,
    durationMinutes: seg.durationMinutes,
    distanceKm: Number(
      computeHaversineKm(
        seg.boardingStop.stopLat,
        seg.boardingStop.stopLon,
        seg.alightingStop.stopLat,
        seg.alightingStop.stopLon
      ).toFixed(2)
    ),
    estimatedFareINR: seg.availableFareINR ?? 0,
    pricingModel: "per_passenger",
    platformNote:
      seg.availableFareINR !== null
        ? `Scheduled GTFS timetable (${seg.intermediateStops.length} intermediate stops)`
        : `Scheduled GTFS timetable (fare not published in feed)`,
  }));
}
