# TripReflow — Development Progress & Engineering Audit Ledger

**Repository:** `https://github.com/VedantDevTech/TripReflow.git`  
**Default Branch:** `main`  
**Last Updated:** 2026-12-20 (IST — Phase 2B Checkpoint 2: Station Matching, Cognito Auth Architecture & DynamoDB Repository)

This living engineering report is updated on every meaningful push and audited against actual source code. Status tags strictly distinguish:
`Completed` • `In progress` • `Planned` • `Simulated` • `Requires external API` • `Tested`

> **Transparency Principle:** External cloud services (Amazon Cognito User Pools, Google OAuth Federation, Amazon DynamoDB) have complete production-oriented SDK code implemented and unit-tested locally for security/isolation invariants, and are explicitly classified as `Requires external API` until real AWS credentials and User Pool / Table IDs are supplied in `.env.local` or EC2 environment variables.

---

## 1. Current Development Phase

- **Phase 2B — Authentication, Onboarding, SaaS Dashboard, Guest Scenarios & Routing Corrections (`In progress`)**
  - **Milestone 1 (`Completed`, `Tested`):** Structured 7-category station/location matching fixing all Nexa review findings (`33202db`).
  - **Milestone 2 & 3 (`Completed`, `Tested`, `Requires external API` for live Cognito/DynamoDB traffic):** Production-oriented Amazon Cognito authentication routes (Email/Password, 6-digit verification, resend cooldown, Forgot/Reset Password, Google OAuth PKCE callback at `/api/auth/callback/cognito`, AES-256-GCM HTTP-only session cookies, token refresh, CSRF & open-redirect protection), upgraded auth UX, Edge route protection middleware, and typed AWS SDK v3 DynamoDB single-table repository with strict Cognito `sub` ownership enforcement.
  - **Milestones 4–8 (`In progress`):** 4-step Onboarding wizard, responsive SaaS Dashboard shell & all sidebar routes, Settings with persistent Light/Dark/System themes, Scenario A & B Guest Demo judge workspace, and AWS/Auth/Database setup guides.

---

## 2. Completed Features

- **Structured 7-Category Station & Location Matching (`Completed`, `Tested`):**
  - Distinguishes `city`, `railway_station`, `bus_terminal`, `airport`, `metro_station`, `locality`, and `interchange` (`src/data/demo/stations.ts`, `src/features/routing/route-engine.ts`).
  - Exact matching by ID, normalized name, station code, and alias; partial matching restricted strictly to autocomplete (`suggestLocations`).
  - Unknown inputs (`Puneville`) return explicit `unknown_location` and never silently resolve to `Pune`.
  - Station-specific searches (`Pune Airport`, `Pune Junction`) respect the selected terminal (never mixing unrelated `Swargate` bus departures into `Pune Junction`), while separating nearby city terminals into `nearbyAlternatives` with connecting transport mode, minutes, and INR cost.
- **Production-Oriented Amazon Cognito Authentication Architecture (`Completed`, `Tested` locally, `Requires external API` for live pool):**
  - Official `@aws-sdk/client-cognito-identity-provider` server integration (`src/lib/auth/cognito.ts`) supporting `SignUpCommand`, `ConfirmSignUpCommand`, `ResendConfirmationCodeCommand`, `InitiateAuthCommand` (`USER_PASSWORD_AUTH` & `REFRESH_TOKEN_AUTH`), `ForgotPasswordCommand`, `ConfirmForgotPasswordCommand`, `GlobalSignOutCommand`, and OAuth 2.0 Authorization Code + `S256` PKCE exchange.
  - Confirmed Cognito OAuth callback handler at `/api/auth/callback/cognito` (`http://localhost:3001/api/auth/callback/cognito` locally and `https://tripreflow.velourastores.in/api/auth/callback/cognito` in production).
  - Encrypted HTTP-only session cookies (`tripreflow_session`) using `jose` `A256GCM` JWE (`12h` standard / `30d` Remember-Me), Cognito JWKS ID-token verification, double-submit CSRF cookie + `Origin` verification, and open-redirect sanitization (`validateSafeRedirectPath`).
  - Edge Middleware (`src/middleware.ts`) protecting authenticated workspace paths while keeping `/`, `/demo`, `/login`, `/signup`, `/forgot-password`, `/privacy`, and `/terms` public.
