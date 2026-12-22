import {
  GetCommand,
  PutCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as flightTrackGet } from "@/app/api/flights/track/route";
import { evaluateFlightConnectionRisk } from "@/features/recovery/flight-connection-risk";
import type { DocumentClientLike } from "@/lib/db/dynamodb-repository";
import {
  getFlightTrackingQuotaStatus,
  isFlightTrackingTrialExpired,
  resetMemoryFlightTrackingState,
  reserveFlightTrackingCredit,
} from "@/lib/providers/flightapi-tracking-quota";
import {
  normalizeTrackingDateToYYYYMMDD,
  parseFlightApiAirlinePayload,
  redactFlightTrackingSecret,
  resetFlightApiInFlight,
  trackFlightWithFlightApi,
} from "@/lib/providers/flightapi-tracking";

const FAKE_TRACKING_KEY = "test_flightapi_secret_path_key_555";

/**
 * Exact verified fixture shape for IndiGo 6E 107 (PNQ -> BLR, 22 December 2026)
 * Intentionally SHUFFLED order to prove key-based (not fixed-index) array parsing.
 */
const VERIFIED_6E_107_SHUFFLED_PAYLOAD = [
  { status: "Arrived" },
  {
    arrival: {
      airportCode: "BLR",
      airportName: "Kempegowda International Airport",
      arrivalDateTime: "2026-12-22 01:40",
      scheduledTime: "2026-12-22 01:40",
      estimatedTime: null,
      onGroundTime: "2026-12-22 01:58",
      inGateTime: "2026-12-22 02:04",
      terminal: "1",
      gate: "A3",
      baggage: "1",
    },
  },
  { aircraft: { name: "Airbus A320neo" } },
  {
    departure: {
      airportCode: "PNQ",
      airportName: "Pune International Airport",
      departureDateTime: "2026-12-22 00:05",
      scheduledTime: "2026-12-22 00:05",
      estimatedTime: null,
      outGateTime: null, // Gate departure missing — MUST remain null, NEVER copied from takeoff!
      offGroundTime: "2026-12-22 00:50",
      terminal: "1",
      gate: null,
      baggage: null,
    },
  },
];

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
        const nextItem = { ...existing, PK: pk, SK: sk, usedCount: current + 1 };
        store.set(k, nextItem);
        return { Attributes: nextItem };
      }
      throw new Error("Unsupported mock DynamoDB command");
    },
  };

  return { docClient };
}

