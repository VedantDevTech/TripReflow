import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { getServerDynamoConfig } from "@/lib/aws/config";
import type { DocumentClientLike } from "@/lib/db/dynamodb-repository";
import { getCurrentIstMonthKey } from "@/lib/providers/railkit-quota";

export const DEFAULT_FLIGHT_MONTHLY_LIMIT = 250;
export const DEFAULT_FLIGHT_CACHE_TTL_SECONDS = 6 * 60 * 60; // 6 hours (balances fare freshness & 250/mo quota)
const FLIGHT_PROVIDER_PK = "PROVIDER#SERPAPI_FLIGHTS";

export interface FlightQuotaSnapshot {
  monthKey: string;
  usedInAppCount: number;
  externalUsedOffset: number;
  effectiveUsedCount: number;
  monthlyLimit: number;
  remainingCount: number;
  quotaBackend: "dynamodb" | "memory_dev";
}

export interface FlightQuotaReserveResult {
  allowed: boolean;
  snapshot: FlightQuotaSnapshot;
  reason?: string;
}

export interface FlightCachedSearchEntry<T = unknown> {
  payload: T;
  fetchedAtISO: string;
  ttlEpochSeconds: number;
  cacheBackend: "dynamodb" | "memory_dev";
}

export interface FlightQuotaStoreOptions {
  docClient?: DocumentClientLike;
  tableName?: string;
  monthKey?: string;
  monthlyLimit?: number;
  externalUsedOffset?: number;
  cacheTtlSeconds?: number;
}

let cachedDocClient: DynamoDBDocumentClient | null = null;

// In-process dev fallback ONLY when DynamoDB is unconfigured
const memoryQuotaCounters = new Map<string, number>();
const memoryFlightCache = new Map<
  string,
  { entry: FlightCachedSearchEntry; expiresAtMs: number }
>();

export function resetMemoryFlightProviderState(): void {
  memoryQuotaCounters.clear();
  memoryFlightCache.clear();
}

export function getFlightMonthlyLimit(): number {
  const raw = process.env.FLIGHT_PROVIDER_MONTHLY_LIMIT?.trim();
  if (!raw) return DEFAULT_FLIGHT_MONTHLY_LIMIT;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return DEFAULT_FLIGHT_MONTHLY_LIMIT;
  }
  return Math.min(100_000, parsed);
}

/**
 * Accounts for SerpApi searches executed outside TripReflow (e.g., manual EC2 verification probes)
 * so the application never assumes the full 250-search free quota remains available.
 */
export function getFlightExternalUsedOffset(): number {
  const raw = process.env.FLIGHT_PROVIDER_EXTERNAL_USED_OFFSET?.trim();
  if (!raw) return 0;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return parsed;
}

function resolveDynamoClient(): {
  docClient: DocumentClientLike;
  tableName: string;
} | null {
  const config = getServerDynamoConfig();
  if (!config.isReady || !config.mainTableName) return null;

  if (!cachedDocClient) {
    const raw = new DynamoDBClient({
      region: config.region,
      ...(config.endpoint ? { endpoint: config.endpoint } : {}),
    });
    cachedDocClient = DynamoDBDocumentClient.from(raw, {
      marshallOptions: { removeUndefinedValues: true },
    });
  }
  return { docClient: cachedDocClient, tableName: config.mainTableName };
}

function resolveStoreTarget(options?: FlightQuotaStoreOptions): {
  docClient: DocumentClientLike;
  tableName: string;
} | null {
  if (options?.docClient && options?.tableName) {
    return { docClient: options.docClient, tableName: options.tableName };
  }
  return resolveDynamoClient();
}

function buildSnapshot(params: {
  monthKey: string;
  usedInAppCount: number;
  externalUsedOffset: number;
  monthlyLimit: number;
  quotaBackend: "dynamodb" | "memory_dev";
}): FlightQuotaSnapshot {
  const effectiveUsedCount = params.usedInAppCount + params.externalUsedOffset;
  return {
    monthKey: params.monthKey,
    usedInAppCount: params.usedInAppCount,
    externalUsedOffset: params.externalUsedOffset,
    effectiveUsedCount,
    monthlyLimit: params.monthlyLimit,
    remainingCount: Math.max(0, params.monthlyLimit - effectiveUsedCount),
    quotaBackend: params.quotaBackend,
  };
}

