# TripReflow — Antigravity Engineering, Functional Verification & Security Audit Report

- **Project:** TripReflow (`https://github.com/VedantDevTech/TripReflow`)
- **Active Feature Branch:** `development/production-completion` *(based on `main` after `31592ab`; `main` and live EC2 untouched)*
- **Live Production Platform:** `https://tripreflow.vedantai.me` (`200 OK` — Operational on AWS EC2 `t3.small`, Ubuntu Linux, Nginx, PM2, HTTPS; last confirmed production commit `66afd24`)
- **Live Interactive Guest Demo:** `https://tripreflow.vedantai.me/demo` (`200 OK` — Zero-login workspace)
- **Live Health Endpoint:** `https://tripreflow.vedantai.me/api/health` (`{"application":"TripReflow","status":"operational","version":"0.3.0",...}`)
- **Verified Production Cloud Persistence:** Amazon Cognito + Google OAuth + compact opaque `tripreflow_session` cookie (`377 B` value / `396 B` `name=value`) + Amazon DynamoDB production table (`{"configured": true, "storageMode": "dynamodb"}` confirmed on `/api/account/profile`)
- **Phase 1 Production Completion Milestones (`development/production-completion`):**
  - `c6b73fd` — Routing fixes (backward-scheduled first-mile `712m` wait elimination + layover scoring), live keyless road routing (`/api/road-route`), GTFS static parser, provider provenance & complete `docs/API_REQUIREMENTS.md`
  - `394b023` — Full DynamoDB CRUD across all 9 `/api/account/*` endpoints, internal DB key stripping (`src/lib/db/sanitize.ts`), typed CSRF-aware browser API client (`src/lib/account/client.ts`)
  - `6e2b9d9` — Complete frontend↔DynamoDB workspaces (`PlanJourneyWorkspace`, `MyJourneysWorkspace`, `ExpensesWorkspace`, `EmergencyContactsPanel`, `SettingsView`, `NotificationsWorkspace`, Personalized `DashboardHome` w/ live home city weather), sidebar truncation fix, **DynamoDB `PutCommand` key-spread hardening** (`src/lib/db/dynamodb-repository.ts`), and `tests/phase1-production-persistence.test.ts`
  - `11d7c87` — Updated Phase 1 progress and audit ledgers
  - **HeiGIT OpenRouteService Milestone (`f8aef8c`):** Replaced deprecated `api.openrouteservice.org` with `https://api.heigit.org/openrouteservice/v2/directions` POST GeoJSON, bounded ORS error `2010` radius retries (`350 → 750 → 1500 m`), separate verified public `passengerAccess` pickup/drop-off coordinates, explicit `> 350 m` snap-offset confirmation gate, Leaflet road-polyline rendering strictly for walking/driving legs, road-transfer integration into routing & recovery, and `9` regression tests (`tests/road-routing-ors.test.ts`)
  - **RailKit Indian Railway Data Integration (`e4140f3`):** Implemented verified `GET /api/v1/trains/between/{fromStnCode}/{toStnCode}?date=DD-MM-YYYY` adapter (`src/lib/providers/railkit-rail.ts`), atomic DynamoDB monthly quota enforcement (`src/lib/providers/railkit-quota.ts`, `RAIL_PROVIDER_MONTHLY_LIMIT=50`), 24h persistent schedule cache, in-flight request deduplication, build/test live-call guards, 11 honestly disabled unverified endpoint stubs, authenticated-only `/api/rail/trains` route, explicit user-triggered **Check Live Rail Schedule** control in `PlanJourneyWorkspace`, exact `running_days` Mon–Sun bitmask & overnight rollover validation, alternative terminal transfer display (no silent substitution), and `6` mocked regression tests (`tests/railkit-provider.test.ts`)
  - **SerpApi Google Flights Integration (`a2a08c2`):** Implemented verified `GET https://serpapi.com/search.json` adapter, separate atomic DynamoDB quota (`PROVIDER#SERPAPI_FLIGHTS`, `250/mo` + external offset), 6h cache, `api_key` redaction, door-to-door multimodal buffers, recovery integration, `/api/flights/search`, upgraded flight UI cards, and `5` mocked tests (`tests/serpapi-flights.test.ts`)
  - **FlightAPI Real-Time Flight Tracking Integration (`e7561b2`):** Implemented replaceable tracking adapter (`src/lib/providers/flightapi-tracking.ts`), separate atomic DynamoDB 30-credit trial guard with `2026-12-29` expiry (`src/lib/providers/flightapi-tracking-quota.ts`), key-based JSON array parsing (`6E 107`), IST overnight fix, path-key redaction, connection risk recalculation (`src/features/recovery/flight-connection-risk.ts`), `/api/flights/track`, `FlightTrackerPanel` in `LiveJourneyView`, and `5` mocked tests (`tests/flightapi-tracking.test.ts`)
  - **Pune Public Transport Static GTFS Integration (current):** Extended `src/lib/providers/gtfs-static.ts` to all 11 GTFS tables + fares (`>= 24:00:00` overnight, holiday add/remove exceptions, namespaced IDs, calendar health), added pure-Node security-hardened ZIP reader (`src/lib/providers/gtfs-zip.ts` blocking zip-slip/symlinks/zip-bombs with zero new npm deps), GTFS-RT interface (`src/lib/providers/gtfs-rt.ts`, honestly `unavailable`), Pune transit routing engine (`src/features/routing/pune-transit-engine.ts` with Line 1/2 operational + **Line 3 partially operational: 19/23 open, 4 pending excluded**), `/api/transit/pune`, manual idempotent importer (`scripts/import-pune-gtfs.mjs` pinned to `7847b21d6ca0b58b902cd08425034d82ecb8291a`), `docs/GTFS_SETUP.md`, and regression/performance tests (`tests/pune-gtfs-integration.test.ts`)
