import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { getServerDynamoConfig } from "@/lib/aws/config";
import type { DocumentClientLike } from "@/lib/db/dynamodb-repository";

export const DEFAULT_FLIGHT_TRACKING_CREDIT_LIMIT = 30;
export const DEFAULT_FLIGHT_TRACKING_TRIAL_END = "2026-12-29";
export const DEFAULT_FLIGHT_TRACKING_CACHE_TTL_SECONDS = 10 * 60; // 10 minutes
const TRACKING_PROVIDER_PK = "PROVIDER#FLIGHTAPI_TRACKING";
const TRIAL_QUOTA_SK = "TRIAL_QUOTA";

export interface FlightTrackingQuotaSnapshot {
  usedInAppCount: number;
  externalUsedOffset: number;
  effectiveUsedCount: number;
  creditLimit: number;
  remainingCount: number;
  trialEndDateISO: string;
  trialExpired: boolean;
  quotaBackend: "dynamodb" | "memory_dev";
}

export interface FlightTrackingQuotaReserveResult {
  allowed: boolean;
  snapshot: FlightTrackingQuotaSnapshot;
  reason?: string;
}

export interface FlightTrackingCachedEntry<T = unknown> {
  payload: T;
  fetchedAtISO: string;
  ttlEpochSeconds: number;
  cacheBackend: "dynamodb" | "memory_dev";
}

export interface FlightTrackingQuotaStoreOptions {
  docClient?: DocumentClientLike;
  tableName?: string;
  creditLimit?: number;
  externalUsedOffset?: number;
  trialEndDateISO?: string;
  cacheTtlSeconds?: number;
  now?: Date;
}

let cachedDocClient: DynamoDBDocumentClient | null = null;
const memoryUsedCounts = new Map<string, number>();
const memoryTrackingCache = new Map<
  string,
  { entry: FlightTrackingCachedEntry; expiresAtMs: number }
>();

export function resetMemoryFlightTrackingState(): void {
  memoryUsedCounts.clear();
  memoryTrackingCache.clear();
}

export function getFlightTrackingCreditLimit(): number {
  const raw = process.env.FLIGHT_TRACKING_CREDIT_LIMIT?.trim();
  if (!raw) return DEFAULT_FLIGHT_TRACKING_CREDIT_LIMIT;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return DEFAULT_FLIGHT_TRACKING_CREDIT_LIMIT;
  }
  return Math.min(100_000, parsed);
}

export function getFlightTrackingExternalUsedOffset(): number {
  const raw = process.env.FLIGHT_TRACKING_EXTERNAL_USED_OFFSET?.trim();
  if (!raw) return 0;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return parsed;
}

