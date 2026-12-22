import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { getServerDynamoConfig } from "@/lib/aws/config";
import type { DocumentClientLike } from "@/lib/db/dynamodb-repository";

export const DEFAULT_RAIL_MONTHLY_LIMIT = 50;
const RAIL_CACHE_TTL_SECONDS = 24 * 60 * 60; // 24 hours for static schedule lookups
const RAIL_PROVIDER_PK = "PROVIDER#RAILKIT";

export interface RailQuotaSnapshot {
  monthKey: string;
  usedCount: number;
  monthlyLimit: number;
  remainingCount: number;
  quotaBackend: "dynamodb" | "memory_dev";
}

export interface RailQuotaReserveResult {
  allowed: boolean;
  snapshot: RailQuotaSnapshot;
  reason?: string;
}

export interface RailCachedScheduleEntry<T = unknown> {
  payload: T;
  fetchedAtISO: string;
  ttlEpochSeconds: number;
  cacheBackend: "dynamodb" | "memory_dev";
}

let cachedDocClient: DynamoDBDocumentClient | null = null;

// In-process dev fallback ONLY used when DynamoDB is unconfigured (never resets quota in production DynamoDB)
const memoryQuotaCounters = new Map<string, number>();
const memoryScheduleCache = new Map<
  string,
  { entry: RailCachedScheduleEntry; expiresAtMs: number }
>();

export function resetMemoryRailKitState(): void {
  memoryQuotaCounters.clear();
  memoryScheduleCache.clear();
}

export function getRailKitMonthlyLimit(): number {
  const raw = process.env.RAIL_PROVIDER_MONTHLY_LIMIT?.trim();
  if (!raw) return DEFAULT_RAIL_MONTHLY_LIMIT;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 0) return DEFAULT_RAIL_MONTHLY_LIMIT;
  return Math.min(100_000, parsed);
}

/**
 * Computes current month key in IST (`Asia/Kolkata`) as `YYYY-MM`.
 */
export function getCurrentIstMonthKey(now = new Date()): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
  });
  const parts = formatter.formatToParts(now);
  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  return `${year}-${month}`;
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

export interface RailKitQuotaStoreOptions {
  docClient?: DocumentClientLike;
  tableName?: string;
  monthKey?: string;
  monthlyLimit?: number;
}

function resolveStoreTarget(options?: RailKitQuotaStoreOptions): {
  docClient: DocumentClientLike;
  tableName: string;
} | null {
  if (options?.docClient && options?.tableName) {
    return { docClient: options.docClient, tableName: options.tableName };
  }
  return resolveDynamoClient();
}

export async function getRailKitQuotaStatus(
  options?: RailKitQuotaStoreOptions
): Promise<RailQuotaSnapshot> {
  const monthKey = options?.monthKey ?? getCurrentIstMonthKey();
  const monthlyLimit = options?.monthlyLimit ?? getRailKitMonthlyLimit();
  const target = resolveStoreTarget(options);

  if (target) {
    try {
      const res = await target.docClient.send(
        new GetCommand({
          TableName: target.tableName,
          Key: {
            PK: RAIL_PROVIDER_PK,
            SK: `QUOTA#${monthKey}`,
          },
        })
      );
      const usedCount =
        typeof res.Item?.usedCount === "number" ? res.Item.usedCount : 0;
      return {
        monthKey,
        usedCount,
        monthlyLimit,
        remainingCount: Math.max(0, monthlyLimit - usedCount),
        quotaBackend: "dynamodb",
      };
    } catch {
      // Fail safely with read-only snapshot if DynamoDB cannot be reached
      return {
        monthKey,
        usedCount: monthlyLimit,
        monthlyLimit,
        remainingCount: 0,
        quotaBackend: "dynamodb",
      };
    }
  }

  const usedCount = memoryQuotaCounters.get(monthKey) ?? 0;
  return {
    monthKey,
    usedCount,
    monthlyLimit,
    remainingCount: Math.max(0, monthlyLimit - usedCount),
    quotaBackend: "memory_dev",
  };
}

/**
 * Atomically reserves 1 request unit from the monthly RailKit quota.
 * Uses DynamoDB ConditionalExpression (`attribute_not_exists(usedCount) OR usedCount < :limit`)
 * so concurrent requests across processes can NEVER exceed `RAIL_PROVIDER_MONTHLY_LIMIT`.
 */
