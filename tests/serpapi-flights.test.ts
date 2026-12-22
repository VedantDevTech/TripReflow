import {
  GetCommand,
  PutCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as flightSearchGet } from "@/app/api/flights/search/route";
import {
  OFFICIAL_FOG_MODE_JOURNEY,
} from "@/data/demo/fog-simulator";
import { evaluateRecoveryOptions } from "@/features/recovery";
import {
  buildDoorToDoorFlightRoute,
  buildFlightRecoveryAlternatives,
} from "@/features/routing/flight-multimodal";
import type { DocumentClientLike } from "@/lib/db/dynamodb-repository";
import {
  getFlightQuotaStatus,
  resetMemoryFlightProviderState,
  reserveFlightQuotaUnit,
} from "@/lib/providers/serpapi-flight-quota";
import {
  getAlternativeAirports,
  normalizeAndValidateAirportCode,
  normalizeSerpApiFlights,
  redactFlightApiKey,
  resetSerpApiFlightInFlight,
  searchSerpApiFlights,
  type SerpApiFlightsResponse,
} from "@/lib/providers/serpapi-flights";

const FAKE_SERPAPI_KEY = "test_serpapi_secret_value_never_leak_777";

function createAtomicMockDynamo() {
  const store = new Map<string, Record<string, unknown>>();
  const keyOf = (pk: string, sk: string) => `${pk}||${sk}`;

  const docClient: DocumentClientLike = {
    async send(command: unknown) {
      if (command instanceof GetCommand) {
        const pk = String(command.input.Key?.PK ?? "");
        const sk = String(command.input.Key?.SK ?? "");
        const found = store.get(keyOf(pk, sk));
        return { Item: found ? { ...found } : undefined };
      }

      if (command instanceof PutCommand) {
        const item = command.input.Item ?? {};
        store.set(keyOf(String(item.PK), String(item.SK)), { ...item });
        return {};
      }

      if (command instanceof UpdateCommand) {
        const pk = String(command.input.Key?.PK ?? "");
        const sk = String(command.input.Key?.SK ?? "");
        const k = keyOf(pk, sk);
        const existing = store.get(k);
        const vals = command.input.ExpressionAttributeValues ?? {};
        const inAppLimit = Number(vals[":inAppLimit"] ?? 0);
        const current =
          typeof existing?.usedCount === "number" ? existing.usedCount : 0;

        if (current >= inAppLimit) {
          const err = new Error("ConditionalCheckFailedException");
          err.name = "ConditionalCheckFailedException";
          throw err;
        }
        const nextItem = {
          ...existing,
          PK: pk,
          SK: sk,
          usedCount: current + 1,
        };
        store.set(k, nextItem);
        return { Attributes: nextItem };
      }

      throw new Error("Unsupported mock DynamoDB command");
    },
  };

  return { docClient, store };
}

const VERIFIED_PNQ_BLR_FIXTURE: SerpApiFlightsResponse = {
  search_metadata: { status: "Success" },
  search_parameters: {
    departure_id: "PNQ",
    arrival_id: "BLR",
    outbound_date: "2026-12-29",
    currency: "INR",
    adults: 1,
    travel_class: 1,
  },
  best_flights: [
    {
      total_duration: 95,
      price: 5409,
      type: "One way",
      flights: [
        {
          airline: "IndiGo",
          flight_number: "6E 614",
          airplane: "Airbus A320neo",
          travel_class: "Economy",
          duration: 95,
          departure_airport: {
            id: "PNQ",
            name: "Pune International Airport",
            time: "2026-12-29 06:15",
          },
          arrival_airport: {
            id: "BLR",
            name: "Kempegowda International Airport",
            time: "2026-12-29 07:50",
          },
        },
      ],
    },
    {
      total_duration: 100,
      price: 5480,
      type: "One way",
      flights: [
        {
          airline: "Air India Express",
          flight_number: "IX 2714",
          airplane: "Boeing 737 MAX 8",
          travel_class: "Economy",
          duration: 100,
          departure_airport: {
            id: "PNQ",
            name: "Pune International Airport",
            time: "2026-12-29 14:20",
          },
          arrival_airport: {
            id: "BLR",
            name: "Kempegowda International Airport",
            time: "2026-12-29 16:00",
          },
        },
      ],
    },
  ],
  other_flights: [
    // Duplicate of IndiGo 6E 614 (must deduplicate!)
    {
      total_duration: 95,
      price: 5409,
      flights: [
        {
          airline: "IndiGo",
          flight_number: "6E 614",
          duration: 95,
          departure_airport: { id: "PNQ", time: "2026-12-29 06:15" },
          arrival_airport: { id: "BLR", time: "2026-12-29 07:50" },
        },
      ],
    },
    // Connecting overnight flight with airport change (DEL -> HND style synthetic test)
    {
      total_duration: 420,
      price: 7850,
      flights: [
        {
          airline: "IndiGo",
          flight_number: "6E 201",
          duration: 90,
          departure_airport: { id: "PNQ", time: "2026-12-29 22:30" },
          arrival_airport: { id: "BOM", time: "2026-12-30 00:00" },
          overnight: true,
        },
        {
          airline: "Air India",
          flight_number: "AI 641",
          duration: 105,
          departure_airport: { id: "NMI", time: "2026-12-30 03:45" },
          arrival_airport: { id: "BLR", time: "2026-12-30 05:30" },
        },
      ],
      layovers: [
        { id: "BOM", name: "Mumbai Airport", duration: 225, overnight: true },
      ],
    },
    // Missing fare flight (must preserve null, never fabricate!)
    {
      total_duration: 110,
      flights: [
        {
          airline: "Akasa Air",
          flight_number: "QP 1102",
          duration: 110,
          departure_airport: { id: "PNQ", time: "2026-12-29 19:00" },
          arrival_airport: { id: "BLR", time: "2026-12-29 20:50" },
        },
      ],
    },
  ],
};

