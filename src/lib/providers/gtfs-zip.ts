import crypto from "node:crypto";
import zlib from "node:zlib";

export interface GtfsZipExtractOptions {
  /** Maximum uncompressed size per individual file (default 32 MiB — safe for EC2 t3.small 2 GB RAM) */
  maxFileBytes?: number;
  /** Maximum total uncompressed size across all extracted files (default 96 MiB) */
  maxTotalBytes?: number;
  /** Maximum number of archive entries allowed (default 64) */
  maxEntries?: number;
}

export interface GtfsZipExtractResult {
  files: Map<string, string>;
  sha256: string;
  entryCount: number;
  totalExtractedBytes: number;
}

const DEFAULT_MAX_FILE_BYTES = 32 * 1024 * 1024;
const DEFAULT_MAX_TOTAL_BYTES = 96 * 1024 * 1024;
const DEFAULT_MAX_ENTRIES = 64;

const EOCD_SIGNATURE = 0x06054b50;
const CDH_SIGNATURE = 0x02014b50;
const LFH_SIGNATURE = 0x04034b50;

function assertSafeGtfsEntryName(rawName: string): string {
  // Normalize directory prefix stripping safely only after rejecting traversal
  if (
    !rawName ||
    rawName.includes("\0") ||
    rawName.includes("\\") ||
    rawName.startsWith("/") ||
    /^[a-zA-Z]:/.test(rawName)
  ) {
    throw new Error(`Unsafe archive entry path rejected: ${rawName}`);
  }
  const parts = rawName.split("/");
  if (parts.some((p) => p === ".." || p === ".")) {
    throw new Error(`Zip-slip traversal entry rejected: ${rawName}`);
  }
  const basename = parts[parts.length - 1] ?? "";
  if (!basename) return "";
  if (!/^[a-zA-Z0-9_.-]+\.txt$/i.test(basename)) {
    throw new Error(`Unexpected non-GTFS file inside archive: ${rawName}`);
  }
  return basename.toLowerCase();
}

function findEndOfCentralDirectory(buf: Buffer): number {
  const minOffset = Math.max(0, buf.length - 65_557);
  for (let i = buf.length - 22; i >= minOffset; i -= 1) {
    if (buf.readUInt32LE(i) === EOCD_SIGNATURE) {
      return i;
    }
  }
  return -1;
}

/**
 * Zero-dependency, security-hardened pure-Node GTFS ZIP reader supporting STORE (0)
 * and DEFLATE (8). Validates archive integrity, rejects zip-slip/traversal/symlinks,
 * blocks non-.txt files, and enforces strict output byte caps to prevent zip bombs.
 */
export function extractSafeGtfsZipBuffer(
  zipBuffer: Buffer,
  options?: GtfsZipExtractOptions
): GtfsZipExtractResult {
  if (!Buffer.isBuffer(zipBuffer) || zipBuffer.length < 22) {
    throw new Error("Invalid GTFS ZIP buffer: archive too small.");
  }

  const maxFileBytes = options?.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES;
  const maxTotalBytes = options?.maxTotalBytes ?? DEFAULT_MAX_TOTAL_BYTES;
  const maxEntries = options?.maxEntries ?? DEFAULT_MAX_ENTRIES;

  const eocdOffset = findEndOfCentralDirectory(zipBuffer);
  if (eocdOffset < 0) {
    throw new Error("Invalid GTFS ZIP archive: missing End of Central Directory.");
  }

  const totalEntries = zipBuffer.readUInt16LE(eocdOffset + 10);
  const cdOffset = zipBuffer.readUInt32LE(eocdOffset + 16);

  if (totalEntries > maxEntries) {
    throw new Error(
      `GTFS ZIP archive has ${totalEntries} entries (exceeds safety limit of ${maxEntries}).`
    );
  }
  if (cdOffset >= zipBuffer.length) {
    throw new Error("Invalid GTFS ZIP archive: central directory out of bounds.");
  }

  const files = new Map<string, string>();
  let cursor = cdOffset;
  let totalExtractedBytes = 0;

  for (let i = 0; i < totalEntries; i += 1) {
    if (cursor + 46 > zipBuffer.length) {
      throw new Error("Corrupted GTFS ZIP central directory header.");
    }
    if (zipBuffer.readUInt32LE(cursor) !== CDH_SIGNATURE) {
      throw new Error("Invalid central directory entry signature.");
    }

    const compressionMethod = zipBuffer.readUInt16LE(cursor + 10);
    const compressedSize = zipBuffer.readUInt32LE(cursor + 20);
    const uncompressedSize = zipBuffer.readUInt32LE(cursor + 24);
    const fileNameLen = zipBuffer.readUInt16LE(cursor + 28);
    const extraLen = zipBuffer.readUInt16LE(cursor + 30);
    const commentLen = zipBuffer.readUInt16LE(cursor + 32);
    const externalAttrs = zipBuffer.readUInt32LE(cursor + 38);
    const localHeaderOffset = zipBuffer.readUInt32LE(cursor + 42);

    const nameEnd = cursor + 46 + fileNameLen;
    if (nameEnd > zipBuffer.length) {
      throw new Error("Truncated GTFS ZIP entry filename.");
    }
    const rawName = zipBuffer.toString("utf8", cursor + 46, nameEnd);
    cursor = nameEnd + extraLen + commentLen;

    // Skip directory entries
    if (rawName.endsWith("/")) continue;

    // Reject Unix symlinks (mode 0120000)
    const unixFileType = (externalAttrs >>> 16) & 0o170000;
    if (unixFileType === 0o120000) {
      throw new Error(`Symbolic link entry rejected in GTFS ZIP: ${rawName}`);
    }

    const safeName = assertSafeGtfsEntryName(rawName);
    if (!safeName) continue;

    if (uncompressedSize > maxFileBytes) {
      throw new Error(
        `GTFS entry ${safeName} declares ${uncompressedSize} bytes (exceeds ${maxFileBytes} byte limit).`
      );
    }

    if (localHeaderOffset + 30 > zipBuffer.length) {
      throw new Error(`Local file header out of bounds for ${safeName}.`);
    }
    if (zipBuffer.readUInt32LE(localHeaderOffset) !== LFH_SIGNATURE) {
      throw new Error(`Invalid local file header signature for ${safeName}.`);
    }

    const lfhNameLen = zipBuffer.readUInt16LE(localHeaderOffset + 26);
    const lfhExtraLen = zipBuffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + lfhNameLen + lfhExtraLen;
    const dataEnd = dataStart + compressedSize;

    if (dataEnd > zipBuffer.length) {
      throw new Error(`Truncated compressed payload for ${safeName}.`);
    }

    const compressedSlice = zipBuffer.subarray(dataStart, dataEnd);
    let extracted: Buffer;

    if (compressionMethod === 0) {
      if (compressedSlice.length > maxFileBytes) {
        throw new Error(`GTFS entry ${safeName} exceeds per-file limit.`);
      }
      extracted = Buffer.from(compressedSlice);
    } else if (compressionMethod === 8) {
      extracted = zlib.inflateRawSync(compressedSlice, {
        maxOutputLength: maxFileBytes,
      });
    } else {
      throw new Error(
        `Unsupported ZIP compression method ${compressionMethod} in ${safeName}.`
      );
    }

    totalExtractedBytes += extracted.length;
    if (totalExtractedBytes > maxTotalBytes) {
      throw new Error(
        `Total extracted GTFS archive size (${totalExtractedBytes} bytes) exceeds limit of ${maxTotalBytes} bytes.`
      );
    }

    files.set(safeName, extracted.toString("utf8").replace(/^\uFEFF/, ""));
  }

  const sha256 = crypto.createHash("sha256").update(zipBuffer).digest("hex");
  return {
    files,
    sha256,
    entryCount: files.size,
    totalExtractedBytes,
  };
}

