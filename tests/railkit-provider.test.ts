import {
  GetCommand,
  PutCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as railTrainsGet } from "@/app/api/rail/trains/route";
import type { DocumentClientLike } from "@/lib/db/dynamodb-repository";
import {
  getRailKitQuotaStatus,
  resetMemoryRailKitState,
  reserveRailKitQuotaUnit,
} from "@/lib/providers/railkit-quota";
import {
  RAILKIT_ENDPOINT_CAPABILITIES,
  callUnverifiedRailKitEndpoint,
  doesRailKitTrainOperateOnDate,
  formatIsoDateToRailKit,
  getAlternativeRailwayTerminals,
  normalizeAndValidateStationCode,
  normalizeRailKitTrainRecord,
  resetRailKitInFlight,
  searchRailKitTrainsBetween,
  type RailKitTrainRecord,
} from "@/lib/providers/railkit-rail";

const FAKE_RAPIDAPI_KEY = "test_railkit_rapidapi_secret_do_not_leak_888";

const VERIFIED_SAMPLE_ADI_PUNE_SF: RailKitTrainRecord = {
  train_no: "22185",
  train_name: "ADI PUNE SF",
  train_type_name: "SUPERFAST",
  classes_of_travel: "2A,3A,SL,GEN,PWD",
  source_stn_code: "ADI",
  dstn_stn_code: "PUNE",
  from_stn_code: "BSR",
  to_stn_code: "PUNE",
  from_time: "03:20",
  to_time: "07:30",
  travel_time: "04:10 hrs",
  running_days: "0000100",
  daysOfDeparture: "FRI",
  distance: "185",
  halts: 5,
};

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
        const limit = Number(vals[":limit"] ?? 0);
        const current =
          typeof existing?.usedCount === "number" ? existing.usedCount : 0;

        if (current >= limit) {
          const err = new Error("ConditionalCheckFailedException");
          err.name = "ConditionalCheckFailedException";
          throw err;
        }
        const nextItem = {
          ...existing,
          PK: pk,
          SK: sk,
          usedCount: current + 1,
          monthlyLimit: limit,
        };
        store.set(k, nextItem);
        return { Attributes: nextItem };
      }

      throw new Error("Unsupported mock DynamoDB command");
    },
  };

  return { docClient, store };
}