export async function getFlightQuotaStatus(
  options?: FlightQuotaStoreOptions
): Promise<FlightQuotaSnapshot> {
  const monthKey = options?.monthKey ?? getCurrentIstMonthKey();
  const monthlyLimit = options?.monthlyLimit ?? getFlightMonthlyLimit();
  const externalUsedOffset =
    options?.externalUsedOffset ?? getFlightExternalUsedOffset();
  const target = resolveStoreTarget(options);

  if (target) {
    try {
      const res = await target.docClient.send(
        new GetCommand({
          TableName: target.tableName,
          Key: {
            PK: FLIGHT_PROVIDER_PK,
            SK: `QUOTA#${monthKey}`,
          },
        })
      );
      const usedInAppCount =
        typeof res.Item?.usedCount === "number" ? res.Item.usedCount : 0;
      return buildSnapshot({
        monthKey,
        usedInAppCount,
        externalUsedOffset,
        monthlyLimit,
        quotaBackend: "dynamodb",
      });
    } catch {
      return buildSnapshot({
        monthKey,
        usedInAppCount: monthlyLimit,
        externalUsedOffset,
        monthlyLimit,
        quotaBackend: "dynamodb",
      });
    }
  }

  return buildSnapshot({
    monthKey,
    usedInAppCount: memoryQuotaCounters.get(monthKey) ?? 0,
    externalUsedOffset,
    monthlyLimit,
    quotaBackend: "memory_dev",
  });
}

/**
 * Atomically reserves 1 SerpApi search credit against the separate `PROVIDER#SERPAPI_FLIGHTS`
 * DynamoDB partition, strictly deducting `externalUsedOffset` from the allowed in-app ceiling.
 */
export async function reserveFlightQuotaUnit(
  options?: FlightQuotaStoreOptions
): Promise<FlightQuotaReserveResult> {
  const monthKey = options?.monthKey ?? getCurrentIstMonthKey();
  const monthlyLimit = options?.monthlyLimit ?? getFlightMonthlyLimit();
  const externalUsedOffset =
    options?.externalUsedOffset ?? getFlightExternalUsedOffset();
  const inAppLimit = Math.max(0, monthlyLimit - externalUsedOffset);
  const target = resolveStoreTarget(options);

  if (inAppLimit <= 0) {
    return {
      allowed: false,
      snapshot: buildSnapshot({
        monthKey,
        usedInAppCount: 0,
        externalUsedOffset,
        monthlyLimit,
        quotaBackend: target ? "dynamodb" : "memory_dev",
      }),
      reason: `SerpApi flight quota unavailable (${externalUsedOffset}/${monthlyLimit} already reserved externally for ${monthKey}).`,
    };
  }

  if (target) {
    try {
      const res = await target.docClient.send(
        new UpdateCommand({
          TableName: target.tableName,
          Key: {
            PK: FLIGHT_PROVIDER_PK,
            SK: `QUOTA#${monthKey}`,
          },
          UpdateExpression:
            "SET usedCount = if_not_exists(usedCount, :zero) + :one, monthlyLimit = :monthlyLimit, externalUsedOffset = :offset, updatedAtISO = :now, entityType = :entityType",
          ConditionExpression:
            "attribute_not_exists(usedCount) OR usedCount < :inAppLimit",
          ExpressionAttributeValues: {
            ":zero": 0,
            ":one": 1,
            ":inAppLimit": inAppLimit,
            ":monthlyLimit": monthlyLimit,
            ":offset": externalUsedOffset,
            ":now": new Date().toISOString(),
            ":entityType": "PROVIDER_QUOTA",
          },
          ReturnValues: "ALL_NEW",
        })
      );
      const usedInAppCount =
        typeof res.Attributes?.usedCount === "number"
          ? res.Attributes.usedCount
          : 1;
      return {
        allowed: true,
        snapshot: buildSnapshot({
          monthKey,
          usedInAppCount,
          externalUsedOffset,
          monthlyLimit,
          quotaBackend: "dynamodb",
        }),
      };
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      if (name === "ConditionalCheckFailedException") {
        const snapshot = await getFlightQuotaStatus(options);
        return {
          allowed: false,
          snapshot,
          reason: `SerpApi monthly flight quota exhausted (${snapshot.effectiveUsedCount}/${monthlyLimit} used for ${monthKey}).`,
        };
      }
      return {
        allowed: false,
        snapshot: buildSnapshot({
          monthKey,
          usedInAppCount: inAppLimit,
          externalUsedOffset,
          monthlyLimit,
          quotaBackend: "dynamodb",
        }),
        reason:
          "Unable to verify persistent SerpApi quota counter in DynamoDB; blocking live credit usage.",
      };
    }
  }

  const current = memoryQuotaCounters.get(monthKey) ?? 0;
  if (current >= inAppLimit) {
    return {
      allowed: false,
      snapshot: buildSnapshot({
        monthKey,
        usedInAppCount: current,
        externalUsedOffset,
        monthlyLimit,
        quotaBackend: "memory_dev",
      }),
      reason: `SerpApi monthly flight quota exhausted (${current + externalUsedOffset}/${monthlyLimit} used for ${monthKey}).`,
    };
  }

  const next = current + 1;
  memoryQuotaCounters.set(monthKey, next);
  return {
    allowed: true,
    snapshot: buildSnapshot({
      monthKey,
      usedInAppCount: next,
      externalUsedOffset,
      monthlyLimit,
      quotaBackend: "memory_dev",
    }),
  };
}