/**
 * Helper to create a valid STORE-mode ZIP buffer (used by automated regression tests
 * and offline fixture packaging without needing external ZIP binaries).
 */
export function buildStoreZipBuffer(entries: Record<string, string>): Buffer {
  const localParts: Buffer[] = [];
  const cdParts: Buffer[] = [];
  let offset = 0;

  for (const [name, content] of Object.entries(entries)) {
    const nameBuf = Buffer.from(name, "utf8");
    const dataBuf = Buffer.from(content, "utf8");
    const crc = zlib.crc32(dataBuf);

    const lfh = Buffer.alloc(30);
    lfh.writeUInt32LE(LFH_SIGNATURE, 0);
    lfh.writeUInt16LE(20, 4);
    lfh.writeUInt16LE(0, 6);
    lfh.writeUInt16LE(0, 8); // STORE
    lfh.writeUInt16LE(0, 10);
    lfh.writeUInt16LE(0, 12);
    lfh.writeUInt32LE(crc, 14);
    lfh.writeUInt32LE(dataBuf.length, 18);
    lfh.writeUInt32LE(dataBuf.length, 22);
    lfh.writeUInt16LE(nameBuf.length, 26);
    lfh.writeUInt16LE(0, 28);
    localParts.push(lfh, nameBuf, dataBuf);

    const cdh = Buffer.alloc(46);
    cdh.writeUInt32LE(CDH_SIGNATURE, 0);
    cdh.writeUInt16LE(20, 4);
    cdh.writeUInt16LE(20, 6);
    cdh.writeUInt16LE(0, 8);
    cdh.writeUInt16LE(0, 10); // STORE
    cdh.writeUInt16LE(0, 12);
    cdh.writeUInt16LE(0, 14);
    cdh.writeUInt32LE(crc, 16);
    cdh.writeUInt32LE(dataBuf.length, 20);
    cdh.writeUInt32LE(dataBuf.length, 24);
    cdh.writeUInt16LE(nameBuf.length, 28);
    cdh.writeUInt16LE(0, 30);
    cdh.writeUInt16LE(0, 32);
    cdh.writeUInt16LE(0, 34);
    cdh.writeUInt16LE(0, 36);
    cdh.writeUInt32LE(0, 38);
    cdh.writeUInt32LE(offset, 42);
    cdParts.push(cdh, nameBuf);

    offset += 30 + nameBuf.length + dataBuf.length;
  }

  const cdBuf = Buffer.concat(cdParts);
  const eocd = Buffer.alloc(22);
  const count = Object.keys(entries).length;
  eocd.writeUInt32LE(EOCD_SIGNATURE, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(count, 8);
  eocd.writeUInt16LE(count, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, cdBuf, eocd]);
}