describe("RailKit Indian Railway API Adapter, Atomic Quota & Route Accuracy", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    resetMemoryRailKitState();
    resetRailKitInFlight();
    process.env = {
      ...originalEnv,
      RAIL_PROVIDER_API_BASE_URL:
        "https://railkit-indian-railway-data.p.rapidapi.com",
      RAIL_PROVIDER_API_KEY: FAKE_RAPIDAPI_KEY,
      RAIL_PROVIDER_DISABLED: "false",
      RAIL_PROVIDER_MONTHLY_LIMIT: "50",
    };
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it("validates station codes and IST date formats strictly", () => {
    expect(normalizeAndValidateStationCode("pune")).toBe("PUNE");
    expect(normalizeAndValidateStationCode("CSMT")).toBe("CSMT");
    expect(normalizeAndValidateStationCode("BSR")).toBe("BSR");
    expect(normalizeAndValidateStationCode("Pune Junction")).toBeNull();
    expect(normalizeAndValidateStationCode("A")).toBeNull();
    expect(normalizeAndValidateStationCode("12345")).toBeNull();

    expect(formatIsoDateToRailKit("2026-12-25")).toBe("25-12-2026");
    expect(formatIsoDateToRailKit("2026-02-30")).toBeNull();
    expect(formatIsoDateToRailKit("25-12-2026")).toBeNull();
  });

  it("correctly parses verified RailKit schema, intermediate boarding, and weekday bitmask", () => {
    // 2026-12-25 is a FRIDAY -> index 4 in Mon-Sun mask "0000100"
    expect(
      doesRailKitTrainOperateOnDate(VERIFIED_SAMPLE_ADI_PUNE_SF, "2026-12-25")
    ).toBe(true);
    // 2026-12-24 is a THURSDAY -> excluded
    expect(
      doesRailKitTrainOperateOnDate(VERIFIED_SAMPLE_ADI_PUNE_SF, "2026-12-24")
    ).toBe(false);

    const normalized = normalizeRailKitTrainRecord(
      VERIFIED_SAMPLE_ADI_PUNE_SF,
      "2026-12-25",
      "BSR",
      "PUNE"
    );
    expect(normalized).not.toBeNull();
    expect(normalized?.originalSourceCode).toBe("ADI");
    expect(normalized?.boardingStationCode).toBe("BSR");
    expect(normalized?.isIntermediateBoarding).toBe(true);
    expect(normalized?.isIntermediateAlighting).toBe(false);
    expect(normalized?.durationMinutes).toBe(250);
    expect(normalized?.distanceKm).toBe(185);
    expect(normalized?.classesOfTravel).toEqual([
      "2A",
      "3A",
      "SL",
      "GEN",
      "PWD",
    ]);

    // Must reject mismatched boarding station (never confuse source_stn_code ADI with from_stn_code BSR)
    expect(
      normalizeRailKitTrainRecord(
        VERIFIED_SAMPLE_ADI_PUNE_SF,
        "2026-12-25",
        "ADI",
        "PUNE"
      )
    ).toBeNull();
  });

  it("supports Pune -> CSMT, reverse CSMT -> Pune, overnight date rollover, and alternative Mumbai terminals without silent substitution", async () => {
    const { docClient } = createAtomicMockDynamo();
    const quotaStore = { docClient, tableName: "tripreflow-rail-test", monthKey: "2026-12", monthlyLimit: 50 };

    const puneToCsmt = await searchRailKitTrainsBetween({
      fromStnCode: "PUNE",
      toStnCode: "CSMT",
      dateISO: "2026-12-25",
      quotaStore,
      fetchImpl: async (url, init) => {
        expect(String(url)).toBe(
          "https://railkit-indian-railway-data.p.rapidapi.com/api/v1/trains/between/PUNE/CSMT?date=25-12-2026"
        );
        const headers = init?.headers as Record<string, string>;
        expect(headers["x-rapidapi-host"]).toBe(
          "railkit-indian-railway-data.p.rapidapi.com"
        );
        expect(headers["x-rapidapi-key"]).toBe(FAKE_RAPIDAPI_KEY);
        return new Response(
          JSON.stringify({
            success: true,
            data: [
              {
                train_no: "11008",
                train_name: "DECCAN EXPRESS",
                train_type_name: "EXPRESS",
                classes_of_travel: "CC,2S",
                source_stn_code: "PUNE",
                dstn_stn_code: "CSMT",
                from_stn_code: "PUNE",
                to_stn_code: "CSMT",
                from_time: "15:15",
                to_time: "19:05",
                travel_time: "03:50 hrs",
                running_days: "1111111",
                daysOfDeparture: "DAILY",
                distance: "192",
                halts: 8,
              },
              {
                // Overnight train crossing midnight
                train_no: "12116",
                train_name: "SIDDHESHWAR EXP",
                train_type_name: "SUPERFAST",
                classes_of_travel: "1A,2A,3A,SL",
                source_stn_code: "SUR",
                dstn_stn_code: "CSMT",
                from_stn_code: "PUNE",
                to_stn_code: "CSMT",
                from_time: "22:45",
                to_time: "03:15",
                travel_time: "04:30 hrs",
                running_days: "1111111",
                daysOfDeparture: "DAILY",
                distance: "192",
                halts: 4,
              },
              {
                // Non-operating weekday (Monday only -> excluded on Friday)
                train_no: "99999",
                train_name: "MONDAY SPECIAL",
                from_stn_code: "PUNE",
                to_stn_code: "CSMT",
                from_time: "10:00",
                to_time: "14:00",
                running_days: "1000000",
                daysOfDeparture: "MON",
              },
            ],
          }),
          { status: 200 }
        );
      },
    });

    expect(puneToCsmt.ok).toBe(true);
    expect(puneToCsmt.trains).toHaveLength(2);
    expect(puneToCsmt.excludedNonOperatingCount).toBe(1);
    expect(puneToCsmt.cacheStatus).toBe("live");
    expect(puneToCsmt.quotaConsumed).toBe(true);

    const overnight = puneToCsmt.trains.find((t) => t.trainNumber === "12116")!;
    expect(overnight.arrivalDayOffset).toBe(1);
    expect(overnight.arrivalDateISO).toBe("2026-12-26");
    expect(overnight.isIntermediateBoarding).toBe(true);
    expect(overnight.originalSourceCode).toBe("SUR");

    // Alternative Mumbai terminals reported separately without silently substituting CSMT
    const altMumbai = getAlternativeRailwayTerminals("PUNE", "CSMT");
    expect(altMumbai.some((a) => a.stationCode === "MMCT")).toBe(true);
    expect(altMumbai.some((a) => a.stationCode === "TNA")).toBe(true);
    expect(altMumbai.some((a) => a.stationCode === "KYN")).toBe(true);
    expect(altMumbai.some((a) => a.stationCode === "BSR")).toBe(true);

    // Reverse direction CSMT -> PUNE
    const csmtToPune = await searchRailKitTrainsBetween({
      fromStnCode: "CSMT",
      toStnCode: "PUNE",
      dateISO: "2026-12-25",
      quotaStore,
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            success: true,
            data: [
              {
                train_no: "12123",
                train_name: "DECCAN QUEEN",
                source_stn_code: "CSMT",
                dstn_stn_code: "PUNE",
                from_stn_code: "CSMT",
                to_stn_code: "PUNE",
                from_time: "17:10",
                to_time: "20:25",
                travel_time: "03:15 hrs",
                running_days: "1111111",
                distance: "192",
                halts: 3,
              },
            ],
          }),
          { status: 200 }
        ),
    });
    expect(csmtToPune.ok).toBe(true);
    expect(csmtToPune.trains[0]?.trainNumber).toBe("12123");

    // Cache hit consumes 0 extra quota
    const cachedRepeat = await searchRailKitTrainsBetween({
      fromStnCode: "PUNE",
      toStnCode: "CSMT",
      dateISO: "2026-12-25",
      quotaStore,
      fetchImpl: async () => {
        throw new Error("Should not hit upstream on cache hit!");
      },
    });
    expect(cachedRepeat.ok).toBe(true);
    expect(cachedRepeat.cacheStatus).toBe("cached");
    expect(cachedRepeat.quotaConsumed).toBe(false);
    expect(cachedRepeat.quota?.usedCount).toBe(2);
  });

  it("enforces atomic monthly quota across concurrent requests and deduplicates identical in-flight searches", async () => {
    const { docClient } = createAtomicMockDynamo();
    const quotaStore = { docClient, tableName: "tripreflow-rail-test", monthKey: "2026-12", monthlyLimit: 2 };

    let upstreamCalls = 0;
    const mockFetch: typeof fetch = async () => {
      upstreamCalls += 1;
      await new Promise((r) => setTimeout(r, 25));
      return new Response(JSON.stringify({ success: true, data: [] }), {
        status: 200,
      });
    };

    // 4 identical concurrent calls coalesce into 1 upstream call & 1 quota unit
    const dupResults = await Promise.all([
      searchRailKitTrainsBetween({ fromStnCode: "PUNE", toStnCode: "NDLS", dateISO: "2026-12-26", quotaStore, fetchImpl: mockFetch }),
      searchRailKitTrainsBetween({ fromStnCode: "PUNE", toStnCode: "NDLS", dateISO: "2026-12-26", quotaStore, fetchImpl: mockFetch }),
      searchRailKitTrainsBetween({ fromStnCode: "PUNE", toStnCode: "NDLS", dateISO: "2026-12-26", quotaStore, fetchImpl: mockFetch }),
      searchRailKitTrainsBetween({ fromStnCode: "PUNE", toStnCode: "NDLS", dateISO: "2026-12-26", quotaStore, fetchImpl: mockFetch }),
    ]);
    expect(upstreamCalls).toBe(1);
    expect(dupResults.every((r) => r.ok)).toBe(true);

    // 5 concurrent quota reservations against remaining limit 1 -> strictly 1 succeeds!
    const reservations = await Promise.all([
      reserveRailKitQuotaUnit(quotaStore),
      reserveRailKitQuotaUnit(quotaStore),
      reserveRailKitQuotaUnit(quotaStore),
      reserveRailKitQuotaUnit(quotaStore),
      reserveRailKitQuotaUnit(quotaStore),
    ]);
    expect(reservations.filter((r) => r.allowed)).toHaveLength(1);
    expect((await getRailKitQuotaStatus(quotaStore)).usedCount).toBe(2);

    // Subsequent distinct search fails cleanly with quota_exhausted & 0 HTTP calls
    const blocked = await searchRailKitTrainsBetween({
      fromStnCode: "PUNE",
      toStnCode: "SBC",
      dateISO: "2026-12-26",
      quotaStore,
      fetchImpl: mockFetch,
    });
    expect(blocked.ok).toBe(false);
    expect(blocked.errorCode).toBe("quota_exhausted");
    expect(upstreamCalls).toBe(1);
  });

  it("handles empty results, invalid codes, HTTP 403/429/504/timeout without retries or secret leaks", async () => {
    const { docClient } = createAtomicMockDynamo();
    const quotaStore = { docClient, tableName: "tripreflow-rail-test", monthKey: "2026-12", monthlyLimit: 50 };

    const invalid = await searchRailKitTrainsBetween({
      fromStnCode: "Pune City",
      toStnCode: "CSMT",
      dateISO: "2026-12-25",
      quotaStore,
    });
    expect(invalid.ok).toBe(false);
    expect(invalid.errorCode).toBe("invalid_station_code");
    expect((await getRailKitQuotaStatus(quotaStore)).usedCount).toBe(0);

    for (const [status, expectedCode] of [
      [403, "auth_failed"],
      [429, "rate_limited"],
      [504, "upstream_timeout"],
    ] as const) {
      let count = 0;
      const res = await searchRailKitTrainsBetween({
        fromStnCode: "PUNE",
        toStnCode: status === 403 ? "MMCT" : status === 429 ? "KYN" : "TNA",
        dateISO: "2026-12-25",
        quotaStore,
        bypassCache: true,
        fetchImpl: async () => {
          count += 1;
          return new Response(`Error key=${FAKE_RAPIDAPI_KEY}`, { status });
        },
      });
      expect(count).toBe(1); // Zero blind retries!
      expect(res.ok).toBe(false);
      expect(res.errorCode).toBe(expectedCode);
      expect(JSON.stringify(res)).not.toContain(FAKE_RAPIDAPI_KEY);
    }

    // Timeout
    const timeoutRes = await searchRailKitTrainsBetween({
      fromStnCode: "PUNE",
      toStnCode: "BSR",
      dateISO: "2026-12-25",
      quotaStore,
      bypassCache: true,
      timeoutMs: 30,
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

    // Disabled / missing credentials
    process.env.RAIL_PROVIDER_DISABLED = "true";
    expect(
      (
        await searchRailKitTrainsBetween({
          fromStnCode: "PUNE",
          toStnCode: "CSMT",
          dateISO: "2026-12-25",
          quotaStore,
        })
      ).errorCode
    ).toBe("disabled");

    process.env.RAIL_PROVIDER_DISABLED = "false";
    delete process.env.RAIL_PROVIDER_API_KEY;
    expect(
      (
        await searchRailKitTrainsBetween({
          fromStnCode: "PUNE",
          toStnCode: "CSMT",
          dateISO: "2026-12-25",
          quotaStore,
        })
      ).errorCode
    ).toBe("not_configured");
  });

  it("keeps all 11 unverified RailKit endpoints honestly disabled and protects /api/rail/trains from anonymous quota drain", async () => {
    const unverified = RAILKIT_ENDPOINT_CAPABILITIES.filter(
      (e) => e.endpoint !== "trains_between"
    );
    expect(unverified).toHaveLength(11);
    expect(unverified.every((e) => !e.enabled && !e.verifiedSchema)).toBe(true);
    expect(callUnverifiedRailKitEndpoint("live_tracking").status).toBe(
      "unavailable"
    );
    expect(callUnverifiedRailKitEndpoint("fare_lookup").status).toBe(
      "unavailable"
    );
    expect(callUnverifiedRailKitEndpoint("seat_availability").status).toBe(
      "unavailable"
    );

    // Anonymous caller cannot trigger live RailKit quota consumption
    const anonReq = new NextRequest(
      "https://tripreflow.vedantai.me/api/rail/trains?from=PUNE&to=CSMT&date=2026-12-25&trigger=user"
    );
    const anonRes = await railTrainsGet(anonReq);
    expect(anonRes.status).toBe(401);

    // Status endpoint exposes ONLY non-sensitive metadata (never the API key)
    const statusReq = new NextRequest(
      "https://tripreflow.vedantai.me/api/rail/trains?status=true"
    );
    const statusRes = await railTrainsGet(statusReq);
    expect(statusRes.status).toBe(200);
    const statusText = await statusRes.text();
    expect(statusText).not.toContain(FAKE_RAPIDAPI_KEY);
    expect(statusText).toContain("trains_between");
  });
});
