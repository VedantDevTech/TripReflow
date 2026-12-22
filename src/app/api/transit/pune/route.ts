import { NextResponse, type NextRequest } from "next/server";
import {
  INDIA_GTFS_PINNED_COMMIT,
  INDIA_GTFS_REPO_URL,
  PUNE_METRO_VERIFIED_LINES,
  findNearestTransitStops,
  loadServerPuneTransitIndex,
  searchPuneTransitConnections,
  searchPuneTransitRoutes,
  searchPuneTransitStops,
} from "@/features/routing/pune-transit-engine";

/**
 * GET /api/transit/pune?action=status|stops|routes|nearest|search|recover
 * Serves compact server-side indexed PMPML Bus + Pune Metro static GTFS data.
 * Never bundles 7,011 stops into browser JavaScript and never downloads zips per request.
 */
export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const action = sp.get("action") ?? "status";
  const index = loadServerPuneTransitIndex();

  if (action === "status") {
    return NextResponse.json(
      {
        ok: true,
        available: index !== null,
        pinnedCommit: INDIA_GTFS_PINNED_COMMIT,
        repositoryUrl: INDIA_GTFS_REPO_URL,
        verifiedMetroLines: PUNE_METRO_VERIFIED_LINES,
        dataStatus: "scheduled",
        gtfsRealtimeConfigured: false,
        dataset: index
          ? {
              importedAtISO: index.meta.importedAtISO,
              sourceAttribution: index.meta.sourceAttribution,
              license: index.meta.license,
              feeds: index.meta.feeds,
              totals: {
                stops: index.meta.stops.length,
                routes: index.meta.routes.length,
                trips: index.meta.trips.length,
              },
            }
          : null,
        setupHint: index
          ? undefined
          : "Run `npm run gtfs:import:pune` manually on the server to fetch and index the pinned India_GTFS dataset into data/gtfs/pune-index.json.",
      },
      { headers: { "Cache-Control": "public, max-age=300" } }
    );
  }

  if (!index) {
    return NextResponse.json(
      {
        ok: false,
        available: false,
        errorCode: "dataset_not_imported",
        errorMessage:
          "Pune GTFS dataset is not imported on this server yet. Run `npm run gtfs:import:pune` to build the local index.",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (action === "stops") {
    const q = sp.get("q") ?? "";
    const limit = Math.max(1, Math.min(25, Number(sp.get("limit") ?? 12)));
    return NextResponse.json({
      ok: true,
      available: true,
      dataStatus: "scheduled",
      stops: searchPuneTransitStops(index, q, limit),
    });
  }

  if (action === "routes") {
    const q = sp.get("q") ?? "";
    const limit = Math.max(1, Math.min(30, Number(sp.get("limit") ?? 15)));
    return NextResponse.json({
      ok: true,
      available: true,
      dataStatus: "scheduled",
      routes: searchPuneTransitRoutes(index, q, limit),
    });
  }

  if (action === "nearest") {
    const lat = Number(sp.get("lat"));
    const lon = Number(sp.get("lon"));
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      return NextResponse.json(
        { ok: false, errorCode: "invalid_coordinates" },
        { status: 400 }
      );
    }
    const maxMeters = Math.max(100, Math.min(3000, Number(sp.get("maxMeters") ?? 800)));
    return NextResponse.json({
      ok: true,
      available: true,
      dataStatus: "scheduled",
      nearestStops: findNearestTransitStops(index, lat, lon, maxMeters),
    });
  }

  if (action === "search" || action === "recover") {
    const from = sp.get("from") ?? "";
    const to = sp.get("to") ?? "";
    const date = sp.get("date") ?? new Date().toISOString().slice(0, 10);
    const after =
      sp.get("readyAt") ?? sp.get("after") ?? "00:00";

    const result = searchPuneTransitConnections({
      index,
      fromQuery: from,
      toQuery: to,
      dateISO: date,
      afterTime24: after,
    });
    return NextResponse.json({
      ok: result.status === "matched",
      ...result,
    });
  }

  return NextResponse.json(
    { ok: false, errorCode: "unknown_action" },
    { status: 400 }
  );
}