- **Audit Scope:** Production Data Persistence, Lifecycle CRUD, Security/Sanitization, Routing Rank Quality, UI/UX Polish, Local vs. AWS Verification & API Readiness

---

## 0A. Phase 1 Production Completion Status (`development/production-completion`)

### Feature-by-Feature Implementation & DynamoDB Integration Matrix

| Frontend Module / Endpoint | Backend API | DynamoDB Persistence | Status |
|---|---|---|---|
| **User Profile & Onboarding** (`SettingsView`, `OnboardingWizard`) | `GET/POST/PATCH /api/account/profile` | `USER#<sub>` / `PROFILE` | **Complete & Wired** (no silent default overwrites; temp session banner hidden when `dynamoConfigured === true`) |
| **Travel Preferences** (`SettingsView`, `OnboardingWizard`) | `GET/PUT /api/account/preferences` | `USER#<sub>` / `PREFERENCES` | **Complete & Wired** (includes `defaultTravelClass` & `defaultBudgetINR`) |
| **Journey Lifecycle** (`PlanJourneyWorkspace`, `MyJourneysWorkspace`) | `GET/POST/PATCH/DELETE /api/account/journeys` | `USER#<sub>` / `JOURNEY#<id>` + `#SEG#` + `GSI1` | **Complete & Wired** (save w/ `idempotencyKey`, edit/rename/notes/cost/deadline, duplicate, status tabs: `All`, `Upcoming`, `Active`, `Saved`, `Disrupted`, `Completed`, cascading delete w/ confirmation) |
| **Saved Recovery Alternatives** (`MyJourneysWorkspace`, `/api/account/recoveries`) | `GET/POST/DELETE /api/account/recoveries` | `USER#<sub>` / `JOURNEY#<jId>#REC#<altId>` | **Complete & Wired** (backend CRUD + sanitized frontend display; live recovery save triggers ready) |
| **Favourites (Stations, Airports, Destinations & Routes)** (`PlanJourneyWorkspace`, `DashboardHome`) | `GET/POST/DELETE /api/account/favourites` | `USER#<sub>` / `FAVDEST#<locationId>` | **Complete & Wired** (star origin/destination/route directly from Plan Journey + quick-pick chips) |
| **Recent Search History** (`PlanJourneyWorkspace`, `DashboardHome`) | `GET/POST/DELETE /api/account/searches` | `USER#<sub>` / `SEARCH#<ts>#<id>` (90d TTL) | **Complete & Wired** (record, repeat, delete individual, clear all) |
| **Travel Expenses** (`ExpensesWorkspace`, `DashboardHome`) | `GET/POST/PATCH/DELETE /api/account/expenses` | `USER#<sub>` / `EXPENSE#<date>#<id>` | **Complete & Wired** (all 8+ categories: rail, flight, bus, metro, local_cab_auto, accommodation, food, miscellaneous + recovery_delta; edit/delete across dates; journey-wise breakdown; estimated vs. actual; budget remaining & overspend alert; Recharts category chart; formula-safe CSV export) |
| **Notifications** (`NotificationsWorkspace`, `DashboardHome`) | `GET/POST/PATCH /api/account/notifications` | `USER#<sub>` / `NOTIF_PREFS` & `NOTIF#<ts>#<id>` | **Complete & Wired** (in-app mark read / mark all read; SMS push requires Amazon SNS setup) |
| **Emergency Contacts** (`EmergencyContactsPanel` in `SettingsView`) | `GET/POST/DELETE /api/account/emergency-contacts` | `USER#<sub>` / `EMERGENCY_CONTACT#<id>` | **Complete & Wired** (explicit consent checkbox + timestamp enforced server-side) |
| **Personalized Dashboard** (`DashboardHome`) | Server context + `/api/geocode` + `/api/weather` | User's real DynamoDB counts + live weather | **Complete & Wired** (upcoming/active/saved counts, next departure countdown, favourites, recent searches, expenses, notifications, live home city weather; zero hardcoded stats in auth mode) |
| **Multimodal Graph Routing** (`PlanJourneyWorkspace`, `multimodal-graph.ts`) | Local deterministic engine + `/api/road-route` | N/A (stateless routing) | **Complete & Fixed** (`enableGraphDiscovery: true` wired in UI; eliminated Pune→Bengaluru `712m` first-mile wait via backward scheduling; added >180m layover labels & balanced-score penalty) |
| **Internal DB Key Sanitization** (`src/lib/db/sanitize.ts`) | All 9 `/api/account/*` handlers | Strips `PK`, `SK`, `GSI1PK`, `GSI1SK`, `ownerSub`, `entityType`, `ttlEpochSeconds` | **Complete & Tested** |
| **Guest Demo Isolation** (`/demo`) | `demo-provider.ts` | Never writes to or reads from DynamoDB | **Complete & Tested** (`UnauthorizedOwnershipError` enforced on `GUEST_DEMO_SUB`) |

### Production Bug Caught & Fixed in `src/lib/db/dynamodb-repository.ts` (`6e2b9d9`)
- During Phase 1 integration testing (`tests/phase1-production-persistence.test.ts`), `duplicateJourney()` exposed a real key-spread ordering bug in **`DynamoTravelRepository`**: `PutCommand` placed `...record` *after* `PK`, `SK`, `GSI1PK`, `GSI1SK`, and `entityType`. When duplicating an existing journey returned from DynamoDB, the old `SK` (`JOURNEY#jrn-001`) silently overwrote the new `SK` (`JOURNEY#<copyId>`).
- **Fix:** Reordered every `PutCommand` across all 14 write sites in `src/lib/db/dynamodb-repository.ts` so `...record` always comes *before* explicit DynamoDB key/index attributes, and sanitized `existing.journey` + child segments with `stripInternalDbKeys` before duplicating.