/**
 * Passenger, date, route, and cabin-class aware cache key so differing fares never collide.
 */
export function buildFlightSearchCacheKey(params: {
  departureId: string;
  arrivalId: string;
  outboundDateISO: string;
  adults: number;
  travelClass: number;
}): string {
  return `CACHE#FLIGHT#${params.departureId.toUpperCase()}#${params.arrivalId.toUpperCase()}#${params.outboundDateISO}#ADT${params.adults}#CLS${params.travelClass}`;
}

export async function readCachedFlightSearch<T>(
  cacheKey: string,
  options?: FlightQuotaStoreOptions
): Promise<FlightCachedSearchEntry<T> | null> {
  const nowMs = Date.now();
  const nowEpoch = Math.floor(nowMs / 1000);

  const mem = memoryFlightCache.get(cacheKey);
  if (mem) {
    if (mem.expiresAtMs > nowMs) {
      return mem.entry as FlightCachedSearchEntry<T>;
    }
    memoryFlightCache.delete(cacheKey);
  }

  const target = resolveStoreTarget(options);
  if (!target) return null;

  try {
    const res = await target.docClient.send(
      new GetCommand({
        TableName: target.tableName,
        Key: {
          PK: FLIGHT_PROVIDER_PK,
          SK: cacheKey,
        },
      })
    );
    const item = res.Item;
    if (!item || typeof item.ttlEpochSeconds !== "number") return null;
    if (item.ttlEpochSeconds <= nowEpoch) return null;

    const entry: FlightCachedSearchEntry<T> = {
      payload: item.payload as T,
      fetchedAtISO: String(item.fetchedAtISO ?? new Date().toISOString()),
      ttlEpochSeconds: item.ttlEpochSeconds,
      cacheBackend: "dynamodb",
    };
    memoryFlightCache.set(cacheKey, {
      entry,
      expiresAtMs: item.ttlEpochSeconds * 1000,
    });
    return entry;
  } catch {
    return null;
  }
}

export async function writeCachedFlightSearch<T>(
  cacheKey: string,
  payload: T,
  options?: FlightQuotaStoreOptions
): Promise<void> {
  const ttlSeconds =
    options?.cacheTtlSeconds ?? DEFAULT_FLIGHT_CACHE_TTL_SECONDS;
  const nowMs = Date.now();
  const fetchedAtISO = new Date(nowMs).toISOString();
  const ttlEpochSeconds = Math.floor(nowMs / 1000) + ttlSeconds;
  const target = resolveStoreTarget(options);

  const entry: FlightCachedSearchEntry<T> = {
    payload,
    fetchedAtISO,
    ttlEpochSeconds,
    cacheBackend: target ? "dynamodb" : "memory_dev",
  };
  memoryFlightCache.set(cacheKey, {
    entry,
    expiresAtMs: nowMs + ttlSeconds * 1000,
  });

  if (!target) return;
  try {
    await target.docClient.send(
      new PutCommand({
        TableName: target.tableName,
        Item: {
          PK: FLIGHT_PROVIDER_PK,
          SK: cacheKey,
          entityType: "PROVIDER_FLIGHT_CACHE",
          payload,
          fetchedAtISO,
          ttlEpochSeconds,
        },
      })
    );
  } catch {
    // Non-fatal cache write failure
  }
}