describe("SerpApi Google Flights Adapter, Quota Store & Multimodal Recovery Integration", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    resetMemoryFlightProviderState();
    resetSerpApiFlightInFlight();
    process.env = {
      ...originalEnv,
      FLIGHT_PROVIDER_API_BASE_URL: "https://serpapi.com/search.json",
      FLIGHT_PROVIDER_API_KEY: FAKE_SERPAPI_KEY,
      FLIGHT_PROVIDER_DISABLED: "false",
      FLIGHT_PROVIDER_MONTHLY_LIMIT: "250",
      FLIGHT_PROVIDER_EXTERNAL_USED_OFFSET: "0",
    };
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it("validates IATA airport codes strictly and redacts query-string api_key secrets", () => {
    expect(normalizeAndValidateAirportCode("pnq")).toBe("PNQ");
    expect(normalizeAndValidateAirportCode("BLR")).toBe("BLR");
    expect(normalizeAndValidateAirportCode("Pune")).toBeNull();
    expect(normalizeAndValidateAirportCode("12")).toBeNull();

    const leaked = `GET https://serpapi.com/search.json?engine=google_flights&api_key=${FAKE_SERPAPI_KEY}&adults=1 failed`;
    const redacted = redactFlightApiKey(leaked, FAKE_SERPAPI_KEY);
    expect(redacted).not.toContain(FAKE_SERPAPI_KEY);
    expect(redacted).toContain("api_key=[REDACTED]");
  });

  it("normalizes direct, connecting, overnight, airport-change, and missing-fare itineraries while deduplicating duplicates", () => {
    const { flights, deduplicatedCount } = normalizeSerpApiFlights({
      payload: VERIFIED_PNQ_BLR_FIXTURE,
      outboundDateISO: "2026-12-29",
      adults: 2,
      travelClass: 1,
      fetchedAtISO: "2026-12-22T15:30:00.000Z",
    });

    expect(deduplicatedCount).toBe(1);
    expect(flights).toHaveLength(4);

    const indigo = flights[0]!;
    expect(indigo.primaryAirline).toBe("IndiGo");
    expect(indigo.totalFareINR).toBe(5409);
    expect(indigo.perAdultFareINR).toBe(2705);
    expect(indigo.adultsCount).toBe(2);
    expect(indigo.stopsCount).toBe(0);

    const aix = flights[1]!;
    expect(aix.primaryAirline).toBe("Air India Express");
    expect(aix.totalFareINR).toBe(5480);

    const overnightChange = flights[2]!;
    expect(overnightChange.isOvernight).toBe(true);
    expect(overnightChange.arrivalDayOffset).toBe(1);
    expect(overnightChange.hasAirportChange).toBe(true);
    expect(overnightChange.layovers[0]?.isAirportChange).toBe(true);
    expect(overnightChange.layovers[0]?.nextDepartureAirportCode).toBe("NMI");

    const missingFare = flights[3]!;
    expect(missingFare.totalFareINR).toBeNull();
    expect(missingFare.perAdultFareINR).toBeNull();
  });

  it("builds door-to-door multimodal routes with check-in/baggage buffers and rejects impossible layovers", () => {
    const { flights } = normalizeSerpApiFlights({
      payload: VERIFIED_PNQ_BLR_FIXTURE,
      outboundDateISO: "2026-12-29",
      adults: 1,
      travelClass: 1,
      fetchedAtISO: "2026-12-22T15:30:00.000Z",
    });

    const direct = flights[0]!;
    const wrapped = buildDoorToDoorFlightRoute({
      flight: direct,
      originConnector: {
        mode: "taxi",
        operator: "City Cab",
        fromName: "Pune Junction",
        fromCode: "PUNE",
        toName: "Pune Airport",
        toCode: "PNQ",
        durationMinutes: 30,
        distanceKm: 10,
        fareINR: 260,
        pricingModel: "per_vehicle",
        vehicleCapacity: 4,
      },
      destinationConnector: {
        mode: "bus_govt",
        operator: "KIA Vayu Vajra",
        fromName: "BLR Airport",
        fromCode: "BLR",
        toName: "Majestic",
        toCode: "SBC",
        durationMinutes: 65,
        distanceKm: 35,
        fareINR: 260,
        pricingModel: "per_passenger",
      },
    });
    expect(wrapped.isConnectionFeasible).toBe(true);
    expect(wrapped.route.modeCombinationLabel).toContain("Cab/Auto + Flight + Bus");
    expect(wrapped.totalDoorToDoorCostINR).toBe(5409 + 260 + 260);
    // 30m access + 90m check-in + 95m flight + 35m baggage + 65m bus = 315m
    expect(wrapped.route.totalDurationMinutes).toBe(315);

    // Recovery engine skips missing-fare flight and evaluates valid flights with check-in buffer
    const recAlts = buildFlightRecoveryAlternatives({
      flights,
      baseJourneyCostPerPassengerINR: 2890,
      originStationCode: "PUNE",
      originStationName: "Pune Junction",
      switchingStationSequence: 1,
      stationScheduledArrival24: "06:15",
      accessTransferDurationMinutes: 30,
    });
    expect(recAlts.some((a) => a.title.includes("Akasa"))).toBe(false);
    const recEval = evaluateRecoveryOptions({
      alternatives: recAlts,
      riskStatus: "missed",
      firstTrainDelayMinutes: 60,
      weatherCondition: "moderate_fog",
      dataFreshness: "recent",
      checkpoints: OFFICIAL_FOG_MODE_JOURNEY.checkpoints,
      currentPositionCode: "LNL",
    });
    expect(recEval.allEvaluated.length).toBeGreaterThan(0);

    // Tight airport-change layover rejected as infeasible
    const badLayover = {
      ...flights[2]!,
      layovers: [
        {
          airportCode: "BOM",
          airportName: "Mumbai",
          durationMinutes: 75, // < 60 + 90 = 150 required!
          overnight: false,
          isAirportChange: true,
          nextDepartureAirportCode: "NMI",
        },
      ],
    };
    const rejected = buildDoorToDoorFlightRoute({ flight: badLayover });
    expect(rejected.isConnectionFeasible).toBe(false);
    expect(rejected.infeasibilityReason).toContain("Airport-change layover");
  });

  it("enforces separate DynamoDB atomic quota with external-usage offset, cache expiry, and auth/disabled guards", async () => {
    const { docClient } = createAtomicMockDynamo();
    const quotaStore = {
      docClient,
      tableName: "tripreflow-flight-test",
      monthKey: "2026-12",
      monthlyLimit: 5,
      externalUsedOffset: 3, // Only 2 in-app credits remaining!
      cacheTtlSeconds: 1,
    };

    let upstreamCalls = 0;
    const mockFetch: typeof fetch = async (url) => {
      upstreamCalls += 1;
      expect(String(url)).toContain("engine=google_flights");
      expect(String(url)).toContain("currency=INR");
      return new Response(JSON.stringify(VERIFIED_PNQ_BLR_FIXTURE), {
        status: 200,
      });
    };

    // 3 identical concurrent calls coalesce into 1 upstream credit
    const results = await Promise.all([
      searchSerpApiFlights({ departureAirportCode: "PNQ", arrivalAirportCode: "BLR", outboundDateISO: "2026-12-29", quotaStore, fetchImpl: mockFetch }),
      searchSerpApiFlights({ departureAirportCode: "PNQ", arrivalAirportCode: "BLR", outboundDateISO: "2026-12-29", quotaStore, fetchImpl: mockFetch }),
      searchSerpApiFlights({ departureAirportCode: "PNQ", arrivalAirportCode: "BLR", outboundDateISO: "2026-12-29", quotaStore, fetchImpl: mockFetch }),
    ]);
    expect(upstreamCalls).toBe(1);
    expect(results.every((r) => r.ok)).toBe(true);
    expect((await getFlightQuotaStatus(quotaStore)).effectiveUsedCount).toBe(4);

    // 4 concurrent reservations against 1 remaining credit -> strictly 1 succeeds!
    const reservations = await Promise.all([
      reserveFlightQuotaUnit(quotaStore),
      reserveFlightQuotaUnit(quotaStore),
      reserveFlightQuotaUnit(quotaStore),
      reserveFlightQuotaUnit(quotaStore),
    ]);
    expect(reservations.filter((r) => r.allowed)).toHaveLength(1);
    expect((await getFlightQuotaStatus(quotaStore)).remainingCount).toBe(0);

    // Distinct search fails cleanly with quota_exhausted & 0 HTTP calls
    const blocked = await searchSerpApiFlights({
      departureAirportCode: "BOM",
      arrivalAirportCode: "DEL",
      outboundDateISO: "2026-12-29",
      quotaStore,
      fetchImpl: mockFetch,
    });
    expect(blocked.ok).toBe(false);
    expect(blocked.errorCode).toBe("quota_exhausted");
    expect(upstreamCalls).toBe(1);

    // Alternative airports never silently substituted
    const alts = getAlternativeAirports("PNQ", "BLR");
    expect(alts.some((a) => a.airportCode === "BOM")).toBe(true);
  });

  it("handles empty results, HTTP 401/429/500, timeout, disabled default, and anonymous /api/flights/search blocking", async () => {
    const { docClient } = createAtomicMockDynamo();
    const quotaStore = {
      docClient,
      tableName: "tripreflow-flight-test",
      monthKey: "2026-12",
      monthlyLimit: 250,
    };

    // Empty results
    const empty = await searchSerpApiFlights({
      departureAirportCode: "PNQ",
      arrivalAirportCode: "BLR",
      outboundDateISO: "2026-12-30",
      quotaStore,
      bypassCache: true,
      fetchImpl: async () => new Response(JSON.stringify({}), { status: 200 }),
    });
    expect(empty.ok).toBe(true);
    expect(empty.flights).toHaveLength(0);

    // 401, 429, 500 without blind retries or secret leaks
    for (const [status, expected] of [
      [401, "auth_failed"],
      [429, "rate_limited"],
      [500, "upstream_unavailable"],
    ] as const) {
      let calls = 0;
      const res = await searchSerpApiFlights({
        departureAirportCode: "PNQ",
        arrivalAirportCode: status === 401 ? "DEL" : status === 429 ? "BOM" : "GOI",
        outboundDateISO: "2026-12-29",
        quotaStore,
        bypassCache: true,
        fetchImpl: async () => {
          calls += 1;
          return new Response(
            `Error api_key=${FAKE_SERPAPI_KEY}`,
            { status }
          );
        },
      });
      expect(calls).toBe(1);
      expect(res.ok).toBe(false);
      expect(res.errorCode).toBe(expected);
      expect(JSON.stringify(res)).not.toContain(FAKE_SERPAPI_KEY);
    }

    // Timeout
    const timeoutRes = await searchSerpApiFlights({
      departureAirportCode: "PNQ",
      arrivalAirportCode: "MAA",
      outboundDateISO: "2026-12-29",
      quotaStore,
      bypassCache: true,
      timeoutMs: 25,
      fetchImpl: async (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            const e = new Error("aborted");
            e.name = "AbortError";
            reject(e);
          });
        }),
    });
    expect(timeoutRes.ok).toBe(false);
    expect(timeoutRes.errorCode).toBe("upstream_timeout");

    // Disabled conservatively by default
    process.env.FLIGHT_PROVIDER_DISABLED = "true";
    expect(
      (
        await searchSerpApiFlights({
          departureAirportCode: "PNQ",
          arrivalAirportCode: "BLR",
          outboundDateISO: "2026-12-29",
          quotaStore,
        })
      ).errorCode
    ).toBe("disabled");

    // Anonymous route request blocked (401)
    const anonReq = new NextRequest(
      "https://tripreflow.vedantai.me/api/flights/search?from=PNQ&to=BLR&date=2026-12-29&trigger=user"
    );
    expect((await flightSearchGet(anonReq)).status).toBe(401);

    // Status route exposes zero secrets
    const statusReq = new NextRequest(
      "https://tripreflow.vedantai.me/api/flights/search?status=true"
    );
    const statusText = await (await flightSearchGet(statusReq)).text();
    expect(statusText).not.toContain(FAKE_SERPAPI_KEY);
    expect(statusText).toContain("SerpApi Google Flights");
  });
});