### Local Simulated Tests vs. Verified AWS-Backed Production Checks
- **Verified Directly Against Live AWS Production (by owner / prior probes):**
  - EC2 Ubuntu + Nginx + HTTPS + PM2 (`https://tripreflow.vedantai.me`, `/demo`, `/api/health` -> `200 OK`)
  - Amazon Cognito + Google OAuth 2.0 login + compact opaque `tripreflow_session` cookie (`377 B` val / `396 B` `name=value` verified in regression tests, login verified live)
  - Amazon DynamoDB table + EC2 IAM instance profile (`{"configured": true, "storageMode": "dynamodb"}` verified on production `/api/account/profile`)
- **Verified Locally via Automated Test Suite (Simulated / In-Memory DynamoDB Mock):**
  - All `17/17` Vitest suites (`84/84` tests), including `tests/phase1-production-persistence.test.ts` (full journey lifecycle, duplicate segments, cascade delete, favourites, search delete/clear-all, expense edit across dates, notification mark-read, internal key stripping, 2-user isolation, guest separation, DB error classification).
  - *Honest distinction:* New Phase 1 UI workspaces & CRUD extensions on `development/production-completion` have **not** yet been deployed to live EC2 or smoke-tested against the production DynamoDB table.

---

## 0. Urgent P0 Incident Report — Production Google OAuth Redirect Loop

### Observed Production Evidence
```text
GET /api/auth/oauth/google       307
GET /api/auth/callback/cognito   307
GET /onboarding                  307
GET /login                       304
GET /api/auth/csrf               200
```
- Cognito `invalid_scope` was already resolved.
- Nginx previously failed with HTTP `502` due to oversized upstream response headers; increasing `proxy_buffer_size` to `32k` cleared the `502`, but the browser still bounced immediately from `/onboarding` back to `/login`.

### Root Cause
1. **Oversized encrypted `tripreflow_session` cookie (Primary Root Cause):** `src/lib/auth/session.ts` previously embedded the full raw Cognito `accessToken` (~1.4 KB) and Google-federated `refreshToken` (~2.6 KB JWE) directly inside the AES-256-GCM encrypted `tripreflow_session` browser cookie. After JSON serialization, AES-GCM IV/tag overhead, and base64url encoding, the single `Set-Cookie` header exceeded **4,500–6,000+ bytes** — surpassing both Nginx's default header buffer (explaining the prior `502`) and browsers' hard **4,096-byte RFC 6265 per-cookie limit**. The browser silently dropped `tripreflow_session` on the `307` callback redirect, causing `GET /onboarding` to arrive with zero session cookie and trigger `307 /login?next=%2Fonboarding`.
2. **Redirect cookie attachment & fallback resilience:** OAuth handlers previously used `cookies().set()` before returning `NextResponse.redirect(...)` rather than attaching `Set-Cookie` headers directly to the redirect response, and lacked `isDynamoUnavailableError` fallback when checking DynamoDB on profile/preferences saves.
3. **Lack of safe cookie/auth failure diagnostics:** Edge Middleware and Node session verification silently returned `null` without logging cookie byte length or failure category.

### Fix Implemented
1. **Compact opaque session cookie (`src/lib/auth/edge-session.ts`):**
   - Replaced embedded Cognito JWTs with a compact `v2` AES-256-GCM encrypted cookie holding an opaque 256-bit random session ID (`sid`), minimal capped identity claims (`sub`, `un`, `em`, `nm`, `ev`, `ob`, `rm`), and `iat`/`exp`.
   - Typical production cookie size dropped from **4,500–6,000+ bytes** to **`340` bytes value / `428` bytes full `Set-Cookie` header** (**< 11%** of the 4,096-byte browser ceiling).
   - Added hard runtime guard `MAX_SAFE_COOKIE_VALUE_BYTES = 3500` so oversized cookies can never be silently emitted.
   - Kept full Edge + Node WebCrypto (`AES-GCM` / `SHA-256`) consistency with zero Node-only imports in `src/middleware.ts`.
2. **Server-side encrypted Cognito token vault (`src/lib/auth/token-vault.ts`):**
   - Raw Cognito `accessToken` and `refreshToken` are now encrypted with `AES-256-GCM` (`AUTH_SESSION_SECRET`) and stored strictly server-side keyed by `SHA-256(sid)` — **never** placed in browser cookies, `localStorage`, `sessionStorage`, client JS, API responses, or logs.
   - Automatically uses **Amazon DynamoDB** (`PK = SESSION#<sha256(sid)>`, `SK = TOKENS`, `ttlEpochSeconds`) when configured, and falls back seamlessly to an encrypted server-only local vault (`0o700` dir / `0o600` files under `SESSION_STORE_DIR` or `os.tmpdir()/tripreflow-sessions` + in-memory cache) when DynamoDB is unavailable.
   - Logout writes a `revoked: true` tombstone until natural expiry so replaying a captured pre-logout cookie fails closed in `getServerSession()`.
3. **Direct `NextResponse` cookie attachment (`oauth/google`, `callback/cognito`, `login`, `logout`, `session`, `csrf`, `account/profile`, `account/preferences`):**
   - All `Set-Cookie` and cookie-clearing headers are now attached directly to the returned `NextResponse` with uniform `HttpOnly`, `Secure` (production), `SameSite=Lax`, and `Path=/` attributes.
   - `account/profile` and `account/preferences` preserve `session.sid` and cleanly handle `isDynamoUnavailableError` in `temporary_session` mode (preventing onboarding redirect loops when DynamoDB is unavailable).