- **Upgraded Split-Screen Authentication UX (`Completed`, `Tested`):**
  - Registration (`Full name`, `Email`, `Password` with live strength meter & visibility toggle, `Confirm password`, `Terms & Privacy` acceptance, 6-digit verification code step, 45s resend cooldown, clear verified state).
  - Login (`Email`, `Password` toggle, `Remember me`, `Forgot password`, `Continue with Google`, `Guest Demo`, automatic switch to verification code entry on `EMAIL_NOT_VERIFIED`).
  - Forgot Password (`Email` request step → `6-digit code` + `New password` with strength meter + `Confirm password` reset step).
  - Honest disabled actions with concise message when Cognito env vars are absent; zero local password storage or credential logging.
- **Typed Amazon DynamoDB Single-Table Repository & Isolated Demo Store (`Completed`, `Tested`, `Requires external API` for live table):**
  - AWS SDK v3 `@aws-sdk/lib-dynamodb` repository (`src/lib/db/dynamodb-repository.ts`) covering User Profiles, Travel Preferences, Journeys, Journey Segments, Recovery Alternatives, Notifications, Expenses, and Journey History.
  - Every private read/write enforces `assertAccountOwnership(callerSub)` + DynamoDB `ConditionExpression` checks; throws `DatabaseNotConfiguredError` (`503`) when `DYNAMODB_MAIN_TABLE` is unset so real user information is never saved to the demo store.
  - Provisioning template prepared in `infra/dynamodb-table.cloudformation.yaml` (no paid AWS resources deployed).
- **Phase 1 + Nexa Audit + Phase 2A Landing Page & Core Deterministic Engines (`Completed`, `Tested`):** Preserved intact.

---

## 3. Features In Progress

- Personalized 4-step Onboarding flow (`/onboarding`) and Settings & Profile (`/settings`) with persistent `light` / `dark` / `system` theme provider.
- Complete responsive SaaS Dashboard shell (collapsible desktop sidebar with icon tooltips, mobile drawer + bottom nav) and all 17 sidebar workspace routes (`/dashboard`, `/plan`, `/mission-planner`, `/routes`, `/live-journey`, `/weather`, `/recovery`, `/simulator`, `/assistant`, `/journeys`, `/documents`, `/expenses`, `/groups`, `/community`, `/notifications`, `/settings`, `/help`).
- Guest Demo Judge Workspace (`/demo`) with interactive Scenario A (Official Fog Mode) & Scenario B (IIT Bombay → Home → Google Hackathon Pune).
- AWS, Cognito, and DynamoDB setup documentation (`docs/AWS_SETUP.md`, `docs/AUTH_SETUP.md`, `docs/DATABASE_SETUP.md`) and `.env.example` updates.

---

## 4. Modified Files (Phase 2B Milestones 1–3)