export async function reserveRailKitQuotaUnit(
  options?: RailKitQuotaStoreOptions
): Promise<RailQuotaReserveResult> {
  const monthKey = options?.monthKey ?? getCurrentIstMonthKey();
  const monthlyLimit = options?.monthlyLimit ?? getRailKitMonthlyLimit();
  const target = resolveStoreTarget(options);

  if (monthlyLimit <= 0) {
    return {
      allowed: false,
      snapshot: {
        monthKey,
        usedCount: 0,
        monthlyLimit: 0,
        remainingCount: 0,
        quotaBackend: target ? "dynamodb" : "memory_dev",
      },
      reason:
        "RailKit monthly quota limit is set to 0 (external calls blocked).",
    };
  }

  if (target) {
    try {
      const res = await target.docClient.send(
        new UpdateCommand({
          TableName: target.tableName,
          Key: {
            PK: RAIL_PROVIDER_PK,
            SK: `QUOTA#${monthKey}`,
          },
          UpdateExpression:
            "SET usedCount = if_not_exists(usedCount, :zero) + :one, monthlyLimit = :limit, updatedAtISO = :now, entityType = :entityType",
          ConditionExpression:
            "attribute_not_exists(usedCount) OR usedCount < :limit",
          ExpressionAttributeValues: {
            ":zero": 0,
            ":one": 1,
            ":limit": monthlyLimit,
            ":now": new Date().toISOString(),
            ":entityType": "PROVIDER_QUOTA",
          },
          ReturnValues: "ALL_NEW",
        })
      );
      const usedCount =
        typeof res.Attributes?.usedCount === "number"
          ? res.Attributes.usedCount
          : 1;
      return {
        allowed: true,
        snapshot: {
          monthKey,
          usedCount,
          monthlyLimit,
          remainingCount: Math.max(0, monthlyLimit - usedCount),
          quotaBackend: "dynamodb",
        },
      };
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      if (name === "ConditionalCheckFailedException") {
        const snapshot = await getRailKitQuotaStatus(options);
        return {
          allowed: false,
          snapshot,
          reason: `RailKit monthly quota exhausted (${snapshot.usedCount}/${monthlyLimit} requests used for ${monthKey}).`,
        };
      }
      // Fail closed on unexpected DynamoDB error so we never burn unmonitored quota
      return {
        allowed: false,
        snapshot: {
          monthKey,
          usedCount: monthlyLimit,
          monthlyLimit,
          remainingCount: 0,
          quotaBackend: "dynamodb",
        },
        reason:
          "Unable to verify persistent RailKit quota counter in DynamoDB; blocking live upstream request.",
      };
    }
  }

  // Atomic synchronous check-and-increment in single-threaded Node.js dev fallback
  const current = memoryQuotaCounters.get(monthKey) ?? 0;
  if (current >= monthlyLimit) {
    return {
      allowed: false,
      snapshot: {
        monthKey,
        usedCount: current,
        monthlyLimit,
        remainingCount: 0,
        quotaBackend: "memory_dev",
      },
      reason: `RailKit monthly quota exhausted (${current}/${monthlyLimit} requests used for ${monthKey}).`,
    };
  }

  const next = current + 1;
  memoryQuotaCounters.set(monthKey, next);
  return {
    allowed: true,
    snapshot: {
      monthKey,
      usedCount: next,
      monthlyLimit,
      remainingCount: Math.max(0, monthlyLimit - next),
      quotaBackend: "memory_dev",
    },
  };
}

export function buildRailScheduleCacheKey(
  fromStnCode: string,
  toStnCode: string,
  dateDDMMYYYY: string
): string {
  return `CACHE#BETWEEN#${fromStnCode.toUpperCase()}#${toStnCode.toUpperCase()}#${dateDDMMYYYY}`;
}

export async function readCachedRailSchedule<T>(
  cacheKey: string,
  options?: RailKitQuotaStoreOptions
): Promise<RailCachedScheduleEntry<T> | null> {
  const nowMs = Date.now();
  const nowEpoch = Math.floor(nowMs / 1000);

  const mem = memoryScheduleCache.get(cacheKey);
  if (mem && mem.expiresAtMs > nowMs) {
    return mem.entry as RailCachedScheduleEntry<T>;
  }

  const target = resolveStoreTarget(options);
  if (!target) return null;

  try {
    const res = await target.docClient.send(
      new GetCommand({
        TableName: target.tableName,
        Key: {
          PK: RAIL_PROVIDER_PK,
          SK: cacheKey,
        },
      })
    );
    const item = res.Item;
    if (!item || typeof item.ttlEpochSeconds !== "number") return null;
    if (item.ttlEpochSeconds <= nowEpoch) return null;

    const entry: RailCachedScheduleEntry<T> = {
      payload: item.payload as T,
      fetchedAtISO: String(item.fetchedAtISO ?? new Date().toISOString()),
      ttlEpochSeconds: item.ttlEpochSeconds,
      cacheBackend: "dynamodb",
    };
    memoryScheduleCache.set(cacheKey, {
      entry,
      expiresAtMs: item.ttlEpochSeconds * 1000,
    });
    return entry;
  } catch {
    return null;
  }
}

export async function writeCachedRailSchedule<T>(
  cacheKey: string,
  payload: T,
  options?: RailKitQuotaStoreOptions
): Promise<void> {
  const nowMs = Date.now();
  const fetchedAtISO = new Date(nowMs).toISOString();
  const ttlEpochSeconds = Math.floor(nowMs / 1000) + RAIL_CACHE_TTL_SECONDS;
  const target = resolveStoreTarget(options);

  const entry: RailCachedScheduleEntry<T> = {
    payload,
    fetchedAtISO,
    ttlEpochSeconds,
    cacheBackend: target ? "dynamodb" : "memory_dev",
  };
  memoryScheduleCache.set(cacheKey, {
    entry,
    expiresAtMs: nowMs + RAIL_CACHE_TTL_SECONDS * 1000,
  });

  if (!target) return;
  try {
    await target.docClient.send(
      new PutCommand({
        TableName: target.tableName,
        Item: {
          PK: RAIL_PROVIDER_PK,
          SK: cacheKey,
          entityType: "PROVIDER_SCHEDULE_CACHE",
          payload,
          fetchedAtISO,
          ttlEpochSeconds,
        },
      })
    );
  } catch {
    // Cache write failures never break valid returned schedules
  }
}
