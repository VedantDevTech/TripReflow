import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
} from "@aws-sdk/lib-dynamodb";
import { getServerAuthConfig, getServerDynamoConfig } from "@/lib/aws/config";
import {
  decryptWebCryptoPayload,
  encryptWebCryptoPayload,
  sha256HexEdge,
} from "@/lib/auth/edge-session";
import { isDynamoUnavailableError } from "@/lib/db/errors";

export type SessionVaultBackend = "dynamodb" | "encrypted_local_vault";

export interface VaultedCognitoTokens {
  ownerSub: string;
  cognitoUsername?: string;
  accessToken?: string;
  refreshToken?: string;
  expiresAtEpochSeconds: number;
}

interface StoredVaultRecord {
  ownerSub: string;
  revoked: boolean;
  expiresAtEpochSeconds: number;
  encryptedBundle?: string;
  updatedAtISO: string;
}

export type VaultLookupResult =
  | {
      status: "found";
      backend: SessionVaultBackend;
      tokens: VaultedCognitoTokens;
    }
  | {
      status: "revoked";
      backend: SessionVaultBackend;
    }
  | {
      status: "missing";
      backend: SessionVaultBackend;
    };

/**
 * Node.js global cache survives Next.js dev hot-reloads and shares across Route Handlers
 * and Server Components within the PM2 Node.js process (`instances: 1`, `fork`).
 */
const globalForVault = globalThis as unknown as {
  __tripreflowSessionVault?: Map<string, StoredVaultRecord>;
  __tripreflowVaultDynamoClient?: DynamoDBDocumentClient | null;
  __tripreflowVaultLastPruneMs?: number;
};

function getMemoryVault(): Map<string, StoredVaultRecord> {
  if (!globalForVault.__tripreflowSessionVault) {
    globalForVault.__tripreflowSessionVault = new Map<string, StoredVaultRecord>();
  }
  return globalForVault.__tripreflowSessionVault;
}

function getVaultDirectory(): string {
  const configured = process.env.SESSION_STORE_DIR?.trim();
  return configured || path.join(os.tmpdir(), "tripreflow-sessions");
}

function ensureVaultDirectory(): string | null {
  try {
    const dir = getVaultDirectory();
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    }
    return dir;
  } catch {
    return null;
  }
}

function getVaultFilePath(sidHash: string): string | null {
  if (!/^[a-f0-9]{64}$/.test(sidHash)) return null;
  const dir = ensureVaultDirectory();
  if (!dir) return null;
  return path.join(dir, `${sidHash}.json`);
}

function getVaultDynamoClient(): {
  docClient: DynamoDBDocumentClient;
  tableName: string;
} | null {
  const config = getServerDynamoConfig();
  if (!config.isReady || !config.mainTableName) return null;

  if (!globalForVault.__tripreflowVaultDynamoClient) {
    const raw = new DynamoDBClient({
      region: config.region,
      ...(config.endpoint ? { endpoint: config.endpoint } : {}),
    });
    globalForVault.__tripreflowVaultDynamoClient = DynamoDBDocumentClient.from(
      raw,
      { marshallOptions: { removeUndefinedValues: true } }
    );
  }

  return {
    docClient: globalForVault.__tripreflowVaultDynamoClient,
    tableName: config.mainTableName,
  };
}