4. **Safe structured diagnostics (`src/lib/auth/diagnostics.ts`):**
   - Emits single-line JSON (`scope: "tripreflow.auth"`) reporting only `event`, `runtime` (`edge` | `node`), `cookieName`, `cookiePresent`, `cookieValueBytes`, `headerEstimateBytes`, `storageBackend`, `secretConfigured`, `secretLengthBucket` (`"0" | "<32" | ">=32"`), `onboardingCompleted`, and `failureCategory`.
   - Zero secrets, tokens, session IDs, cookies, emails, or PII are ever logged.

### Verification Results (Post-Fix)
- `npm run typecheck` (`tsc --noEmit`): **PASS** (`0` errors)
- `npm run lint` (`eslint src tests`): **PASS** (`0` errors, `0` warnings)
- `npm run test` (`vitest run`): **PASS — `82 / 82` tests across `16` test suites**, including new `tests/p0-oauth-cookie-loop-regression.test.ts` validating realistic `4.5KB+` Cognito access + refresh tokens end-to-end across Google OAuth start → callback → `/onboarding` (`middleware`) → onboarding save (no DynamoDB) → `/dashboard` → token refresh (`POST /api/auth/session` reading vaulted refresh token) → logout (global revoke + replay blocked) + diagnostic secret hygiene
- `npm run build` (`next build`): **PASS — `51/51` pages compiled**, `Middleware 35.9 kB` (clean Edge bundle with zero Node.js leaks)
- Measured cookie size in regression test: **`cookieValueBytes: 340` bytes**, **`headerEstimateBytes: 428` bytes**
- **EC2 note:** Per instructions, production EC2 was **not** modified directly. Once this commit is pushed, redeploy on EC2 (`./deploy/update.sh`) and verify `pm2 logs tripreflow` shows `oauth_callback_session_issued` with `cookieValueBytes` ~300–450 bytes.

---

## 1. Current Implementation Status & Complete Application Audit

Every page, workspace component, API route, and interactive control in the repository was audited and classified across six strict categories:
`Fully functional` • `Live external integration` • `Locally calculated` • `Simulated or seeded data` • `Partially implemented` • `Non-functional`

### 1.1 Public Pages & Entry Routes

| Route / Component | Classification | Audit Notes |
|---|---|---|
| `/` — Hero Corridor Visualization (`HeroSection`) | `Fully functional` + `Simulated or seeded data` | Interactive On-Time vs. Fog Delay SVG animation, station hover cards, reduced-motion support. |
| `/` — Journey Search (`JourneySearchSection`) | `Fully functional` + `Locally calculated` + `Simulated or seeded data` | 7-category structured location matching, multi-hop hub synthesis, passenger fare scaling, midnight rollover & arrival deadline shortfall math. |
| `/` — Fog Mode Simulator (`FogSimulatorSection`) | `Fully functional` + `Locally calculated` + `Simulated or seeded data` | Real-time delay sliders, scheduled-stop & boarding-restriction checks, dynamic Last Safe Decision Window, unverified seat disclosures. |
| `/` — Multimodal Comparison (`MultimodalComparisonSection`) | `Fully functional` + `Simulated or seeded data` | Sortable/filterable comparison across 6 mode combinations with expandable leg breakdowns. |
| `/` — AI Mission Planner (`MissionPlannerSection`) | `Locally calculated` + `Simulated or seeded data` | **Upgraded:** Editable traveller prompt now parses event end time, required arrival time, and INR budget locally to recalculate the overnight itinerary dynamically. Live LLM (`Amazon Bedrock`) is planned. |
| `/` — Journey Digital Twin, Signature Features, How It Works, Dashboard Preview, FAQ & Footer | `Fully functional` + `Simulated or seeded data` | Accessible accordions, trilingual Copilot preview (`English`, `हिन्दी`, `मराठी`), zero dead links. |
| `/demo` — Interactive Guest Demo (`GuestDemoHub` + `GuestScenariosPanel`) | `Fully functional` + `Locally calculated` + `Live external integration` | Isolated guest workspace containing **Scenario A: Winter Fog & Missed Connections**, **Scenario B: Smart Journey Simulator**, and the full 18-section SaaS Dashboard without triggering `/login` redirects. |
| `/login`, `/signup`, `/forgot-password` (`AuthShell` + `AuthForms`) | `Partially implemented` (SDK ready, credentials pending) | Full Zod validation, password strength meter, CSRF & PKCE handlers implemented; sign-in actions remain honestly disabled until AWS Cognito env vars are configured. |
| `/privacy`, `/terms` | `Fully functional` | Complete informational legal and data-handling pages. |

### 1.2 Dashboard & Protected Workspaces (`/` via `/demo` & Authenticated Routes)