- `package.json`, `package-lock.json` — Installed `@aws-sdk/client-cognito-identity-provider`, `@aws-sdk/client-dynamodb`, `@aws-sdk/lib-dynamodb`, and `jose`.
- `src/types/journey.ts`, `src/data/demo/stations.ts`, `src/data/demo/search-routes.ts`, `src/features/routing/route-engine.ts`, `src/components/landing/journey-search-section.tsx` — Structured 7-category location matching, autocomplete vs. exact lookup separation, and nearby terminal connectors.
- `src/lib/aws/config.ts` — Cognito User Pool, Hosted UI OAuth, Session Secret, and DynamoDB readiness helpers.
- `src/lib/auth/security.ts`, `src/lib/auth/session.ts`, `src/lib/auth/cognito.ts`, `src/middleware.ts` — PKCE, CSRF, safe redirects, `A256GCM` HTTP-only session cookies, JWKS verification, Cognito SDK commands, and protected route middleware.
- `src/app/api/auth/{csrf,register,verify-email,login,forgot-password,oauth/google,callback/cognito,session,logout}/route.ts` — Server-side authentication Route Handlers.
- `src/types/account.ts`, `src/lib/db/errors.ts`, `src/lib/db/dynamodb-repository.ts`, `src/lib/db/demo-provider.ts`, `src/app/api/account/{profile,preferences}/route.ts`, `infra/dynamodb-table.cloudformation.yaml` — DynamoDB single-table data layer, Cognito `sub` ownership enforcement, and isolated Guest Demo provider.
- `src/lib/validation/schemas.ts`, `src/components/shared/auth-forms.tsx`, `src/components/shared/auth-shell.tsx`, `src/app/(auth)/forgot-password/page.tsx` — Password strength meter, confirm password, terms checkbox, 6-digit verification & recovery flows, and dark-mode readiness.
- `tests/station-matching.test.ts`, `tests/auth-and-db-security.test.ts` — New Phase 2B unit & security regression tests.

---

## 5. Pending Requirements

- Onboarding wizard UI (`/onboarding`), SaaS Dashboard shell & workspace pages (`/dashboard` + sidebar routes), Scenario B IITB→Coditas interactive simulation engine, persistent theme switcher, and `AWS_SETUP.md` / `AUTH_SETUP.md` / `DATABASE_SETUP.md` (currently in active Phase 2B implementation).
- Owner-supplied AWS Cognito User Pool, Google OAuth client, and DynamoDB table credentials for live cloud testing (`Requires external API`).
- Open-Meteo, Leaflet/OpenStreetMap, authorized transit provider feeds, and Amazon Bedrock (`Requires external API` — later phases).

---

## 6. Working Frontend & API Routes

| Route | Status | Mode / Auth | Description |
|---|---|---|---|
| `/` | `200 OK` | Public | 13-section public landing page with structured station search |
| `/demo` | `200 OK` | Public Guest | Zero-login Guest Demo (upgrading to Scenario A/B workspace next) |
| `/login` | `200 OK` | Public | Split-screen Sign In wired to `/api/auth/login` & `/api/auth/oauth/google` |
| `/signup` | `200 OK` | Public | Split-screen Registration + 6-digit email verification + resend cooldown |
| `/forgot-password` | `200 OK` | Public | 2-step 6-digit password reset flow wired to `/api/auth/forgot-password` |
| `/privacy`, `/terms` | `200 OK` | Public | Legal & privacy informational pages |
| `/api/auth/*` | Active | Server Route Handlers | `csrf`, `register`, `verify-email`, `login`, `forgot-password`, `oauth/google`, `callback/cognito`, `session`, `logout` |
| `/api/account/*` | Active | Session + Ownership Protected | `profile`, `preferences` backed by DynamoDB repository |

---

## 7. Backend Implementation Status

- **Next.js 15 App Router Server (`Completed`):** Port `3001` (`-p 3001`), server-capable EC2 build.
- **Authentication & Session Layer (`Completed`, `Tested`):** AWS Cognito SDK + `jose` JWE HTTP-only cookies + Edge middleware.
- **Database Access Layer (`Completed`, `Tested`):** AWS SDK v3 DynamoDB single-table repository + CloudFormation template (`infra/dynamodb-table.cloudformation.yaml`).

---

## 8. API Integration Status

