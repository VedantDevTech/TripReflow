import { describe, expect, it } from "vitest";
import {
  ALL_DOMAIN_PROVIDERS,
  cabsAndAutosProvider,
  indianRailwaysProvider,
  listProviderDescriptors,
  openMeteoGeocodingProvider,
  openMeteoWeatherProvider,
  suburbanTrainsProvider,
  walkingAndRoadRoutingProvider,
} from "@/lib/providers/registry";

describe("Phase 3A — 10-Domain Transportation & Geospatial Provider Architecture", () => {
  it("registers all 10 required domain providers with explicit capability & authorization metadata", () => {
    const descriptors = listProviderDescriptors();
    expect(descriptors).toHaveLength(10);

    const domains = descriptors.map((d) => d.domain);
    expect(domains).toEqual([
      "indian_railways",
      "suburban_trains",
      "metro",
      "state_buses",
      "private_buses",
      "flights",
      "cabs_and_autos",
      "walking_and_road_routing",
      "weather",
      "geocoding",
    ]);

    expect(openMeteoWeatherProvider.descriptor.isLiveConfigured).toBe(true);
    expect(openMeteoGeocodingProvider.descriptor.isLiveConfigured).toBe(true);
  });

  it("returns explicit unsupported vs unavailable results without inventing endpoints", async () => {
    // On-demand cabs do not follow fixed departure timetables -> unsupported
    const cabSchedules = await cabsAndAutosProvider.getSchedules(
      "CAB-1",
      "2026-12-21"
    );
    expect(cabSchedules.status).toBe("unsupported");

    // Unreserved suburban trains do not expose seat reservation inventory -> unsupported
    const suburbanSeats = await suburbanTrainsProvider.getAvailability(
      "LOCAL-901",
      "2026-12-21"
    );
    expect(suburbanSeats.status).toBe("unsupported");

    // Indian Railways running status requires authorized partner credentials -> unavailable
    const railStatus = await indianRailwaysProvider.getRunningStatus(
      "12124",
      "2026-12-21"
    );
    expect(railStatus.status).toBe("unavailable");
    if (railStatus.status === "unavailable") {
      expect(railStatus.requiredEnvVars).toContain("RAIL_PROVIDER_API_KEY");
    }

    // Walking/road provider returns honest schematic geodesic fallback when road API key is absent
    const geom = await walkingAndRoadRoutingProvider.getRouteGeometry(
      19.1334,
      72.9133,
      19.1285,
      72.9281
    );
    expect(geom.status).toBe("ok");
    if (geom.status === "ok") {
      expect(geom.data.geometryType).toBe("schematic_station_arc");
      expect(geom.isLive).toBe(false);
    }

    // Local verified station index search works across rail provider without external keys
    const railStations = await indianRailwaysProvider.searchLocations("Pune");
    expect(railStations.status).toBe("ok");
    if (railStations.status === "ok") {
      expect(railStations.data.length).toBeGreaterThan(0);
    }

    expect(ALL_DOMAIN_PROVIDERS).toHaveLength(10);
  });
});