function writeLocalVaultFile(sidHash: string, record: StoredVaultRecord): void {
  const filePath = getVaultFilePath(sidHash);
  if (!filePath) return;

  try {
    const tmpPath = `${filePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(record), {
      encoding: "utf8",
      mode: 0o600,
    });
    fs.renameSync(tmpPath, filePath);
  } catch {
    // Keep memory vault functional even if filesystem is read-only
  }
}

function readLocalVaultFile(sidHash: string): StoredVaultRecord | null {
  const filePath = getVaultFilePath(sidHash);
  if (!filePath) return null;

  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw) as StoredVaultRecord;
    if (
      !parsed ||
      typeof parsed.ownerSub !== "string" ||
      typeof parsed.expiresAtEpochSeconds !== "number"
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function deleteLocalVaultFile(sidHash: string): void {
  const filePath = getVaultFilePath(sidHash);
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Ignore cleanup errors
  }
}

function pruneExpiredLocalRecords(nowSeconds: number): void {
  const lastPrune = globalForVault.__tripreflowVaultLastPruneMs ?? 0;
  if (Date.now() - lastPrune < 10 * 60 * 1000) return;
  globalForVault.__tripreflowVaultLastPruneMs = Date.now();

  const mem = getMemoryVault();
  for (const [k, rec] of mem.entries()) {
    if (rec.expiresAtEpochSeconds <= nowSeconds) {
      mem.delete(k);
    }
  }

  try {
    const dir = getVaultDirectory();
    if (!fs.existsSync(dir)) return;
    for (const file of fs.readdirSync(dir)) {
      if (!file.endsWith(".json")) continue;
      const fullPath = path.join(dir, file);
      try {
        const parsed = JSON.parse(
          fs.readFileSync(fullPath, "utf8")
        ) as StoredVaultRecord;
        if (parsed.expiresAtEpochSeconds <= nowSeconds) {
          fs.unlinkSync(fullPath);
        }
      } catch {
        // Ignore corrupt/concurrent files
      }
    }
  } catch {
    // Ignore directory scan errors
  }
}

async function encryptTokenBundle(
  bundle: {
    ownerSub: string;
    cognitoUsername?: string;
    accessToken?: string;
    refreshToken?: string;
  },
  ttlSeconds: number
): Promise<{ encryptedBundle: string; expiresAtEpochSeconds: number }> {
  const authConfig = getServerAuthConfig();
  if (!authConfig.sessionSecret || authConfig.sessionSecret.length < 32) {
    throw new Error("AUTH_SESSION_SECRET must be at least 32 characters.");
  }

  const { token, expiresAtEpochSeconds } = await encryptWebCryptoPayload(
    {
      ownerSub: bundle.ownerSub,
      cognitoUsername: bundle.cognitoUsername,
      accessToken: bundle.accessToken,
      refreshToken: bundle.refreshToken,
    },
    authConfig.sessionSecret,
    ttlSeconds
  );

  return { encryptedBundle: token, expiresAtEpochSeconds };
}

async function decryptTokenBundle(
  encryptedBundle: string | undefined,
  expectedOwnerSub: string
): Promise<VaultedCognitoTokens | null> {
  if (!encryptedBundle) return null;
  const authConfig = getServerAuthConfig();
  if (!authConfig.sessionSecret || authConfig.sessionSecret.length < 32) {
    return null;
  }

  const parsed = await decryptWebCryptoPayload(
    encryptedBundle,
    authConfig.sessionSecret
  );
  if (!parsed || parsed.ownerSub !== expectedOwnerSub) {
    return null;
  }

  return {
    ownerSub: expectedOwnerSub,
    cognitoUsername:
      typeof parsed.cognitoUsername === "string"
        ? parsed.cognitoUsername
        : undefined,
    accessToken:
      typeof parsed.accessToken === "string" ? parsed.accessToken : undefined,
    refreshToken:
      typeof parsed.refreshToken === "string" ? parsed.refreshToken : undefined,
    expiresAtEpochSeconds:
      typeof parsed.exp === "number" ? parsed.exp : Math.floor(Date.now() / 1000),
  };
}

/**
 * Encrypts and stores Cognito access/refresh tokens strictly server-side keyed by `SHA-256(sid)`.
 * Prefers Amazon DynamoDB when configured and falls back cleanly to an encrypted local
 * server-only vault (`0o600` file + memory) when DynamoDB is unavailable.
 */
export async function storeSessionTokens(params: {
  sid: string;
  ownerSub: string;
  cognitoUsername?: string;
  accessToken?: string;
  refreshToken?: string;
  ttlSeconds: number;
}): Promise<{ backend: SessionVaultBackend; stored: boolean }> {
  const sidHash = await sha256HexEdge(params.sid);
  const nowSeconds = Math.floor(Date.now() / 1000);
  pruneExpiredLocalRecords(nowSeconds);

  const hasTokens = Boolean(params.accessToken || params.refreshToken);
  if (!hasTokens) {
    return {
      backend: getVaultDynamoClient() ? "dynamodb" : "encrypted_local_vault",
      stored: false,
    };
  }

  const { encryptedBundle, expiresAtEpochSeconds } = await encryptTokenBundle(
    {
      ownerSub: params.ownerSub,
      cognitoUsername: params.cognitoUsername,
      accessToken: params.accessToken,
      refreshToken: params.refreshToken,
    },
    params.ttlSeconds
  );

  const record: StoredVaultRecord = {
    ownerSub: params.ownerSub,
    revoked: false,
    expiresAtEpochSeconds,
    encryptedBundle,
    updatedAtISO: new Date().toISOString(),
  };

  const dynamo = getVaultDynamoClient();
  if (dynamo) {
    try {
      await dynamo.docClient.send(
        new PutCommand({
          TableName: dynamo.tableName,
          Item: {
            PK: `SESSION#${sidHash}`,
            SK: "TOKENS",
            entityType: "SESSION_TOKENS",
            ttlEpochSeconds: expiresAtEpochSeconds,
            ...record,
          },
        })
      );
      getMemoryVault().set(sidHash, record);
      return { backend: "dynamodb", stored: true };
    } catch (err) {
      if (!isDynamoUnavailableError(err)) {
        throw err;
      }
    }
  }

  getMemoryVault().set(sidHash, record);
  writeLocalVaultFile(sidHash, record);
  return { backend: "encrypted_local_vault", stored: true };
}

