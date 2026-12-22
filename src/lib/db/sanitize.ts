/**
 * Strips internal DynamoDB single-table partition/sort keys and ownership metadata
 * before returning any account record over HTTP JSON to frontend clients.
 */

const INTERNAL_DB_KEYS = new Set<string>([
  "PK",
  "SK",
  "GSI1PK",
  "GSI1SK",
  "ownerSub",
  "entityType",
  "ttlEpochSeconds",
]);

export type PublicAccountRecord<T> = Omit<
  T,
  "PK" | "SK" | "GSI1PK" | "GSI1SK" | "ownerSub" | "entityType" | "ttlEpochSeconds"
>;

export function stripInternalDbKeys<T extends object>(
  record: T
): PublicAccountRecord<T> {
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    if (!INTERNAL_DB_KEYS.has(key)) {
      clean[key] = value;
    }
  }
  return clean as PublicAccountRecord<T>;
}

export function stripInternalDbKeysList<T extends object>(
  records: T[]
): PublicAccountRecord<T>[] {
  return records.map((item) => stripInternalDbKeys(item));
}
