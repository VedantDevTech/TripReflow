import { describe, expect, it } from "vitest";
import { DEMO_STATIONS } from "@/data/demo/stations";
import { DEMO_SEARCH_ROUTES } from "@/data/demo/search-routes";
import {
  resolveStationHub,
  searchAndRankDemoRoutes,
  suggestLocations,
} from "@/features/routing/route-engine";

describe("Structured Location & Station Matching (Nexa Phase 2B Audit)", () => {
  it("distinguishes all 7 required location categories with unique IDs and codes", () => {
    const categories = new Set(DEMO_STATIONS.map((s) => s.category));
    expect(categories.has("city")).toBe(true);
    expect(categories.has("railway_station")).toBe(true);
    expect(categories.has("bus_terminal")).toBe(true);
    expect(categories.has("airport")).toBe(true);
    expect(categories.has("metro_station")).toBe(true);
    expect(categories.has("locality")).toBe(true);
    expect(categories.has("interchange")).toBe(true);

    const ids = DEMO_STATIONS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("rejects unknown locations like 'Puneville' without silently converting them to 'Pune'", () => {
    expect(resolveStationHub(DEMO_STATIONS, "Puneville")).toBeNull();
    expect(resolveStationHub(DEMO_STATIONS, "Mumbaiville")).toBeNull();
    expect(resolveStationHub(DEMO_STATIONS, "New Delhixyz")).toBeNull();

    const search = searchAndRankDemoRoutes({
      stations: DEMO_STATIONS,
      catalog: DEMO_SEARCH_ROUTES,
      fromInput: "Puneville",
      toInput: "Delhi",
      modeFilter: "all",
      preference: "best_overall",
    });

    expect(search.status).toBe("unknown_location");
    expect(search.originHub).toBeNull();
    expect(search.routes).toHaveLength(0);
    expect(search.nearbyAlternatives).toHaveLength(0);
    expect(search.unrecognizedInputs).toEqual(["Puneville"]);
  });

  it("ensures 'Pune Airport' does NOT return 'Pune Junction' departures as direct matches, separating them as nearby alternatives with connecting time & cost", () => {
    const hub = resolveStationHub(DEMO_STATIONS, "Pune Airport");
    expect(hub?.id).toBe("air-pune-pnq");
    expect(hub?.category).toBe("airport");

    const search = searchAndRankDemoRoutes({
      stations: DEMO_STATIONS,
      catalog: DEMO_SEARCH_ROUTES,
      fromInput: "Pune Airport",
      toInput: "Delhi",
      modeFilter: "all",
      preference: "best_overall",
      passengers: 2,
    });

    // Zero direct departures from Pune Airport in demo catalog -> never returned in `routes`
    expect(search.status).toBe("nearby_alternatives_only");
    expect(search.routes).toHaveLength(0);
    expect(search.nearbyAlternatives.length).toBeGreaterThan(0);

    // Every nearby alternative includes explicit originConnector from PNQ with non-zero time and INR cost
    for (const alt of search.nearbyAlternatives) {
      expect(alt.originConnector?.fromCode).toBe("PNQ");
      expect(alt.connectingDurationMinutes).toBeGreaterThan(0);
      expect(alt.connectingGroupCostINR).toBeGreaterThan(0);
      expect(alt.adjustedTotalDurationMinutes).toBe(
        alt.route.totalDurationMinutes + alt.connectingDurationMinutes
      );
      expect(alt.adjustedTotalGroupCostINR).toBe(
        alt.route.totalGroupCostINR + alt.connectingGroupCostINR
      );
    }
  });

  it("ensures station-specific 'Pune Junction' excludes unrelated 'Swargate' bus departures from direct matches", () => {
    const jnHub = resolveStationHub(DEMO_STATIONS, "Pune Junction");
    expect(jnHub?.id).toBe("rail-pune-jn");
    expect(jnHub?.category).toBe("railway_station");

    const stationSearch = searchAndRankDemoRoutes({
      stations: DEMO_STATIONS,
      catalog: DEMO_SEARCH_ROUTES,
      fromInput: "Pune Junction",
      toInput: "Delhi",
      modeFilter: "all",
      preference: "best_overall",
    });

    expect(stationSearch.status).toBe("matched");
    // Only the 2 routes departing from Pune Junction (`rail-pune-jn`), NOT Swargate (`pune-delhi-bus-train`)!
    const directIds = stationSearch.routes.map((r) => r.id);
    expect(directIds).toContain("pune-delhi-rail-rail");
    expect(directIds).toContain("pune-delhi-rail-air");
    expect(directIds).not.toContain("pune-delhi-bus-train");

    // Swargate bus departure is separated into `nearbyAlternatives` with 22m / ₹120 auto connector
    const swargateNearby = stationSearch.nearbyAlternatives.find(
      (n) => n.route.id === "pune-delhi-bus-train"
    );
    expect(swargateNearby).toBeDefined();
    expect(swargateNearby?.originConnector?.toCode).toBe("SWGT");
    expect(swargateNearby?.connectingDurationMinutes).toBe(22);
    expect(swargateNearby?.connectingGroupCostINR).toBe(120);
  });

  it("allows city-level 'Pune' -> 'Delhi' search to include multiple terminals across the city", () => {
    const citySearch = searchAndRankDemoRoutes({
      stations: DEMO_STATIONS,
      catalog: DEMO_SEARCH_ROUTES,
      fromInput: "Pune",
      toInput: "Delhi",
      modeFilter: "all",
      preference: "cheapest",
    });

    expect(citySearch.originHub?.category).toBe("city");
    expect(citySearch.status).toBe("matched");
    expect(citySearch.routes).toHaveLength(3);
    expect(citySearch.nearbyAlternatives).toHaveLength(0);
  });

  it("uses partial matching strictly for autocomplete suggestions", () => {
    const suggestions = suggestLocations(DEMO_STATIONS, "Pune", 10);
    const suggestedIds = suggestions.map((s) => s.id);
    expect(suggestedIds).toContain("city-pune");
    expect(suggestedIds).toContain("rail-pune-jn");
    expect(suggestedIds).toContain("air-pune-pnq");
    expect(suggestedIds).toContain("bus-pune-swargate");

    // Partial prefix "Loheg" suggests Pune Airport for autocomplete, but resolveStationHub("Loheg") is null
    const partialAuto = suggestLocations(DEMO_STATIONS, "Loheg", 5);
    expect(partialAuto[0]?.id).toBe("air-pune-pnq");
    expect(resolveStationHub(DEMO_STATIONS, "Loheg")).toBeNull();
  });
});
