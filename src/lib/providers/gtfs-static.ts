import type {
  ProviderDataProvenance,
  StandardizedScheduleStop,
} from "@/lib/providers/types";

export interface GtfsStopRecord {
  stopId: string;
  stopCode?: string;
  stopName: string;
  stopLat: number;
  stopLon: number;
}

export interface GtfsStopTimeRecord {
  tripId: string;
  arrivalTime24: string;
  departureTime24: string;
  stopId: string;
  stopSequence: number;
}

export interface ParsedGtfsStaticBundle {
  stops: GtfsStopRecord[];
  stopTimesByTrip: Map<string, StandardizedScheduleStop[]>;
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

function parseGtfsCsv(csvText: string): Record<string, string>[] {
  const lines = csvText
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) return [];
  const headers = splitCsvLine(lines[0]!);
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

function normalizeGtfsClock24(raw: string): string {
  const parts = raw.trim().split(":");
  if (parts.length < 2) return "00:00";
  const hh = Number(parts[0]) % 24;
  const mm = Number(parts[1]) % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

/**
 * Parses official agency open-data GTFS static tables (`stops.txt` + `stop_times.txt`)
 * such as Delhi Open Transit Data (`otd.delhi.gov.in`) or MahaMetro Pune GTFS feeds.
 * Explicitly classifies static GTFS data as `dataStatus: "scheduled"` (never live GPS).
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
    const list = groupedRaw.get(tripId) ?? [];
    list.push({
      tripId,
      stopId,
      stopSequence: seq,
      arrivalTime24: normalizeGtfsClock24(row.arrival_time ?? "00:00"),
      departureTime24: normalizeGtfsClock24(row.departure_time ?? "00:00"),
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
