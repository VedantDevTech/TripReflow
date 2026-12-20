# TripReflow — Architecture Decision Records (ADRs)

## ADR-001: Next.js App Router on Port 3001 Without Static Export
- **Context:** TripReflow requires an interactive, responsive Phase 1 web application while remaining ready for server-side AWS Cognito callbacks, Bedrock streaming endpoints, and EC2 deployment alongside potential local applications running on port 3000.
- **Decision:** Use Next.js 15 App Router with TypeScript strict mode configured to run on `-p 3001` (`dev` and `start`), preserving full Node.js server runtime capability (no `output: 'export'`).
- **Consequences:** Co-exists cleanly with any port 3000 service during development and deploys directly to AWS EC2 with PM2/systemd/Docker + Nginx/ALB.

## ADR-002: Pure Deterministic Transfer & Risk Arithmetic Separated from React UI
- **Context:** The core Winter Hacks "Fog Mode" problem requires accurate transfer margin calculations across delays, platform transfer durations, midnight date boundaries, weather conditions, and missing telemetry—without inventing arbitrary probability numbers.
- **Decision:** Implement all transfer arithmetic in pure TypeScript modules (`src/features/simulation/transfer-engine.ts`) using integer minute-offset math from journey anchor midnight, explicitly handling next-day (`+1 day`) rollovers and returning typed status grades (`safe`, `tight`, `high_risk`, `missed`, `insufficient_data`).
- **Consequences:** 100% deterministic, auditable by passengers, and verifiable via automated Vitest unit tests (`tests/transfer-engine.test.ts`).

## ADR-003: Bundled Geist Font Package Instead of Remote Build-Time Font Fetching
- **Context:** Remote Google Font downloads during `next build` can fail in restricted CI/CD or air-gapped build environments and introduce external build dependencies.
- **Decision:** Use the official `geist` package (`GeistSans` and `GeistMono`) bundled locally in `node_modules`, paired with `tabular-nums` utility classes for schedules, countdowns, and INR currency values.
- **Consequences:** Zero external network calls during production builds, zero layout shift (CLS), and crisp typographic precision.

## ADR-004: Accessible Brand Color Pairing on Light Surfaces
- **Context:** Our vibrant Travel Teal (`#00B8A9`) has a contrast ratio of `~2.45:1` against Pure White (`#FFFFFF`), which is great for graphical strokes on dark cards or thick vector accents, but insufficient for body/badge text under WCAG AA (`4.5:1`).
- **Decision:** Pair `#00B8A9` (graphical accents & dark-mode/navy highlights) with `brand-tealAccessible` (`#007F75`, contrast `4.86:1` on white) and `brand-tealDeep` (`#00665E`, contrast `6.75:1` on white) whenever teal is used for readable text or semantic labels on light backgrounds.
- **Consequences:** Preserves the unmistakable TripReflow brand palette while meeting strict accessibility standards.

## ADR-005: Transparent Demonstration Data Boundaries & Honest Auth Entry
- **Context:** Hackathon and early-stage SaaS products lose credibility when they present hardcoded mocks as live railway telemetry or simulate fake logins.
- **Decision:** Store all Phase 1 schedules, fares, and itineraries in `src/data/demo/` with explicit `isIllustrativeDemo: true` metadata, badge interactive demos clearly in the UI, explain unsupported search cities honestly, and present configuration-aware authentication entry pages alongside frictionless one-click Guest Demo access (`/demo`).
- **Consequences:** High engineering trustworthiness for judges, users, and future enterprise partners.
