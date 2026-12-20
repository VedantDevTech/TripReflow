import { describe, expect, it, vi } from "vitest";
import {
  DEMO_STATIONS,
  findStationWithCoordinates,
} from "@/data/demo/stations";
import {
  createCustomPinLocation,
  searchLocationsWithOpenMeteoGeocoding,
} from "@/lib/providers/geocoding";

describe("Phase 3A — Verified Geographical Coordinates & Geocoding System", () => {
  it("includes verified finite coordinates for all required Mumbai, Pune, Delhi, Gujarat, Nashik, Bengaluru, and Goa locations", () => {
    const requiredLookups = [
      // Mumbai
      "IIT Bombay",
      "Kanjurmarg",
      "Thane",
      "Kalyan Junction",
      "Vasai Road",
      "Mumbai Central",
      "CSMT",
      "Mumbai Airport",
      // Pune
      "Pune Junction",
      "Hadapsar",
      "Shivajinagar",
      "Swargate",
      "Kalyani Nagar",
      "Pune Airport",
      "Civil Court Metro",
      "Coditas",
      // Other required hubs
      "New Delhi Railway Station",
      "Delhi Airport",
      "Ahmedabad Junction",
      "Vadodara Junction",
      "Surat",
      "Nashik",
      "Bengaluru",
      "Goa",
    ];

    for (const label of requiredLookups) {
      const hub = findStationWithCoordinates(label);
      expect(hub, `Expected station record for ${label}`).not.toBeNull();
      expect(typeof hub?.latitude).toBe("number");
      expect(typeof hub?.longitude).toBe("number");
      expect(hub!.latitude!).toBeGreaterThan(8);
      expect(hub!.latitude!).toBeLessThan(36);
      expect(hub!.longitude!).toBeGreaterThan(68);
      expect(hub!.longitude!).toBeLessThan(98);
    }

    // Every station in DEMO_STATIONS must carry finite coordinates
    for (const s of DEMO_STATIONS) {
      expect(Number.isFinite(s.latitude)).toBe(true);
      expect(Number.isFinite(s.longitude)).toBe(true);
    }
  });

  it("explicitly labels the Pune home stop as an approximate non-residential demo centroid", () => {
    const demoHome = findStationWithCoordinates("pune-home-approx");
    expect(demoHome).not.toBeNull();
    expect(demoHome?.isApproximateDemoLocation).toBe(true);
    expect(demoHome?.dataSource).toBe("approximate_demo_home");
    expect(demoHome?.name).toContain("Approximate Demo Home");
  });

  it("supports custom map pin creation and Open-Meteo city geocoding without calling Nominatim", async () => {
    const custom = createCustomPinLocation({
      latitude: 18.54512,
      longitude: 73.90123,
      label: "Custom Hackathon Pickup",
    });
    expect(custom?.category).toBe("custom_pin");
    expect(custom?.dataSource).toBe("user_custom_pin");
    expect(
      createCustomPinLocation({ latitude: 999, longitude: 73 })
    ).toBeNull();

    let requestedUrl = "";
    const mockFetch = vi.fn().mockImplementation(async (url: string) => {
      requestedUrl = String(url);
      return new Response(
        JSON.stringify({
          results: [
            {
              id: 1255364,
              name: "Solapur",
              latitude: 17.6599,
              longitude: 75.9064,
              admin1: "Maharashtra",
              country: "India",
              feature_code: "PPL",
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });

    const res = await searchLocationsWithOpenMeteoGeocoding({
      query: "Solapur",
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(requestedUrl).toContain("geocoding-api.open-meteo.com/v1/search");
    expect(requestedUrl).not.toContain("nominatim");
    expect(res.geocodedCities[0]?.city).toBe("Solapur");
    expect(res.geocodedCities[0]?.dataSource).toBe("open_meteo_geocoding");
  });
});