/**
 * Retrieves and decrypts server-side Cognito tokens for an opaque session ID,
 * enforcing strict `ownerSub` isolation and revocation checks.
 */
export async function getSessionTokens(params: {
  sid: string;
  ownerSub: string;
}): Promise<VaultLookupResult> {
  const sidHash = await sha256HexEdge(params.sid);
  const nowSeconds = Math.floor(Date.now() / 1000);

  let record: StoredVaultRecord | undefined = getMemoryVault().get(sidHash);
  let backend: SessionVaultBackend = "encrypted_local_vault";

  const dynamo = getVaultDynamoClient();
  if (dynamo) {
    backend = "dynamodb";
    try {
      const res = await dynamo.docClient.send(
        new GetCommand({
          TableName: dynamo.tableName,
          Key: {
            PK: `SESSION#${sidHash}`,
            SK: "TOKENS",
          },
        })
      );
      if (res.Item) {
        record = res.Item as StoredVaultRecord;
        getMemoryVault().set(sidHash, record);
      }
    } catch (err) {
      if (!isDynamoUnavailableError(err)) {
        throw err;
      }
      backend = "encrypted_local_vault";
    }
  }

  if (!record) {
    const fromDisk = readLocalVaultFile(sidHash);
    if (fromDisk) {
      record = fromDisk;
      getMemoryVault().set(sidHash, fromDisk);
    }
  }

  if (!record) {
    return { status: "missing", backend };
  }

  if (record.ownerSub !== params.ownerSub) {
    return { status: "revoked", backend };
  }

  if (record.revoked) {
    return { status: "revoked", backend };
  }

  if (record.expiresAtEpochSeconds <= nowSeconds) {
    getMemoryVault().delete(sidHash);
    deleteLocalVaultFile(sidHash);
    return { status: "missing", backend };
  }

  const decrypted = await decryptTokenBundle(
    record.encryptedBundle,
    params.ownerSub
  );
  if (!decrypted) {
    return { status: "missing", backend };
  }

  return { status: "found", backend, tokens: decrypted };
}

/**
 * Deletes tokens and records a revocation tombstone for `sid` until its natural expiration,
 * preventing replay of any previously captured session cookie after logout.
 */
export async function revokeSessionTokens(params: {
  sid: string;
  ownerSub: string;
  expiresAtEpochSeconds?: number;
}): Promise<void> {
  const sidHash = await sha256HexEdge(params.sid);
  const nowSeconds = Math.floor(Date.now() / 1000);
  const tombstoneExpiry = Math.max(
    nowSeconds + 3600,
    params.expiresAtEpochSeconds ?? nowSeconds + 24 * 60 * 60
  );

  const tombstone: StoredVaultRecord = {
    ownerSub: params.ownerSub,
    revoked: true,
    expiresAtEpochSeconds: tombstoneExpiry,
    updatedAtISO: new Date().toISOString(),
  };

  getMemoryVault().set(sidHash, tombstone);
  writeLocalVaultFile(sidHash, tombstone);

  const dynamo = getVaultDynamoClient();
  if (dynamo) {
    try {
      await dynamo.docClient.send(
        new PutCommand({
          TableName: dynamo.tableName,
          Item: {
            PK: `SESSION#${sidHash}`,
            SK: "TOKENS",
            entityType: "SESSION_TOKENS",
            ttlEpochSeconds: tombstoneExpiry,
            ...tombstone,
          },
        })
      );
    } catch {
      // Local tombstone already blocks replay in single-instance mode
    }
  }
}

/**
 * Test helper to clear the in-memory and temporary local vault between Vitest cases.
 */
export function clearLocalTokenVaultForTests(): void {
  getMemoryVault().clear();
  try {
    const dir = getVaultDirectory();
    if (fs.existsSync(dir)) {
      for (const file of fs.readdirSync(dir)) {
        if (file.endsWith(".json")) {
          fs.unlinkSync(path.join(dir, file));
        }
      }
    }
  } catch {
    // Ignore cleanup errors
  }
}
