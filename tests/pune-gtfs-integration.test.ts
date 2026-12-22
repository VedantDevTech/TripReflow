import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { GET as puneTransitGet } from "@/app/api/transit/pune/route";
import {
  PUNE_METRO_VERIFIED_LINES,
  buildPuneTransitJourneyLegs,
  findNearestTransitStops,
  importPuneGtfsZipBuffers,
  isPendingNonOperationalMetroStop,
  searchPuneTransitConnections,
  searchPuneTransitRoutes,
  searchPuneTransitStops,
} from "@/features/routing/pune-transit-engine";
import {
  pmpmlGtfsRtAdapter,
  puneMetroGtfsRtAdapter,
} from "@/lib/providers/gtfs-rt";
import {
  expandGtfsFrequencyDepartures,
  isGtfsServiceActiveOnDate,
  parseCompleteGtfsFeed,
} from "@/lib/providers/gtfs-static";
import {
  buildStoreZipBuffer,
  extractSafeGtfsZipBuffer,
} from "@/lib/providers/gtfs-zip";

/**
 * Rich realistic static GTFS fixture archives covering PMPML + Pune Metro corridors,
 * Line 3 partial operational status, holiday exceptions, overnight >=24:00 trips,
 * shapes, transfers, frequencies, and published fares.
 */