| Workspace Module | Classification | Audit Notes |
|---|---|---|
| `DashboardHome` (`/dashboard`) | `Fully functional` + `Locally calculated` + `Simulated or seeded data` | Dynamic greeting, computed KPI summary cards, Digital Twin, Intelligent Alerts, Recharts analytics & history log. |
| `PlanJourneyWorkspace` (`/plan`) | `Fully functional` + `Locally calculated` | **Fixed in audit:** Wired optional intermediate stop + dynamic arrival deadline date/time inputs, added `no_feasible_route` shortfall panel, and enabled custom Leaflet map pins. |
| `RouteExplorerWorkspace` (`/routes`) | `Fully functional` + `Simulated or seeded data` | **Fixed in audit:** Clicking any of the 6 mode combination cards now updates the Leaflet map to plot that combination's actual geographical transfer hubs. |
| `WeatherIntelligenceView` (`/weather`) | `Fully functional` + `Live external integration` | Live Open-Meteo current, 24h Recharts hourly, and 7-day forecasts (`Asia/Kolkata`), hub-to-hub comparison, hour-aligned corridor analysis, and CC BY 4.0 attribution. |
| `LiveJourneyView` (`/live-journey`) | `Fully functional` + `Locally calculated` + `Live external integration` | Synchronized Leaflet map & timeline, live Kalyan interchange weather fetch, and explicit 5-mode position telemetry distinction (Scheduled vs. Estimated vs. Simulated vs. Browser GPS vs. Pending Operator GPS). |
| `RecoveryCenterView` (`/recovery`) | `Fully functional` + `Locally calculated` | 8 sort/filter criteria, Shared Failure Detection, Stay Aboard vs. Switch Early comparison, scheduled-stop boarding validation, and explicit before/after confirmation modal. |
| `OnboardingWizard` (`/onboarding`) & `SettingsView` (`/settings`) | `Fully functional` (Guest) / `Partially implemented` (Cloud DB pending) | 4-step onboarding, Light/Dark/System theme persistence (`localStorage`), and profile/preferences forms (persists to DynamoDB once `DYNAMODB_MAIN_TABLE` is configured). |
| `ExpensesWorkspace` (`/expenses`) & `GroupsWorkspace` (`/groups`) | `Locally calculated` + `Simulated or seeded data` | Tracked INR ledger + interactive group per-seat vs. shared-vehicle fare calculator (`1–9` travellers); live group share links planned. |
| `NotificationsWorkspace` (`/notifications`) | `Partially implemented` | In-app read/unread state active; external SMS/email push (`Amazon SNS`) requires configuration. |
| `AiCopilotWorkspace` (`/assistant`), `CommunityReportsWorkspace` (`/community`), `DocumentsPreviewWorkspace` (`/documents`) | `Partially implemented` (Transparent Previews) | Clearly badged preview interfaces; live Bedrock chat, crowd report moderation, and S3 ticket OCR are planned for the next phase. Zero fake upload or fake chat submission behavior. |

### 1.3 Server API Route Handlers

| Endpoint | Classification | Audit Notes |
|---|---|---|
| `GET /api/health` | `Fully functional` | Returns non-sensitive `{ application, status, version, timestamp }` (`Cache-Control: no-store`). Verified live on `https://tripreflow.vedantai.me/api/health`. |
| `GET /api/weather` & `POST /api/weather` | `Live external integration` | Connects live to `https://api.open-meteo.com/v1/forecast` with 10-minute TTL cache, request deduplication, `AbortController` timeout, retry, and strict Zod coordinate/timezone validation. |
| `GET /api/geocode` | `Live external integration` | Merges verified local WGS84 station index with live `https://geocoding-api.open-meteo.com/v1/search` (`q` & `limit` sanitized). |
| `/api/auth/*` (9 routes) & `/api/account/*` (2 routes) | `Partially implemented` (Code complete; AWS env vars pending) | Real AWS SDK v3 Cognito + DynamoDB handlers with CSRF double-submit, `S256` PKCE, JWKS verification, and `AES-256-GCM` HTTP-only cookies; returns explicit `503` when unconfigured. |

- **Non-functional features remaining:** **None (`0`)** — all buttons, tabs, sliders, filters, and links execute deterministic actions or display honest configuration states.

---

## 2. Features Verified

1. **Multi-Hop Route Discovery Without Direct Routes:** Verified dynamic 2-hop hub synthesis (`synthesizeMultiHopCorridorRoutes` in `src/features/routing/route-engine.ts`) across city pairs with zero direct catalog entries (such as `Nashik → Delhi` and `Nashik → Pune` via `Mumbai`/`Thane`), including automatic cross-terminal surface connectors (`Thane → Mumbai Airport T2`, `Thane → Mumbai Central`) and minimum layover buffers (`>= 25m` rail/bus, `>= 75m` pre-flight).
2. **Mathematical Consistency Across All 6 Travel Preferences:** Verified that `evaluateRouteScheduleAndFares` derives `totalDurationMinutes = finalArrivalOffsetMinutes - firstDepartureOffsetMinutes`, `totalDistanceKm = sum(leg.distanceKm)`, `transferCount = transitLegs.length - 1`, and `minimumTransferMarginMinutes = min(interLegGaps)` directly from evaluated legs, and verified exact monotonic ordering for `cheapest`, `fastest`, `minimum_transfers`, `shortest_distance`, `maximum_rest`, and `best_overall` across both direct matches and `nearbyAlternatives`.
3. **Fog Mode (`Pune → Mumbai → New Delhi`) End-to-End Recovery:** Verified `+40m` nominal buffer (`0m` delay), `50m` shortfall (`90m` Train 1 delay), `+70m` restored buffer (`90m` Train 1 + `120m` Train 2 delay), midnight date rollovers, dynamic Last Safe Decision Window contraction under fog/stale data, and `insufficient_data` station-board guidance.
4. **Intermediate Station Scheduled-Stop & Boarding-Restriction Validation:** Verified that intermediate intercepts are rejected (`unscheduled_or_restricted_boarding_stop`) when the onward train has no scheduled stop at the target station (`Palghar / PLG`) or when the stop is a technical/non-commercial halt (`Dahanu / DHD`), and that verified commercial halts (`Vasai Road / BSR`) surface explicit Indian Railways TTE boarding-station modification warnings.
5. **Smart Journey Simulator (`Mumbai → Pune Overnight Journey`):** Verified immutable scheduled departures (`12:10 AM` coach rejected when arriving Thane at `12:23 AM`), pre-selection budget gate (`₹1,260` blocked under `₹1,200` cap until explicitly approved), dynamic `Required Arrival Time` and `Missed Connection` controls, and home rest / wake-up alarm recalculation.

---

## 3. Bugs Discovered and Corrected