| Service / Provider | Status | Current Behavior |
|---|---|---|
| **Amazon Cognito User Pools & Google OAuth** | `Completed` (Code) / `Requires external API` (Live Pool) | Full SDK & OAuth PKCE handlers active; UI buttons stay honestly disabled until env vars are configured |
| **Amazon DynamoDB** | `Completed` (Code) / `Requires external API` (Live Table) | Typed single-table repository with ownership checks; returns explicit `503` when table env var is unset |
| **Authorized Rail / Bus / Metro / Flight APIs** | `Requires external API` | Structured 7-category demo catalog; unknown locations return explicit `unknown_location` |
| **Open-Meteo & Amazon Bedrock** | `Requires external API` | Planned for subsequent integration phases |

---

## 9. Real versus Simulated Functionality

### Real Functionality (`Completed`, `Tested`)
- 7-category structured station matching, terminal-specific route filtering, nearby terminal connector separation, date/midnight arrival-deadline math, dynamic Last Safe Decision Window, and 6-constraint recovery engine.
- Cryptographic `A256GCM` session sealing/unsealing, `S256` PKCE generation, CSRF + Origin validation, open-redirect blocking, Cognito SDK command wiring, and strict Cognito `sub` vs. `GUEST_DEMO_ISOLATED` data isolation.

### Simulated Functionality (Clearly Disclosed)
- Sample schedules, fares, and guest journeys in `src/data/demo/*` and `src/lib/db/demo-provider.ts`.

---

## 10. TypeScript Verification

- **Command:** `npm run typecheck` (`tsc --noEmit`)
- **Result:** **PASS — `0` errors.**

---

## 11. ESLint Results

- **Command:** `npm run lint` (`eslint src tests`)
- **Result:** **PASS — `0` errors, `0` warnings.**

---

## 12. Unit Test Results

- **Command:** `npm run test` (`vitest run`)
- **Result:** **PASS — `5` test files passed, `38/38` tests passed (`0` failures).**
  - `tests/transfer-engine.test.ts` (`10` passed)
  - `tests/nexa-audit-regressions.test.ts` (`10` passed)
  - `tests/navigation-and-datasets.test.ts` (`6` passed)
  - `tests/station-matching.test.ts` (`6` passed)
  - `tests/auth-and-db-security.test.ts` (`6` passed)

---

## 13. Production Build Results

- **Command:** `npm run build` (`next build`)
- **Result:** **PASS — All App Router pages, Edge middleware, and API Route Handlers compiled cleanly.**

---

## 14. Known Bugs

- **None identified.** Previous Nexa station-matching issues (`Pune Airport`, `Puneville`, `Pune Junction` vs `Swargate`) are resolved and locked by regression tests.

---

## 15. Technical Limitations

1. **External AWS Credentials Pending:** Live Cognito sign-up/sign-in and DynamoDB persistence require owner-supplied Cognito User Pool and DynamoDB table environment variables (never simulated with fake logins).
2. **Sample Transit Schedules:** Route discovery uses labeled sample corridors until live transit provider APIs are connected.

---

## 16. Next Development Steps

1. Implement Theme Provider (`light`/`dark`/`system`), 4-step Onboarding (`/onboarding`), and Settings (`/settings`).
2. Build the complete SaaS Dashboard shell, Dashboard Home analytics/digital twin, and all 17 sidebar workspace routes.
3. Upgrade `/demo` with interactive Scenario A (Official Fog Mode) and Scenario B (IIT Bombay → Google Hackathon Pune) + write `AWS_SETUP.md`, `AUTH_SETUP.md`, and `DATABASE_SETUP.md`.

---

## Appendix: 27-Module Roadmap Classification Matrix

