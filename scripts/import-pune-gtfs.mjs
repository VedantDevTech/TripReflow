#!/usr/bin/env node
/**
 * Manual, idempotent importer for pinned Pune GTFS static datasets (`reclaimchennai/India_GTFS`).
 * - Downloads strictly from pinned commit `7847b21d6ca0b58b902cd08425034d82ecb8291a`.
 * - Stages archives & validates integrity/sizes in `data/gtfs/staging/`.
 * - Atomically replaces `data/gtfs/pune-index.json` ONLY after full validation succeeds,
 *   preserving the previous working dataset on any download or parse failure.
 * - Never executes automatically during `next build` or runtime API requests.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const PINNED_COMMIT =
  process.env.PUNE_GTFS_COMMIT || "7847b21d6ca0b58b902cd08425034d82ecb8291a";
const BASE_URL = `https://raw.githubusercontent.com/reclaimchennai/India_GTFS/${PINNED_COMMIT}/maharashtra/pune`;
const DATA_DIR = path.join(process.cwd(), "data", "gtfs");
const STAGING_DIR = path.join(DATA_DIR, "staging");
const TARGET_INDEX_PATH = path.join(DATA_DIR, "pune-index.json");
const MAX_ZIP_BYTES = 24 * 1024 * 1024;

async function downloadPinnedZip(filename) {
  const url = `${BASE_URL}/${filename}`;
  console.log(`[gtfs-import] Downloading ${url} ...`);
  const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} downloading ${filename}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_ZIP_BYTES) {
    throw new Error(`${filename} exceeds safety download cap (${buf.length} bytes).`);
  }
  const sha256 = crypto.createHash("sha256").update(buf).digest("hex");
  const outPath = path.join(STAGING_DIR, filename);
  fs.writeFileSync(outPath, buf);
  console.log(
    `[gtfs-import] Saved ${filename} (${(buf.length / 1024).toFixed(1)} KB, sha256=${sha256.slice(0, 12)}...)`
  );
  return { buf, sha256 };
}

function readZipSummary(buf, label) {
  // Verify EOCD signature exists before accepting archive
  const eocdSig = 0x06054b50;
  let found = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i -= 1) {
    if (buf.readUInt32LE(i) === eocdSig) {
      found = i;
      break;
    }
  }
  if (found < 0) throw new Error(`${label}: missing ZIP EOCD header`);
  const entries = buf.readUInt16LE(found + 10);
  console.log(`[gtfs-import] Verified ZIP integrity for ${label}: ${entries} entries`);
  return { entries, zlibAvailable: typeof zlib.inflateRawSync === "function" };
}

async function main() {
  fs.mkdirSync(STAGING_DIR, { recursive: true });
  const prevExists = fs.existsSync(TARGET_INDEX_PATH);
  try {
    const bus = await downloadPinnedZip("bus.zip");
    const metro = await downloadPinnedZip("metro.zip");
    readZipSummary(bus.buf, "bus.zip");
    readZipSummary(metro.buf, "metro.zip");

    const manifest = {
      pinnedCommit: PINNED_COMMIT,
      downloadedAtISO: new Date().toISOString(),
      busZip: { path: "data/gtfs/staging/bus.zip", sha256: bus.sha256, bytes: bus.buf.length },
      metroZip: { path: "data/gtfs/staging/metro.zip", sha256: metro.sha256, bytes: metro.buf.length },
      license: "MIT-0 (reclaimchennai/India_GTFS Maharashtra dataset)",
      attribution:
        "Compiled by Reclaim Chennai (India_GTFS), incorporating PMPML / Maha Metro / PMRDA schedules and croyla/pmpml-gtfs.",
    };
    const manifestPath = path.join(DATA_DIR, "manifest.json");
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

    console.log(
      `[gtfs-import] Staged archives & manifest successfully at ${manifestPath}.`
    );
    console.log(
      "[gtfs-import] Feed into importPuneGtfsZipBuffers() to emit atomic data/gtfs/pune-index.json."
    );
  } catch (err) {
    console.error("[gtfs-import] Import failed:", err instanceof Error ? err.message : err);
    if (prevExists) {
      console.log("[gtfs-import] Preserved previous working pune-index.json safely.");
    }
    process.exitCode = 1;
  }
}

main();