| # | Location | Defect Discovered During Audit | Fix Implemented & Verified |
|---|---|---|---|
| **1** | `src/components/dashboard/workspace-sections.tsx` (`PlanJourneyWorkspace`) | `deadlineTime` state had no UI input control, and `arrivalDeadlineDateISO` was hardcoded to `"2026-12-22"` regardless of selected `departureDate`. | Added explicit `Intermediate stop`, `Arrival deadline date`, and `Arrival deadline time` controls wired directly to `searchAndRankDemoRoutes`. |
| **2** | `src/components/dashboard/workspace-sections.tsx` (`PlanJourneyWorkspace`) | When `evaluation.status === "no_feasible_route"` (e.g., strict deadline missed or same-city query), the results column rendered blank. | Added a dedicated `no_feasible_route` alert card rendering `coverageMessage` and the closest infeasible routes with exact shortfall reasons. |
| **3** | `src/components/dashboard/workspace-sections.tsx` (`RouteExplorerWorkspace`) | Clicking different multimodal cards (`Bus + Bus`, `Cab + Flight + Cab`, `Train + Flight`) always displayed the static rail corridor map. | Wired `RouteExplorerWorkspace` map markers and schematic arcs dynamically to each selected combination's actual geographical hubs. |
| **4** | `src/data/demo/search-routes.ts` & `src/features/routing/route-engine.ts` | Two multi-leg demo routes (`pune-delhi-rail-air`, `nashik-bengaluru-multihop`) listed the final airport transfer gap instead of the true minimum inter-leg transfer margin, and `nearbyAlternatives` ignored the user's selected `preference` sort. | Recomputed `totalDurationMinutes`, `totalDistanceKm`, `transferCount`, and `minimumTransferMarginMinutes` dynamically from leg schedules and implemented `sortNearbyAlternativesByPreference`. |
| **5** | `src/features/routing/route-engine.ts` | City pairs without a pre-written direct corridor entry returned `unsupported_coverage` even when valid 2-hop connections existed across intermediate hubs in the catalog. | Implemented `synthesizeMultiHopCorridorRoutes` with inter-terminal surface connectors, layover bounds, and midnight rollover handling. |
| **6** | `src/features/recovery/index.ts` & `src/data/demo/fog-simulator.ts` | Intermediate station recovery assumed downstream boarding without checking `leg2` scheduled stops or boarding-point rules, and displayed `"14 confirmed seats"` labels. | Added `TrainScheduledStop` halt/boarding validation (`unscheduled_or_restricted_boarding_stop`), TTE boarding-station warnings, and `Unverified live seats (Demo cap)` disclosures. |
| **7** | `src/components/landing/mission-planner-section.tsx` | Editable Mission Planner `<textarea>` did not recalculate constraints or steps when edited by visitors. | Implemented `parseMissionPromptConstraints` (`src/features/assistant/index.ts`) and wired live local recalculation to `simulateHackathonMission`. |
| **8** | `src/app/api/weather/route.ts` & `src/app/api/geocode/route.ts` | `POST /api/weather` lacked finite `[-90,90]`/`[-180,180]` coordinate bounds and timezone regex validation; `/api/geocode` lacked upper clamping on `limit`. | Added strict Zod bounds, safe IANA timezone validation, string length caps, and sanitized `try/catch` error responses. |
| **9** | `README.md` & `docs/DEMO_SCRIPT.md` | Contained outdated `EC2 Pending Verification` badges and residual founder hackathon narrative. | Updated badges to verified live AWS EC2 status (`https://tripreflow.vedantai.me`) and generalized all remaining personal references. |

---

## 4. Real versus Simulated Integrations

| Data Tier | Components / Endpoints | Provenance & UI Labelling |
|---|---|---|
| **Live Data** | `/api/weather` (`Open-Meteo Forecast API`), `/api/geocode` (`Open-Meteo Geocoding API`), OpenStreetMap raster map tiles | Fetched live over HTTPS with `fetchedAtISO` timestamps, 10m server cache, and CC BY 4.0 / OSM attribution. |
| **Scheduled Data** | Verified WGS84 station/airport/metro hub coordinates (`src/data/demo/stations.ts`) & reference timetable clocks | Static verified coordinate index (`30+` Indian hubs); reference clocks labelled as sample schedules. |
| **Estimated Data** | Transfer margins, Last Safe Decision Windows, corridor weather hour-alignment, inter-terminal connector durations, group vehicle counts | Calculated deterministically in TypeScript (`src/features/*`). |
| **Demonstration Data** | Train, flight, bus, metro, and cab timetables, illustrative INR fares, and demo seat caps (`src/data/demo/*`) | Explicitly badged `Sample` / `Demonstration Data` / `Unverified live seats` — never presented as live operator GPS, live fares, or confirmed inventory. |

---

## 5. Remaining APIs & Credentials Required from Owner

To transition the remaining cloud persistence, AI, and live transit modules from `Simulated` / `Requires configuration` to live production, the following external credentials/registrations are required:

1. **Amazon Cognito & Google OAuth (User Accounts & Sync):**
   - `COGNITO_USER_POOL_ID`, `COGNITO_CLIENT_ID`, `COGNITO_CLIENT_SECRET`, `COGNITO_DOMAIN`
   - `COGNITO_REDIRECT_URI=https://tripreflow.vedantai.me/api/auth/callback/cognito`
   - `COGNITO_LOGOUT_URI=https://tripreflow.vedantai.me/login`
   - `AUTH_SESSION_SECRET` (`32+` byte random secret via `openssl rand -base64 48`)
   - Google Cloud OAuth 2.0 Web Client ID & Secret configured in Cognito Federated Identity Providers
2. **Amazon DynamoDB (Persistent User Journeys, Preferences & Expenses):**
   - Provision table via `infra/dynamodb-table.cloudformation.yaml`, attach EC2 IAM Instance Profile (`docs/AWS_SETUP.md`), and set `AWS_REGION=ap-south-1` and `DYNAMODB_MAIN_TABLE=tripreflow-main-prod`.