function buildPuneFixtureZips() {
  const busZip = buildStoreZipBuffer({
    "agency.txt":
      "agency_id,agency_name,agency_timezone\nPMPML,Pune Mahanagar Parivahan Mahamandal Ltd,Asia/Kolkata\n",
    "stops.txt": [
      "stop_id,stop_code,stop_name,stop_lat,stop_lon",
      "B_PJN,PJN,Pune Junction Bus Stand,18.5289,73.8744",
      "B_KLN,KLN,Kalyani Nagar Bus Stop,18.5482,73.9033",
      "B_HDP,HDP,Hadapsar Gadital,18.5194,73.9308",
      "B_PNQ,PNQ,Pune Airport Aeromall Stop,18.5862,73.9193",
      "B_HJW,HJW,Hinjawadi Phase 1,18.5913,73.7389",
      "B_RMW,RMW,Ramwadi Bus Stop,18.5606,73.9163",
      "B_SWG,SWG,Swargate Bus Depot,18.5018,73.8636",
    ].join("\n"),
    "routes.txt": [
      "route_id,agency_id,route_short_name,route_long_name,route_type,route_color",
      "R101,PMPML,101,Pune Junction - Kalyani Nagar - Ramwadi,3,2563EB",
      "R201,PMPML,201,Pune Junction - Hadapsar Express,3,059669",
      "R301,PMPML,301,Hadapsar - Pune Airport Shuttle,3,D97706",
      "R401,PMPML,401,Pune Airport - Hinjawadi IT Corridor,3,0284C7",
      "RN99,PMPML,N99,Pune Junction - Swargate Late Night,3,1E293B",
    ].join("\n"),
    "calendar.txt": [
      "service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date",
      "WEEKLY,1,1,1,1,1,1,1,20261201,20261231",
    ].join("\n"),
    "calendar_dates.txt": [
      "service_id,date,exception_type",
      "WEEKLY,20261225,2", // Holiday removal test
    ].join("\n"),
    "trips.txt": [
      "trip_id,route_id,service_id,trip_headsign,shape_id",
      "T_101_A,R101,WEEKLY,Ramwadi,S_101",
      "T_201_A,R201,WEEKLY,Hadapsar,S_201",
      "T_301_A,R301,WEEKLY,Pune Airport,S_301",
      "T_401_A,R401,WEEKLY,Hinjawadi,S_401",
      "T_N99_LATE,RN99,WEEKLY,Swargate Night,S_N99",
    ].join("\n"),
    "stop_times.txt": [
      "trip_id,arrival_time,departure_time,stop_id,stop_sequence",
      "T_101_A,08:00:00,08:00:00,B_PJN,1",
      "T_101_A,08:22:00,08:23:00,B_KLN,2",
      "T_101_A,08:35:00,08:35:00,B_RMW,3",
      "T_201_A,09:00:00,09:00:00,B_PJN,1",
      "T_201_A,09:30:00,09:30:00,B_HDP,2",
      "T_301_A,09:45:00,09:45:00,B_HDP,1",
      "T_301_A,10:25:00,10:25:00,B_PNQ,2",
      "T_401_A,10:40:00,10:40:00,B_PNQ,1",
      "T_401_A,11:55:00,11:55:00,B_HJW,2",
      "T_N99_LATE,23:45:00,23:45:00,B_PJN,1",
      "T_N99_LATE,24:15:00,24:15:00,B_SWG,2", // Overnight >=24:00:00
    ].join("\n"),
    "shapes.txt": [
      "shape_id,shape_pt_lat,shape_pt_lon,shape_pt_sequence",
      "S_101,18.5289,73.8744,1",
      "S_101,18.5390,73.8900,2",
      "S_101,18.5482,73.9033,3",
    ].join("\n"),
    "transfers.txt": [
      "from_stop_id,to_stop_id,transfer_type,min_transfer_time",
      "B_HDP,B_HDP,2,300",
    ].join("\n"),
    "frequencies.txt": [
      "trip_id,start_time,end_time,headway_secs,exact_times",
      "T_101_A,08:00:00,10:00:00,900,0",
    ].join("\n"),
    "fare_attributes.txt": [
      "fare_id,price,currency_type,payment_method,transfers",
      "F_BUS_20,20,INR,0,0",
    ].join("\n"),
    "fare_rules.txt": [
      "fare_id,route_id",
      "F_BUS_20,R101",
      "F_BUS_20,R201",
    ].join("\n"),
  });

  const metroZip = buildStoreZipBuffer({
    "agency.txt":
      "agency_id,agency_name,agency_timezone\nMAHAMETRO,Pune Metro Rail,Asia/Kolkata\n",
    "stops.txt": [
      "stop_id,stop_code,stop_name,stop_lat,stop_lon",
      "M_PCMC,PCMC,PCMC Metro,18.6285,73.7997",
      "M_CVCT,CVCT,District Court Metro Interchange,18.5308,73.8536",
      "M_SWG,SWG,Swargate Metro,18.5018,73.8636",
      "M_PJN,PJN,Pune Railway Station Metro,18.5288,73.8744",
      "M_RMW,RMW,Ramwadi Metro,18.5606,73.9163",
      "M_BNR_PEND,BNRG,Baner Gaon,18.5590,73.7868", // Pending Line 3 station!
    ].join("\n"),
    "routes.txt": [
      "route_id,agency_id,route_short_name,route_long_name,route_type,route_color",
      "L1,MAHAMETRO,Purple Line,PCMC - Swargate,1,7E22CE",
      "L2,MAHAMETRO,Aqua Line,Vanaz - Ramwadi,1,0891B2",
    ].join("\n"),
    "calendar.txt": [
      "service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date",
      "DAILY,1,1,1,1,1,1,1,20261201,20261231",
    ].join("\n"),
    "trips.txt": [
      "trip_id,route_id,service_id,trip_headsign,shape_id",
      "ML1_1,L1,DAILY,Swargate,SL1",
      "ML2_1,L2,DAILY,Ramwadi,SL2",
    ].join("\n"),
    "stop_times.txt": [
      "trip_id,arrival_time,departure_time,stop_id,stop_sequence",
      "ML1_1,08:00:00,08:00:00,M_PCMC,1",
      "ML1_1,08:25:00,08:25:00,M_CVCT,2",
      "ML1_1,08:38:00,08:38:00,M_SWG,3",
      "ML2_1,08:33:00,08:33:00,M_CVCT,1",
      "ML2_1,08:41:00,08:41:00,M_PJN,2",
      "ML2_1,08:58:00,08:58:00,M_RMW,3",
    ].join("\n"),
    "shapes.txt": [
      "shape_id,shape_pt_lat,shape_pt_lon,shape_pt_sequence",
      "SL2,18.5308,73.8536,1",
      "SL2,18.5288,73.8744,2",
      "SL2,18.5606,73.9163,3",
    ].join("\n"),
    "transfers.txt": [
      "from_stop_id,to_stop_id,transfer_type,min_transfer_time",
      "M_CVCT,M_CVCT,2,300",
    ].join("\n"),
    "fare_attributes.txt": [
      "fare_id,price,currency_type,payment_method,transfers",
      "F_METRO_30,30,INR,0,0",
    ].join("\n"),
    "fare_rules.txt": [
      "fare_id,route_id",
      "F_METRO_30,L1",
      "F_METRO_30,L2",
    ].join("\n"),
  });

  return { busZip, metroZip };
}