export function getFlightTrackingTrialEndDateISO(): string {
  const raw = process.env.FLIGHT_TRACKING_TRIAL_END?.trim();
  if (raw && /^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  return DEFAULT_FLIGHT_TRACKING_TRIAL_END;
}

export function getCurrentIstDateISO(now = new Date()): string {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = fmt.formatToParts(now);
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

export function isFlightTrackingTrialExpired(
  trialEndDateISO?: string,
  now = new Date()
): boolean {
  const end = trialEndDateISO ?? getFlightTrackingTrialEndDateISO();
  return getCurrentIstDateISO(now) > end;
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

function resolveStoreTarget(options?: FlightTrackingQuotaStoreOptions): {
  docClient: DocumentClientLike;
  tableName: string;
} | null {
  if (options?.docClient && options?.tableName) {
    return { docClient: options.docClient, tableName: options.tableName };
  }
  return resolveDynamoClient();
}

function buildSnapshot(params: {
  usedInAppCount: number;
  externalUsedOffset: number;
  creditLimit: number;
  trialEndDateISO: string;
  trialExpired: boolean;
  quotaBackend: "dynamodb" | "memory_dev";
}): FlightTrackingQuotaSnapshot {
  const effectiveUsedCount = params.usedInAppCount + params.externalUsedOffset;
  return {
    usedInAppCount: params.usedInAppCount,
    externalUsedOffset: params.externalUsedOffset,
    effectiveUsedCount,
    creditLimit: params.creditLimit,
    remainingCount: Math.max(0, params.creditLimit - effectiveUsedCount),
    trialEndDateISO: params.trialEndDateISO,
    trialExpired: params.trialExpired,
    quotaBackend: params.quotaBackend,
  };
}

export async function getFlightTrackingQuotaStatus(
  options?: FlightTrackingQuotaStoreOptions
): Promise<FlightTrackingQuotaSnapshot> {
  const creditLimit = options?.creditLimit ?? getFlightTrackingCreditLimit();
  const externalUsedOffset =
    options?.externalUsedOffset ?? getFlightTrackingExternalUsedOffset();
  const trialEndDateISO =
    options?.trialEndDateISO ?? getFlightTrackingTrialEndDateISO();
  const trialExpired = isFlightTrackingTrialExpired(
    trialEndDateISO,
    options?.now
  );
  const target = resolveStoreTarget(options);

  if (target) {
    try {
      const res = await target.docClient.send(
        new GetCommand({
          TableName: target.tableName,
          Key: { PK: TRACKING_PROVIDER_PK, SK: TRIAL_QUOTA_SK },
        })
      );
      const usedInAppCount =
        typeof res.Item?.usedCount === "number" ? res.Item.usedCount : 0;
      return buildSnapshot({
        usedInAppCount,
        externalUsedOffset,
        creditLimit,
        trialEndDateISO,
        trialExpired,
        quotaBackend: "dynamodb",
      });
    } catch {
      return buildSnapshot({
        usedInAppCount: creditLimit,
        externalUsedOffset,
        creditLimit,
        trialEndDateISO,
        trialExpired,
        quotaBackend: "dynamodb",
      });
    }
  }

  return buildSnapshot({
    usedInAppCount: memoryUsedCounts.get(TRIAL_QUOTA_SK) ?? 0,
    externalUsedOffset,
    creditLimit,
    trialEndDateISO,
    trialExpired,
    quotaBackend: "memory_dev",
  });
}

/**
 * Atomically reserves 1 FlightAPI trial credit on `PROVIDER#FLIGHTAPI_TRACKING`.
 * Strictly enforces both `trialEndDateISO` expiry and `creditLimit - externalUsedOffset`.
 */
export async function reserveFlightTrackingCredit(
  options?: FlightTrackingQuotaStoreOptions
): Promise<FlightTrackingQuotaReserveResult> {
  const creditLimit = options?.creditLimit ?? getFlightTrackingCreditLimit();
  const externalUsedOffset =
    options?.externalUsedOffset ?? getFlightTrackingExternalUsedOffset();
  const trialEndDateISO =
    options?.trialEndDateISO ?? getFlightTrackingTrialEndDateISO();
  const trialExpired = isFlightTrackingTrialExpired(
    trialEndDateISO,
    options?.now
  );
  const inAppLimit = Math.max(0, creditLimit - externalUsedOffset);
  const target = resolveStoreTarget(options);

  if (trialExpired) {
    const snap = await getFlightTrackingQuotaStatus(options);
    return {
      allowed: false,
      snapshot: snap,
      reason: `FlightAPI trial expired on ${trialEndDateISO}. Live tracking is disabled until reconfigured.`,
    };
  }

  if (inAppLimit <= 0) {
    return {
      allowed: false,
      snapshot: buildSnapshot({
        usedInAppCount: 0,
        externalUsedOffset,
        creditLimit,
        trialEndDateISO,
        trialExpired: false,
        quotaBackend: target ? "dynamodb" : "memory_dev",
      }),
      reason: `FlightAPI trial credits exhausted (${externalUsedOffset}/${creditLimit} reserved externally).`,
    };
  }

  if (target) {
    try {
      const res = await target.docClient.send(
        new UpdateCommand({
          TableName: target.tableName,
          Key: { PK: TRACKING_PROVIDER_PK, SK: TRIAL_QUOTA_SK },
          UpdateExpression:
            "SET usedCount = if_not_exists(usedCount, :zero) + :one, creditLimit = :creditLimit, externalUsedOffset = :offset, trialEndDateISO = :trialEnd, updatedAtISO = :now, entityType = :entityType",
          ConditionExpression:
            "attribute_not_exists(usedCount) OR usedCount < :inAppLimit",
          ExpressionAttributeValues: {
            ":zero": 0,
            ":one": 1,
            ":inAppLimit": inAppLimit,
            ":creditLimit": creditLimit,
            ":offset": externalUsedOffset,
            ":trialEnd": trialEndDateISO,
            ":now": new Date().toISOString(),
            ":entityType": "PROVIDER_TRIAL_QUOTA",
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
          usedInAppCount,
          externalUsedOffset,
          creditLimit,
          trialEndDateISO,
          trialExpired: false,
          quotaBackend: "dynamodb",
        }),
      };
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      if (name === "ConditionalCheckFailedException") {
        const snap = await getFlightTrackingQuotaStatus(options);
        return {
          allowed: false,
          snapshot: snap,
          reason: `FlightAPI trial credit limit exhausted (${snap.effectiveUsedCount}/${creditLimit} used).`,
        };
      }
      return {
        allowed: false,
        snapshot: buildSnapshot({
          usedInAppCount: inAppLimit,
          externalUsedOffset,
          creditLimit,
          trialEndDateISO,
          trialExpired: false,
          quotaBackend: "dynamodb",
        }),
        reason:
          "Unable to verify persistent FlightAPI credit counter in DynamoDB; blocking live credit usage.",
      };
    }
  }

  const current = memoryUsedCounts.get(TRIAL_QUOTA_SK) ?? 0;
  if (current >= inAppLimit) {
    return {
      allowed: false,
      snapshot: buildSnapshot({
        usedInAppCount: current,
        externalUsedOffset,
        creditLimit,
        trialEndDateISO,
        trialExpired: false,
        quotaBackend: "memory_dev",
      }),
      reason: `FlightAPI trial credit limit exhausted (${current + externalUsedOffset}/${creditLimit} used).`,
    };
  }

  const next = current + 1;
  memoryUsedCounts.set(TRIAL_QUOTA_SK, next);
  return {
    allowed: true,
    snapshot: buildSnapshot({
      usedInAppCount: next,
      externalUsedOffset,
      creditLimit,
      trialEndDateISO,
      trialExpired: false,
      quotaBackend: "memory_dev",
    }),
  };
}

export function buildFlightTrackingCacheKey(params: {
  carrierCode: string;
  flightNumber: string;
  dateYYYYMMDD: string;
  departureAirportCode: string;
}): string {
  return `CACHE#TRACK#${params.carrierCode.toUpperCase()}#${params.flightNumber.toUpperCase()}#${params.dateYYYYMMDD}#${params.departureAirportCode.toUpperCase()}`;
}

export async function readCachedFlightTracking<T>(
  cacheKey: string,
  options?: FlightTrackingQuotaStoreOptions
): Promise<FlightTrackingCachedEntry<T> | null> {
  const nowMs = Date.now();
  const nowEpoch = Math.floor(nowMs / 1000);

  const mem = memoryTrackingCache.get(cacheKey);
  if (mem) {
    if (mem.expiresAtMs > nowMs) {
      return mem.entry as FlightTrackingCachedEntry<T>;
    }
    memoryTrackingCache.delete(cacheKey);
  }

  const target = resolveStoreTarget(options);
  if (!target) return null;

  try {
    const res = await target.docClient.send(
      new GetCommand({
        TableName: target.tableName,
        Key: { PK: TRACKING_PROVIDER_PK, SK: cacheKey },
      })
    );
    const item = res.Item;
    if (!item || typeof item.ttlEpochSeconds !== "number") return null;
    if (item.ttlEpochSeconds <= nowEpoch) return null;

    const entry: FlightTrackingCachedEntry<T> = {
      payload: item.payload as T,
      fetchedAtISO: String(item.fetchedAtISO ?? new Date().toISOString()),
      ttlEpochSeconds: item.ttlEpochSeconds,
      cacheBackend: "dynamodb",
    };
    memoryTrackingCache.set(cacheKey, {
      entry,
      expiresAtMs: item.ttlEpochSeconds * 1000,
    });
    return entry;
  } catch {
    return null;
  }
}

export async function writeCachedFlightTracking<T>(
  cacheKey: string,
  payload: T,
  options?: FlightTrackingQuotaStoreOptions
): Promise<void> {
  const ttlSeconds =
    options?.cacheTtlSeconds ?? DEFAULT_FLIGHT_TRACKING_CACHE_TTL_SECONDS;
  const nowMs = Date.now();
  const fetchedAtISO = new Date(nowMs).toISOString();
  const ttlEpochSeconds = Math.floor(nowMs / 1000) + ttlSeconds;
  const target = resolveStoreTarget(options);

  const entry: FlightTrackingCachedEntry<T> = {
    payload,
    fetchedAtISO,
    ttlEpochSeconds,
    cacheBackend: target ? "dynamodb" : "memory_dev",
  };
  memoryTrackingCache.set(cacheKey, {
    entry,
    expiresAtMs: nowMs + ttlSeconds * 1000,
  });

  if (!target) return;
  try {
    await target.docClient.send(
      new PutCommand({
        TableName: target.tableName,
        Item: {
          PK: TRACKING_PROVIDER_PK,
          SK: cacheKey,
          entityType: "PROVIDER_FLIGHT_TRACK_CACHE",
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