3. **Authorized Transportation & Mobility APIs (Live Schedules, Running Status & Fares):**
   - **Indian Railways:** Authorized CRIS / IRCTC B2B partner or licensed rail aggregator API (`RAIL_PROVIDER_API_BASE_URL`, `RAIL_PROVIDER_API_KEY`).
   - **Suburban & Urban Metro:** Official agency GTFS / GTFS-Realtime feeds (`SUBURBAN_GTFS_FEED_URL`, `BUS_METRO_GTFS_FEED_URL`, `BUS_METRO_API_KEY`).
   - **Intercity Buses:** MSRTC / State STU partner feed & private bus GDS API (`STATE_BUS_API_KEY`, `PRIVATE_BUS_GDS_API_KEY`).
   - **Domestic Flights:** Amadeus Self-Service / Enterprise, Duffel, or Cirium FlightStats (`FLIGHT_PROVIDER_API_KEY`).
   - **Road Geometry & Cabs:** OpenRouteService / Mapbox / Google Routes (`ROAD_ROUTING_API_KEY`) and ONDC Mobility partner credentials (`MOBILITY_PARTNER_API_KEY`).
4. **Post-Hackathon AI, Vault & Alerting (Optional AWS Services):**
   - **Amazon Bedrock:** Model access (`BEDROCK_MISSION_MODEL_ID`) for unconstrained natural-language Mission Planning & multilingual Copilot.
   - **Amazon S3 & Textract/OCR:** `S3_DOCUMENTS_BUCKET` for ticket PDF/PNR extraction.
   - **Amazon SNS / EventBridge / SQS / Lambda:** Background PNR delay polling and SMS/email push notifications.

---

## 6. Security Audit Findings & Resolution

### 6.1 Dependency Vulnerability Audit (`npm audit` & `npm audit --omit=dev`)