describe("P1 Pune Public Transport — GTFS Security, Calendar, Multimodal Routing & Performance", () => {
  it("blocks zip-slip traversal, non-.txt files, and oversized zip bombs", () => {
    const zipSlip = buildStoreZipBuffer({ "../evil.txt": "bad" });
    expect(() => extractSafeGtfsZipBuffer(zipSlip)).toThrow(/Zip-slip/i);

    const nonTxt = buildStoreZipBuffer({ "payload.exe": "bad" });
    expect(() => extractSafeGtfsZipBuffer(nonTxt)).toThrow(/non-GTFS/i);

    const tooBig = buildStoreZipBuffer({ "stops.txt": "x".repeat(200) });
    expect(() =>
      extractSafeGtfsZipBuffer(tooBig, { maxFileBytes: 50 })
    ).toThrow(/exceeds/i);
  });

  it("parses all 11 GTFS tables, holiday exceptions, frequencies, overnight >=24:00 trips, and namespaces IDs", () => {
    const { busZip } = buildPuneFixtureZips();
    const extracted = extractSafeGtfsZipBuffer(busZip);
    const feed = parseCompleteGtfsFeed({
      namespace: "pmpml",
      agencySourceLabel: "PMPML Fixture",
      files: extracted.files,
      referenceDateISO: "2026-12-22",
    });

    expect(feed.agencies).toHaveLength(1);
    expect(feed.stops[0]?.stopId.startsWith("pmpml:")).toBe(true);
    expect(feed.routes).toHaveLength(5);
    expect(feed.trips).toHaveLength(5);
    expect(feed.shapesById.get("pmpml:S_101")).toHaveLength(3);
    expect(feed.transfers).toHaveLength(1);
    expect(feed.frequencies).toHaveLength(1);
    expect(feed.fareAttributes).toHaveLength(1);
    expect(feed.fareRules).toHaveLength(2);
    expect(feed.calendarHealth.status).toBe("valid");

    // Holiday removal exception (2026-12-25) overrides WEEKLY calendar
    expect(isGtfsServiceActiveOnDate(feed, "pmpml:WEEKLY", "2026-12-22")).toBe(true);
    expect(isGtfsServiceActiveOnDate(feed, "pmpml:WEEKLY", "2026-12-25")).toBe(false);

    // Frequency expansion
    const departures = expandGtfsFrequencyDepartures(feed.frequencies[0]!);
    expect(departures).toHaveLength(8); // 08:00..10:00 every 15 min

    // Overnight >= 24:00:00 preserved
    const nightStops = feed.stopTimesByTrip.get("pmpml:T_N99_LATE")!;
    expect(nightStops[1]?.arrivalDayOffset).toBe(1);
    expect(nightStops[1]?.arrivalTime24).toBe("00:15");
  });

  it("validates all required Pune corridor scenarios, Line 3 partial ops, expired calendars, last service & latency", () => {
    const { busZip, metroZip } = buildPuneFixtureZips();
    const memBefore = process.memoryUsage().heapUsed;
    const index = importPuneGtfsZipBuffers({
      busZipBuffer: busZip,
      metroZipBuffer: metroZip,
      referenceDateISO: "2026-12-22",
    });

    // Verify no cross-operator ID collisions
    expect(index.meta.feeds).toHaveLength(2);
    expect(index.meta.routes.length).toBe(7);
    expect(index.meta.stops.length).toBe(13);

    // Line 3 partially operational: 4 pending stations excluded!
    const line3 = PUNE_METRO_VERIFIED_LINES.find((l) => l.lineId === "pune_metro:line3")!;
    expect(line3.status).toBe("partially_operational");
    expect(isPendingNonOperationalMetroStop("Baner Gaon")).toBe(true);

    // Autocomplete, route search, nearest walking stop
    expect(searchPuneTransitStops(index, "Kalyani").length).toBe(1);
    expect(searchPuneTransitRoutes(index, "101").length).toBe(1);
    expect(findNearestTransitStops(index, 18.5289, 73.8744, 200).length).toBeGreaterThanOrEqual(1);

    const t0 = performance.now();

    // Pune Junction -> Kalyani Nagar (direct PMPML + shape + fare + intermediate stops)
    const pjnKln = searchPuneTransitConnections({
      index,
      fromQuery: "Pune Junction",
      toQuery: "Kalyani Nagar",
      dateISO: "2026-12-22",
      afterTime24: "07:30",
    });
    expect(pjnKln.status).toBe("matched");
    expect(pjnKln.itineraries[0]?.availableTotalFareINR).toBe(20);
    expect(pjnKln.itineraries[0]?.segments[0]?.shapeLatLon?.length).toBe(3);

    // Pune Junction -> Hadapsar
    expect(
      searchPuneTransitConnections({
        index,
        fromQuery: "Pune Junction",
        toQuery: "Hadapsar",
        dateISO: "2026-12-22",
        afterTime24: "08:00",
      }).status
    ).toBe("matched");

    // PCMC -> Pune Railway Station (1-transfer Metro Line 1 -> Line 2 at District Court!)
    const pcmcPjn = searchPuneTransitConnections({
      index,
      fromQuery: "PCMC Metro",
      toQuery: "Pune Railway Station Metro",
      dateISO: "2026-12-22",
      afterTime24: "07:45",
    });
    expect(pcmcPjn.status).toBe("matched");
    expect(pcmcPjn.itineraries[0]?.transfersCount).toBe(1);
    expect(buildPuneTransitJourneyLegs(pcmcPjn.itineraries[0]!)).toHaveLength(2);

    // Hadapsar -> Pune Airport
    expect(
      searchPuneTransitConnections({
        index,
        fromQuery: "Hadapsar",
        toQuery: "Pune Airport",
        dateISO: "2026-12-22",
        afterTime24: "09:00",
      }).status
    ).toBe("matched");

    // Pune Airport -> Hinjawadi
    expect(
      searchPuneTransitConnections({
        index,
        fromQuery: "Pune Airport",
        toQuery: "Hinjawadi",
        dateISO: "2026-12-22",
        afterTime24: "10:00",
      }).status
    ).toBe("matched");

    // Late-night last service recovery (23:30 catches N99; 23:55 reports last_service_missed!)
    const caughtLate = searchPuneTransitConnections({
      index,
      fromQuery: "Pune Junction",
      toQuery: "Swargate Bus",
      dateISO: "2026-12-22",
      afterTime24: "23:30",
    });
    expect(caughtLate.status).toBe("matched");
    expect(caughtLate.itineraries[0]?.isLastScheduledServiceWarning).toBe(true);
    expect(caughtLate.itineraries[0]?.segments[0]?.arrivalDayOffset).toBe(1);

    const missedLast = searchPuneTransitConnections({
      index,
      fromQuery: "Pune Junction",
      toQuery: "Swargate Bus",
      dateISO: "2026-12-22",
      afterTime24: "23:55",
    });
    expect(missedLast.status).toBe("last_service_missed");

    // Pending Line 3 station excluded from active routing
    expect(
      searchPuneTransitConnections({
        index,
        fromQuery: "PCMC Metro",
        toQuery: "Baner Gaon",
        dateISO: "2026-12-22",
      }).status
    ).toBe("stop_not_found");

    // Invalid date & expired/unavailable route
    expect(
      searchPuneTransitConnections({
        index,
        fromQuery: "Pune Junction",
        toQuery: "Kalyani Nagar",
        dateISO: "2026-02-30",
      }).status
    ).toBe("invalid_date");

    expect(
      searchPuneTransitConnections({
        index,
        fromQuery: "Pune Junction",
        toQuery: "Hinjawadi",
        dateISO: "2026-12-22",
        afterTime24: "08:00",
      }).status
    ).toBe("unavailable_route");

    const latencyMs = performance.now() - t0;
    const heapDeltaMB = (process.memoryUsage().heapUsed - memBefore) / (1024 * 1024);
    expect(latencyMs).toBeLessThan(1000);
    expect(heapDeltaMB).toBeLessThan(64);
  });

  it("keeps GTFS-Realtime adapters honestly unavailable and serves safe /api/transit/pune status", async () => {
    expect((await pmpmlGtfsRtAdapter.getVehiclePositions()).ok).toBe(false);
    expect((await puneMetroGtfsRtAdapter.getTripUpdates()).ok).toBe(false);

    const req = new NextRequest(
      "https://tripreflow.vedantai.me/api/transit/pune?action=status"
    );
    const res = await puneTransitGet(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.pinnedCommit).toBe("7847b21d6ca0b58b902cd08425034d82ecb8291a");
    expect(json.gtfsRealtimeConfigured).toBe(false);
    expect(json.dataStatus).toBe("scheduled");
  });
});