| # | Module | Classification | Notes |
|---|---|---|---|
| 01 | Intelligent Multimodal Journey Planner | `Simulated` (Sample catalog), `Requires external API`, `Tested` | 7-category terminal matching + date/stop/deadline/fare engine |
| 02 | Natural-Language AI Mission Planner | `Simulated` (Sample preview), `Requires external API` | Live Bedrock generation planned in Phase 3 |
| 03 | Journey Digital Twin | `In progress` (DynamoDB schema `Completed`; Dashboard twin `In progress`) | Phase 2B |
| 04 | Predictive Connection Risk Engine | `Completed` (Deterministic core math), `Tested` | Live train feed planned |
| 05 | Intelligent Journey Recovery Engine | `Completed` (6-constraint validator), `Simulated` (Sample options), `Tested` | Validates stop, departure, transfer, deadline, budget & seats |
| 06 | Last Safe Decision Window | `Completed` (Dynamic per-option cutoff), `Tested` | Driven by departure, transfer, booking, reporting & uncertainty |
| 07 | Sleep & Personal Schedule Optimization | `In progress` (Scenario B interactive simulator `In progress`) | Phase 2B |
| 08 | Reverse Journey Planning | `Completed` (Date-aware `arriveBy` filter & difference), `Tested` | Full graph solver planned |
| 09 | Interactive What-If Simulator | `Completed`, `Tested` | Expanding into dashboard workspace & Scenario B |
| 10 | Winter Weather & Fog Intelligence | `Completed` (Cushion & visibility rules), `Requires external API` (Open-Meteo), `Tested` | Weather workspace route in Phase 2B |
| 11 | Data Confidence & Reliability Engine | `Completed`, `Tested` | Human-friendly live/recent/older/offline states |
| 12 | Journey Resilience Score | `Completed` (Deterministic composite index), `Tested` | Phase 1 |
| 13 | Multilingual AI Travel Copilot | `Simulated` (EN/HI/MR preview), `Requires external API` | Phase 3 |
| 14 | Ticket & Travel Document Intelligence | `Planned`, `Requires external API` | Workspace preview in Phase 2B; extraction in Phase 3 |
| 15 | Family & Group Journey Management | `In progress` (Multi-passenger fare & seat checks `Completed`, `Tested`) | Workspace preview in Phase 2B |
| 16 | Community Disruption Intelligence | `Planned` | Workspace preview in Phase 2B |
| 17 | Travel Financial Intelligence | `In progress` (DynamoDB Expense schema + group fare math `Completed`, `Tested`) | Dashboard Recharts breakdown in Phase 2B |
| 18 | Smart Notifications & Offline Access | `In progress` (DynamoDB Notification schema `Completed`; SNS `Requires external API`) | Notifications center in Phase 2B |
| 19 | Multi-Hop Interconnected Route Discovery | `Simulated` (Sample hub routes + stopover filter), `Requires external API`, `Tested` | Exact hub/terminal matching verified |
| 20 | Multimodal Transportation Comparison | `Completed` (Interactive UI), `Simulated` (Sample fares), `Tested` | Phase 1/2A |
| 21 | Nearby Transportation Hub Discovery | `Completed` (Nearby terminal connector time/cost separation), `Simulated` (Sample connectors), `Tested` | Verified by `tests/station-matching.test.ts` |
| 22 | Door-to-Door Cost & Time Optimization | `Completed` (Preference & per-vehicle/seat ranking), `Tested` | Phase 1 |
| 23 | Live Transportation Data Aggregation | `Planned`, `Requires external API` | Phase 3 |
| 24 | Shared Failure Detection for Backup Routes | `In progress` (`tracksSecondTrainDelay` modeled; corridor block correlation `Planned`) | Phase 2B/3 |
| 25 | Minimum Constraint Relaxation | `In progress` (Closest-option arrival/budget difference reporting `Completed`, `Tested`) | Phase 3 |
| 26 | Stay Aboard vs. Intermediate Station Switching | `Completed` (Checkpoint reachability & Kalyan/Dadar vs Terminal math), `Simulated` (Sample route), `Tested` | Phase 1/2A |
| 27 | Journey Change History & Explanation | `In progress` (DynamoDB History event repository `Completed`) | Dashboard activity feed in Phase 2B |