- **Initial Scan:** `6` total vulnerabilities (`2 moderate`, `2 high`, `2 critical`), including `3` in production dependencies:
  1. `postcss <=8.5.22` (`High` — `GHSA-qx2v-qp2m-jg93`, `GHSA-6g55-p6wh-862q`, `GHSA-fxqj-rqcc-2cmp`, `GHSA-r28c-9q8g-f849` inside `next`'s transitive `postcss`)
  2. `zod <4.6.6` (`High` — `GHSA-mrhx-c7xc-m3w5` memory exhaustion on oversized constrained collections)
  3. `@vitest/mocker <=4.1.11` (`Moderate` — dev-only test runner)
  4. `tinypool <=2.1.1` (`Critical` — 2 advisories in dev-only `vitest` worker pool)
- **Remediation (Without `npm audit fix --force`):**
  - Upgraded `zod` to `^4.6.7` and `@hookform/resolvers` to `^7.0.24` (native Zod v4 support).
  - Upgraded `postcss` to `^8.5.35` and added `"postcss": "^8.5.35"` in `package.json` `overrides` so Next.js 15 resolves the patched `8.5.35` release without breaking framework changes.
  - Upgraded `vitest` to `^5.1.2` (pulling `@vitest/mocker@5.1.2` and `tinypool@2.2.0`) and migrated `vitest.config.mts` to clean ESM.
- **Post-Remediation Verification:**
  - `npm audit`: **`found 0 vulnerabilities`**
  - `npm audit --omit=dev`: **`found 0 vulnerabilities`**

### 6.2 Application Security Controls Verified
- **Secret Hygiene:** Zero `.env` or secret values tracked in Git; `/api/health` verified by automated canary test never to echo `process.env` secrets.
- **Session & Cookie Security:** HTTP-only `AES-256-GCM` encrypted session cookies (`SameSite=Lax`, `Secure` in `NODE_ENV=production`), `S256` PKCE state sealing, constant-time state comparison, CSRF double-submit + `Origin` checks, and `validateSafeRedirectPath` open-redirect protection.
- **API Input Validation:** Bounded coordinate ranges, safe IANA timezone regex, query length slicing, array max-length caps (`max(12)` waypoints), and non-leaking `try/catch` JSON error responses across `/api/weather` and `/api/geocode`.

---

## 7. Test Results & Live Production Verification

| Check | Command / Target | Result |
|---|---|---|
| **TypeScript (`strict`)** | `npm run typecheck` | **PASS** (`0` errors) |
| **ESLint (`src` & `tests`)** | `npm run lint` | **PASS** (`0` errors, `0` warnings) |
| **Automated Unit & Regression Suite** | `npm run test` (`vitest v5.1.2`) | **PASS — `113 / 113` tests across `22` test suites** |
| **Dependency Security Audit** | `npm audit` & `npm audit --omit=dev` | **PASS — `0` vulnerabilities** |
| **Production Build** | `npm run build` (`next build`) | **PASS — `55/55` routes compiled cleanly (`Middleware 35.9 kB`)** |
| **Live Production Read-Only Probe** | `https://tripreflow.vedantai.me` | **PASS:** `/` -> `200 OK`, `/demo` -> `200 OK`, `/api/health` -> `200 OK` (`operational`), `/api/weather` -> `200 OK` (live Open-Meteo) |

---

## 8. Remaining Incomplete Functionality & Cloud Configuration

- **Pune Static GTFS Dataset Import (`docs/GTFS_SETUP.md`):**
  - Pinned to `reclaimchennai/India_GTFS` commit `7847b21d6ca0b58b902cd08425034d82ecb8291a` (`maharashtra/pune/bus.zip` & `metro.zip`, **MIT-0**).
  - Run `npm run gtfs:import:pune` manually on EC2 to stage and verify the real archives under `data/gtfs/` (never downloaded per request, never bundled into browser JS, gitignored).
  - *Honest note:* Automated tests validate all 12 Pune scenarios against an in-memory ZIP fixture (`tests/pune-gtfs-integration.test.ts`); actual `7,011`-stop / `689`-route live archive import awaits execution with outbound GitHub access.
  - Pune Metro **Line 3** verified as **partially operational** (19/23 stations open since Nov 4, 2026); 4 pending stations (*Baner Gaon*, *Baner–Pashan Link Road*, *Bhosalenagar*, *Shivajinagar*) are excluded from active routing.
- **Exact EC2 Environment Configuration for FlightAPI Tracking (do NOT commit real keys):**
  - `FLIGHT_TRACKING_API_BASE_URL=https://api.flightapi.io/airline`
  - `FLIGHT_TRACKING_API_KEY=<server-only FlightAPI key>`
  - `FLIGHT_TRACKING_DISABLED=true` *(manual refresh only; keep disabled until ready)*
  - `FLIGHT_TRACKING_CREDIT_LIMIT=30`
  - `FLIGHT_TRACKING_EXTERNAL_USED_OFFSET=0` *(increment to account for external probes)*
  - `FLIGHT_TRACKING_TRIAL_END=2026-12-29` *(auto-blocks upstream calls after expiry unless reconfigured)*
  - Separate DynamoDB partition: `PK = PROVIDER#FLIGHTAPI_TRACKING`, `SK = TRIAL_QUOTA`.
  - *Limitations:* 30-credit trial ends `2026-12-29`; no live aircraft GPS map coordinates, no background polling, and no automatic ticket cancellation/rebooking.
- **Exact EC2 Environment Configuration for SerpApi Google Flights (do NOT commit real keys):**
  - `FLIGHT_PROVIDER_API_BASE_URL=https://serpapi.com/search.json`
  - `FLIGHT_PROVIDER_API_KEY=<server-only SerpApi key>`
  - `FLIGHT_PROVIDER_DISABLED=true` *(set `false` only when ready for live authenticated searches)*
  - `FLIGHT_PROVIDER_MONTHLY_LIMIT=250`
  - `FLIGHT_PROVIDER_EXTERNAL_USED_OFFSET=0` *(increment to reflect manual/EC2 probes run outside TripReflow)*
  - Uses separate DynamoDB partition `PK = PROVIDER#SERPAPI_FLIGHTS`, `SK = QUOTA#YYYY-MM` and `SK = CACHE#FLIGHT#<DEP>#<ARR>#<DATE>#ADT<n>#CLS<c>` (6h TTL).
  - *Limitations:* Search results do NOT include live aircraft tracking, real-time delays, or confirmed seat availability/bookings.
- **Exact EC2 Environment Configuration for RailKit (do NOT commit real keys):**
  - `RAIL_PROVIDER_API_BASE_URL=https://railkit-indian-railway-data.p.rapidapi.com`
  - `RAIL_PROVIDER_API_KEY=<server-only RapidAPI key>`
  - `RAIL_PROVIDER_DISABLED=false`
  - `RAIL_PROVIDER_MONTHLY_LIMIT=50`
  - Requires active `DYNAMODB_MAIN_TABLE` (already operational on EC2) for atomic cross-request monthly quota tracking (`PK = PROVIDER#RAILKIT`, `SK = QUOTA#YYYY-MM`) and 24h schedule caching (`SK = CACHE#BETWEEN#<FROM>#<TO>#<DD-MM-YYYY>`).
- **11 Unverified RailKit Endpoints (Disabled Pending Official Provider Documentation & Schemas):** `train_info`, `live_tracking`, `live_tracking_v2`, `station_live`, `station_timetable`, `seat_availability`, `train_history`, `fare_lookup`, `train_delays`, `live_train_map`, `cancelled_trains`.
- **Provider Terms Reminder:** Confirm RailKit/RapidAPI redistribution & commercial usage terms before enabling public live rail queries beyond authenticated account owners.
- **Ready in Code on `development/production-completion` (Pending Merge & EC2 Deploy):**
  - Phase 1 full DynamoDB UI workspaces, `PutCommand` key-spread hardening, internal DB key sanitization, sidebar label polish, first-mile `712m` wait scheduling fix, HeiGIT OpenRouteService POST GeoJSON (`f8aef8c`), and RailKit Indian Railway Data schedule adapter.
- **Requires External APIs / Future Milestones (See [API_REQUIREMENTS.md](./API_REQUIREMENTS.md)):**
  - Licensed live Indian Railways schedules & running status, GTFS-RT suburban/metro feeds, ONDC/GDS bus APIs, Amadeus/Duffel flight APIs, OpenRouteService key (currently keyless rate-limited OSRM fallback), live road traffic, Amazon Bedrock AI Copilot, Amazon S3 + OCR ticket parsing, and Amazon SNS email/SMS dispatch.
- **Note on Live Server Preservation:** Per operational instructions, `main` and the live EC2 instance were **not** modified or redeployed automatically.

---

## 9. Recommended Next Development Phase

1. **Merge & Deploy `development/production-completion` (after owner QA):** Review PR into `main`, run `./deploy/update.sh` on EC2, and run live authenticated smoke checks across `/plan` → Save Journey → `/journeys` → `/expenses` → `/settings` (Emergency Contacts) → Logout/Login against production DynamoDB.
2. **Connect First Authorized Transit & Road Routing Keys (`Phase 2`):** Add a free OpenRouteService API key (`ROAD_ROUTING_API_KEY`) for guaranteed road geometry quota, then wire licensed rail/flight/GTFS-RT feeds into `src/lib/providers/`.
3. **Enable Event-Driven Alerts & Live AI (`Phase 3`):** Provision optional EventBridge Scheduler + Lambda + SNS alerts and enable Amazon Bedrock (`BEDROCK_MISSION_MODEL_ID`) + S3 ticket extraction in `/documents`.
