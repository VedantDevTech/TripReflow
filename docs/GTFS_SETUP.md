# TripReflow — Pune Public Transport GTFS Setup & Attribution (`docs/GTFS_SETUP.md`)

This guide documents TripReflow's static GTFS ingestion pipeline for **PMPML Buses** and **Pune Metro**, pinned for reproducibility and tuned for an **AWS EC2 `t3.small` (2 GB RAM)**.

---

## 1. Pinned Dataset Source & Attribution

- **Repository:** `https://github.com/reclaimchennai/India_GTFS`
- **Pinned Commit:** `7847b21d6ca0b58b902cd08425034d82ecb8291a`
- **Archives:**
  - `maharashtra/pune/bus.zip` *(PMPML — reported 689 routes, 7,011 stops, 9,738 trips)*
  - `maharashtra/pune/metro.zip` *(Pune Metro — reported 3 routes, 47 stops, 1,602 trips)*
- **License:** **MIT-0** (Maharashtra section of `reclaimchennai/India_GTFS`)
- **Required Attribution:**
  > Transit Data Sources: Compiled by *Reclaim Chennai (India_GTFS)*, incorporating PMPML / Maha Metro / PMRDA schedules and community-contributed feeds (including *croyla/pmpml-gtfs*).

---

## 2. Verified Operational Status of Pune Metro Lines (Dec 2026)

| Line | Corridor | Status | Notes |
|---|---|---|---|
| **Line 1 (Purple)** | PCMC ↔ Swargate | **Operational** | 14/14 stations active |
| **Line 2 (Aqua)** | Vanaz ↔ Ramwadi | **Operational** | 16/16 stations active (interchange at District Court) |
| **Line 3 (Pink — PMRDA)** | Maan–Hinjawadi ↔ District Court, Shivajinagar | **Partially Operational** | Opened Nov 4, 2026 (19/23 stations operational). **4 pending stations** (*Baner Gaon*, *Baner–Pashan Link Road*, *Bhosalenagar*, *Shivajinagar*) are **excluded from active routing** via `isPendingNonOperationalMetroStop()`. |

---

## 3. Manual Import, Refresh & Safety Controls (EC2 `t3.small` Friendly)

- **Never** downloaded on every request and **never** bundled into browser JS (`data/gtfs/` is gitignored).
- Run manually on the server:
  ```bash
  npm run gtfs:import:pune
  ```
- **Security & Stability Guards (`src/lib/providers/gtfs-zip.ts`):**
  - Pure-Node `node:zlib` Central Directory ZIP reader (zero extra npm dependencies).
  - Blocks zip-slip (`..`, absolute paths, backslashes), symlinks, and non-`.txt` files.
  - Enforces **32 MiB per file** and **96 MiB total extracted** caps against zip bombs.
  - Namespaces all IDs (`pmpml:<id>`, `pune_metro:<id>`) to eliminate cross-operator collisions.
  - Stages updates in `data/gtfs/staging/` and preserves the previous working `pune-index.json` if an update fails.

---

## 4. Supported GTFS Tables

`agency.txt` • `stops.txt` • `routes.txt` • `trips.txt` • `stop_times.txt` (incl. `>= 24:00:00` overnight services) • `calendar.txt` • `calendar_dates.txt` (holiday add/remove overrides) • `shapes.txt` • `transfers.txt` • `frequencies.txt` • `fare_attributes.txt` & `fare_rules.txt`

---

## 5. Data Honesty & GTFS-Realtime Boundary

- Static GTFS is **`scheduled`** timetable data — **never** live GPS vehicle tracking, actual delays, confirmed seat availability, or guaranteed fares.
- `src/lib/providers/gtfs-rt.ts` defines the replaceable `GtfsRealtimeProvider` contract (`pmpmlGtfsRtAdapter`, `puneMetroGtfsRtAdapter`), returning explicit `{ status: "unavailable" }` until official agency GTFS-RT feeds are authorized.

---

## 6. Environment Variables

```env
PUNE_GTFS_COMMIT=7847b21d6ca0b58b902cd08425034d82ecb8291a
PUNE_GTFS_INDEX_PATH=/var/www/tripreflow/data/gtfs/pune-index.json
```