describe("FlightAPI Real-Time Flight Tracking, Trial Credit Protection & Connection Risk", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    resetMemoryFlightTrackingState();
    resetFlightApiInFlight();
    process.env = {
      ...originalEnv,
      FLIGHT_TRACKING_API_BASE_URL: "https://api.flightapi.io/airline",
      FLIGHT_TRACKING_API_KEY: FAKE_TRACKING_KEY,
      FLIGHT_TRACKING_DISABLED: "false",
      FLIGHT_TRACKING_CREDIT_LIMIT: "30",
      FLIGHT_TRACKING_EXTERNAL_USED_OFFSET: "0",
      FLIGHT_TRACKING_TRIAL_END: "2026-12-29",
    };
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it("parses IndiGo 6E 107 verified payload strictly by keys (not array index) and never confuses takeoff with gate departure", () => {
    expect(normalizeTrackingDateToYYYYMMDD("2026-12-22")).toBe("20261222");
    expect(normalizeTrackingDateToYYYYMMDD("20261222")).toBe("20261222");
    expect(normalizeTrackingDateToYYYYMMDD("2026-02-31")).toBeNull();

    const parsed = parseFlightApiAirlinePayload({
      rawJson: VERIFIED_6E_107_SHUFFLED_PAYLOAD,
      carrierCode: "6E",
      flightNumber: "107",
      dateYYYYMMDD: "20261222",
      departureAirportCode: "PNQ",
      fetchedAtISO: "2026-12-22T15:50:00.000Z",
    });

    expect(parsed).not.toBeNull();
    expect(parsed?.fullFlightCode).toBe("6E 107");
    expect(parsed?.status).toBe("arrived");
    expect(parsed?.aircraft).toBe("Airbus A320neo");
    expect(parsed?.departure.airportCode).toBe("PNQ");
    expect(parsed?.departure.scheduledTime).toBe("2026-12-22 00:05");
    expect(parsed?.departure.outGateTime).toBeNull(); // Must NOT copy takeoff!
    expect(parsed?.departure.offGroundTime).toBe("2026-12-22 00:50");
    expect(parsed?.departureGateDelayMinutes).toBeNull();
    expect(parsed?.takeoffDelayMinutes).toBe(45);

    expect(parsed?.arrival.airportCode).toBe("BLR");
    expect(parsed?.arrival.terminal).toBe("1");
    expect(parsed?.arrival.gate).toBe("A3");
    expect(parsed?.arrival.baggage).toBe("1");
    expect(parsed?.arrival.inGateTime).toBe("2026-12-22 02:04");
    expect(parsed?.arrivalDelayMinutes).toBe(24);
    expect(parsed?.arrivalDelayBasis).toBe("in_gate_actual");
  });

  it("redacts path-embedded FlightAPI keys from URLs, errors, and JSON responses", () => {
    const raw = `GET https://api.flightapi.io/airline/${FAKE_TRACKING_KEY}?num=107&name=6E failed`;
    const redacted = redactFlightTrackingSecret(raw, FAKE_TRACKING_KEY);
    expect(redacted).not.toContain(FAKE_TRACKING_KEY);
    expect(redacted).toContain("/airline/[REDACTED]");
  });

  it("handles cancelled, diverted, missing-gate/null-timing, and overnight flights honestly without fabricating delays", () => {
    const cancelled = parseFlightApiAirlinePayload({
      rawJson: [
        { status: "Cancelled" },
        { departure: { airportCode: "PNQ", scheduledTime: "2026-12-22 06:00" } },
        { arrival: { airportCode: "BLR", scheduledTime: "2026-12-22 07:40" } },
      ],
      carrierCode: "6E",
      flightNumber: "201",
      dateYYYYMMDD: "20261222",
      departureAirportCode: "PNQ",
      fetchedAtISO: "2026-12-22T01:00:00Z",
    })!;
    expect(cancelled.status).toBe("cancelled");
    expect(cancelled.arrivalDelayMinutes).toBeNull();
    expect(cancelled.arrival.gate).toBeNull();
    expect(
      evaluateFlightConnectionRisk({
        trackedFlight: cancelled,
        onwardDepartureTime: "2026-12-22 10:00",
        onwardLabel: "Bengaluru Train",
        transferDurationMinutes: 45,
      }).status
    ).toBe("cancelled");

    const diverted = parseFlightApiAirlinePayload({
      rawJson: [{ status: "Diverted to HYD" }],
      carrierCode: "AI",
      flightNumber: "555",
      dateYYYYMMDD: "20261222",
      departureAirportCode: "PNQ",
      fetchedAtISO: "2026-12-22T01:00:00Z",
    })!;
    expect(diverted.status).toBe("diverted");
    expect(
      evaluateFlightConnectionRisk({
        trackedFlight: diverted,
        onwardDepartureTime: "2026-12-22 10:00",
        onwardLabel: "Metro",
        transferDurationMinutes: 30,
      }).status
    ).toBe("diverted");

    // Null arrival timing -> insufficient_data, NEVER fabricated 0m delay!
    const missingTimes = parseFlightApiAirlinePayload({
      rawJson: [{ status: "Scheduled" }, { arrival: { airportCode: "BLR" } }],
      carrierCode: "QP",
      flightNumber: "110",
      dateYYYYMMDD: "20261222",
      departureAirportCode: "PNQ",
      fetchedAtISO: "2026-12-22T01:00:00Z",
    })!;
    expect(missingTimes.arrivalDelayMinutes).toBeNull();
    expect(missingTimes.arrivalDelayBasis).toBe("unavailable");
    expect(
      evaluateFlightConnectionRisk({
        trackedFlight: missingTimes,
        onwardDepartureTime: "2026-12-22 10:00",
        onwardLabel: "Train",
        transferDurationMinutes: 45,
      }).status
    ).toBe("insufficient_data");

    // Overnight rollover check
    const overnight = parseFlightApiAirlinePayload({
      rawJson: [
        { departure: { airportCode: "PNQ", scheduledTime: "2026-12-22 23:10" } },
        {
          arrival: {
            airportCode: "BLR",
            scheduledTime: "2026-12-23 00:55",
            inGateTime: "2026-12-23 01:15",
          },
        },
        { status: "Arrived" },
      ],
      carrierCode: "6E",
      flightNumber: "901",
      dateYYYYMMDD: "20261222",
      departureAirportCode: "PNQ",
      fetchedAtISO: "2026-12-23T01:20:00+05:30",
    })!;
    expect(overnight.isOvernight).toBe(true);
    expect(overnight.arrivalDelayMinutes).toBe(20);
  });

  it("recalculates onward connection risk across safe, tight, high_risk, and missed windows with recovery alternatives", () => {
    const flight6E107 = parseFlightApiAirlinePayload({
      rawJson: VERIFIED_6E_107_SHUFFLED_PAYLOAD,
      carrierCode: "6E",
      flightNumber: "107",
      dateYYYYMMDD: "20261222",
      departureAirportCode: "PNQ",
      fetchedAtISO: "2026-12-22T02:05:00+05:30",
    })!;
    // Actual gate arrival 02:04 + 35m baggage + 60m road transfer + 15m reporting = ready 03:54
    const missed = evaluateFlightConnectionRisk({
      trackedFlight: flight6E107,
      onwardDepartureTime: "2026-12-22 03:30",
      onwardLabel: "03:30 AM Coach",
      baggageAndExitMinutes: 35,
      transferDurationMinutes: 60,
      onwardReportingLeadMinutes: 15,
      alternativeConnections: [
        { id: "a1", label: "04:15 AM Coach", departureTime: "2026-12-22 04:15", additionalCostINR: 350 },
        { id: "a2", label: "03:45 AM Cab", departureTime: "2026-12-22 03:45", additionalCostINR: 1200 },
      ],
    });
    expect(missed.status).toBe("missed");
    expect(missed.remainingBufferMinutes).toBe(-24);
    expect(missed.recommendedAlternatives[0]?.isFeasible).toBe(true);
    expect(missed.recommendedAlternatives[1]?.isFeasible).toBe(false);

    expect(
      evaluateFlightConnectionRisk({
        trackedFlight: flight6E107,
        onwardDepartureTime: "2026-12-22 04:04", // ready 03:54 -> +10m
        onwardLabel: "Train",
        transferDurationMinutes: 60,
      }).status
    ).toBe("high_risk");

    expect(
      evaluateFlightConnectionRisk({
        trackedFlight: flight6E107,
        onwardDepartureTime: "2026-12-22 04:14", // ready 03:54 -> +20m
        onwardLabel: "Train",
        transferDurationMinutes: 60,
      }).status
    ).toBe("tight");

    expect(
      evaluateFlightConnectionRisk({
        trackedFlight: flight6E107,
        onwardDepartureTime: "2026-12-22 05:00", // ready 03:54 -> +66m
        onwardLabel: "Train",
        transferDurationMinutes: 60,
      }).status
    ).toBe("safe");
  });

  it("enforces trial expiry, atomic 30-credit DynamoDB limit, external offset, dedup, HTTP errors, and anonymous route blocking", async () => {
    const { docClient } = createAtomicMockDynamo();
    const validNow = new Date("2026-12-22T12:00:00Z");
    const expiredNow = new Date("2026-12-30T00:00:00+05:30");

    expect(isFlightTrackingTrialExpired("2026-12-29", validNow)).toBe(false);
    expect(isFlightTrackingTrialExpired("2026-12-29", expiredNow)).toBe(true);

    // Expired trial blocks immediately with 0 calls
    const expiredRes = await trackFlightWithFlightApi({
      carrierCode: "6E",
      flightNumber: "107",
      dateInput: "2026-12-22",
      departureAirportCode: "PNQ",
      now: expiredNow,
      quotaStore: { docClient, tableName: "tripreflow-track-test", trialEndDateISO: "2026-12-29" },
      fetchImpl: async () => {
        throw new Error("Should not call expired provider!");
      },
    });
    expect(expiredRes.ok).toBe(false);
    expect(expiredRes.errorCode).toBe("trial_expired");

    // Atomic quota with external offset (limit 4, external 2 => 2 in-app credits)
    const quotaStore = {
      docClient,
      tableName: "tripreflow-track-test",
      creditLimit: 4,
      externalUsedOffset: 2,
      trialEndDateISO: "2026-12-29",
    };

    let upstreamCalls = 0;
    const mockFetch: typeof fetch = async (url) => {
      upstreamCalls += 1;
      expect(String(url)).toContain(`/airline/${FAKE_TRACKING_KEY}?num=107&name=6E&date=20261222&depap=PNQ`);
      return new Response(JSON.stringify(VERIFIED_6E_107_SHUFFLED_PAYLOAD), {
        status: 200,
      });
    };

    // Concurrent duplicate requests coalesce into 1 call / 1 credit
    const [r1, r2, r3] = await Promise.all([
      trackFlightWithFlightApi({ carrierCode: "6E", flightNumber: "107", dateInput: "2026-12-22", departureAirportCode: "PNQ", now: validNow, quotaStore, fetchImpl: mockFetch }),
      trackFlightWithFlightApi({ carrierCode: "6E", flightNumber: "107", dateInput: "2026-12-22", departureAirportCode: "PNQ", now: validNow, quotaStore, fetchImpl: mockFetch }),
      trackFlightWithFlightApi({ carrierCode: "6E", flightNumber: "107", dateInput: "2026-12-22", departureAirportCode: "PNQ", now: validNow, quotaStore, fetchImpl: mockFetch }),
    ]);
    expect(upstreamCalls).toBe(1);
    expect(r1.ok && r2.ok && r3.ok).toBe(true);
    expect((await getFlightTrackingQuotaStatus({ ...quotaStore, now: validNow })).effectiveUsedCount).toBe(3);

    // 4 concurrent reservations against 1 remaining credit -> strictly 1 succeeds!
    const reservations = await Promise.all([
      reserveFlightTrackingCredit({ ...quotaStore, now: validNow }),
      reserveFlightTrackingCredit({ ...quotaStore, now: validNow }),
      reserveFlightTrackingCredit({ ...quotaStore, now: validNow }),
      reserveFlightTrackingCredit({ ...quotaStore, now: validNow }),
    ]);
    expect(reservations.filter((r) => r.allowed)).toHaveLength(1);

    // Exhausted quota blocks further requests
    const blocked = await trackFlightWithFlightApi({
      carrierCode: "6E",
      flightNumber: "202",
      dateInput: "2026-12-22",
      departureAirportCode: "PNQ",
      now: validNow,
      quotaStore,
      fetchImpl: mockFetch,
    });
    expect(blocked.errorCode).toBe("quota_exhausted");
    expect(upstreamCalls).toBe(1);

    // HTTP error handling with zero retries and zero secret leakage
    const errorStore = { docClient, tableName: "tripreflow-track-test-err", creditLimit: 30, trialEndDateISO: "2026-12-29" };
    for (const [status, expected] of [
      [401, "auth_failed"],
      [404, "not_found"],
      [429, "rate_limited"],
      [500, "upstream_unavailable"],
    ] as const) {
      let c = 0;
      const res = await trackFlightWithFlightApi({
        carrierCode: "6E",
        flightNumber: String(300 + status),
        dateInput: "2026-12-22",
        departureAirportCode: "PNQ",
        now: validNow,
        quotaStore: errorStore,
        bypassCache: true,
        fetchImpl: async () => {
          c += 1;
          return new Response(`/airline/${FAKE_TRACKING_KEY}`, { status });
        },
      });
      expect(c).toBe(1);
      expect(res.errorCode).toBe(expected);
      expect(JSON.stringify(res)).not.toContain(FAKE_TRACKING_KEY);
    }

    // Anonymous /api/flights/track blocked (401)
    const anonReq = new NextRequest(
      "https://tripreflow.vedantai.me/api/flights/track?carrier=6E&num=107&date=2026-12-22&depap=PNQ&trigger=user"
    );
    expect((await flightTrackGet(anonReq)).status).toBe(401);

    // Status route leaks zero credentials
    const statusReq = new NextRequest(
      "https://tripreflow.vedantai.me/api/flights/track?status=true"
    );
    const statusText = await (await flightTrackGet(statusReq)).text();
    expect(statusText).not.toContain(FAKE_TRACKING_KEY);
    expect(statusText).toContain("FlightAPI");
  });
});
