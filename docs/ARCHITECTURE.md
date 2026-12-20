# TripReflow — System & Cloud Architecture

## 1. Architectural Principles

1. **Strict Separation of Concerns:**
   - **Domain & Calculation Layer (`src/features/*/engine`, `src/types/`):** Pure, deterministic TypeScript functions for transfer margin computation, midnight-crossing time math, connection risk grading, and route comparison sorting. Zero React or DOM coupling; 100% unit-testable with Vitest.
   - **Data & Provider Layer (`src/data/demo/`, `src/lib/providers/`, `src/lib/aws/`):** Clean separation between curated Phase 1 demonstration datasets and future external provider/AWS SDK adapters. Visual components never hardcode schedule fares, delays, or itineraries.
   - **Presentation Layer (`src/components/`, `src/app/`):** Accessible, modular React components built with Tailwind CSS, Radix UI primitives (`shadcn/ui` architecture), and `motion/react` respecting `prefers-reduced-motion`.
2. **Honest Telemetry & Explainability:**
   - Never fabricate probability percentages (e.g., no fake `"87.4% chance"`).
   - Every connection calculation exposes exact arithmetic (`Effective Arrival`, `Effective Departure`, `Required Transfer`, `Remaining Margin`) alongside explicit `DataConfidence` states (`live`, `recent`, `stale`, `insufficient`).
3. **Server-Capable Deployment Model:**
   - Built on Next.js App Router (`next start -p 3001`) suitable for **AWS EC2** reverse-proxied behind Nginx/ALB or containerized deployment—explicitly avoiding `output: 'export'` so Route Handlers, Server Actions, and SSR remain first-class citizens.
   - Configured on **port 3001** by default so local co-located services on port 3000 remain untouched.

---

## 2. Repository Directory Structure

```text
tripreflow/
├── docs/                           # Living engineering & product documentation
│   ├── PRODUCT_BLUEPRINT.md        # All 27 modules & product vision
│   ├── ARCHITECTURE.md             # System & AWS cloud design
│   ├── DESIGN_SYSTEM.md            # Visual tokens, typography & UX rules
│   ├── DEVELOPMENT_PROGRESS.md     # Module-by-module status matrix
│   ├── API_INTEGRATIONS.md         # External provider & AWS contracts
│   └── DECISIONS.md                # Architecture Decision Records (ADRs)
├── public/
│   └── brand/                      # Static SVG brand marks & favicon assets
│       ├── logo-horizontal-light.svg
│       ├── logo-horizontal-dark.svg
│       ├── logo-mark.svg
│       └── favicon.svg
├── src/
│   ├── app/                        # Next.js App Router pages & layouts
│   │   ├── (auth)/                 # /login, /signup, /forgot-password
│   │   ├── demo/                   # Standalone interactive guest sandbox
│   │   ├── privacy/                # Informational privacy policy
│   │   ├── terms/                  # Informational terms of service
│   │   ├── layout.tsx              # Root layout, Geist fonts, metadata
│   │   ├── page.tsx                # Public landing experience (13 sections)
│   │   └── globals.css             # CSS custom properties (light + dark tokens)
│   ├── components/
│   │   ├── branding/               # Reusable <TripReflowLogo /> & <BrandMark />
│   │   ├── landing/                # Composed landing sections (Hero, Search, etc.)
│   │   ├── layout/                 # Sticky Navbar, Mobile Drawer, Footer
│   │   ├── shared/                 # Badges, SectionHeaders, ModeIcons, DemoBanner
│   │   └── ui/                     # Reusable shadcn/ui primitives (Button, Slider, etc.)
│   ├── config/
│   │   ├── navigation.ts           # Canonical nav items, footer links & route registry
│   │   └── site.ts                 # Product identity, taglines & environment flags
│   ├── data/
│   │   └── demo/                   # Structured demonstration datasets (INR, IST)
│   │       ├── stations.ts         # Searchable Indian cities, stations & hubs
│   │       ├── search-routes.ts    # Interactive journey search results
│   │       ├── fog-simulator.ts    # Official Fog Mode journey & recovery options
│   │       ├── multimodal.ts       # 6-mode door-to-door comparison dataset
│   │       ├── mission-planner.ts  # IIT Bombay -> Coditas Pune founder itinerary
│   │       ├── digital-twin.ts     # Normal vs. Disrupted Digital Twin timelines
│   │       ├── dashboard.ts        # Realistic live dashboard preview state
│   │       └── content.ts          # Problem stories, signature features, steps, FAQ
│   ├── features/
│   │   ├── assistant/              # Module 02 & 13: AI Mission Planner & Copilot
│   │   ├── journeys/               # Module 01, 03, 07, 12: Digital Twin & Planner
│   │   ├── recovery/               # Module 05, 06, 26: Recovery & Decision Window
│   │   ├── routing/                # Module 19, 20, 22: Search & Multimodal Filtering
│   │   ├── simulation/             # Module 04, 09, 11: Transfer & Risk Engine
│   │   └── weather/                # Module 10: Fog & Visibility penalty logic
│   ├── hooks/                      # Custom hooks (scroll spy, reduced motion)
│   ├── lib/
│   │   ├── aws/                    # Typed server-side AWS service boundary stubs
│   │   ├── providers/              # Transport & weather provider interfaces
│   │   ├── utils/                  # cn(), INR formatting, IST date/time formatters
│   │   └── validation/             # Zod schemas for Journey Search & Auth forms
│   └── types/                      # Strict domain TypeScript definitions
└── tests/                          # Vitest unit suites for calculation & routing logic
```

---

## 3. Target AWS Cloud Architecture (Phase 2 & Phase 3 Ready)

```mermaid
flowchart LR
    Client["Web & Mobile Browser"] --> ALB["AWS ALB / Nginx"]
    ALB --> EC2["Next.js App Server (AWS EC2 :3001)"]
    EC2 --> Cognito["Amazon Cognito (Auth & Google OAuth)"]
    EC2 --> DDB["Amazon DynamoDB (Journeys & Shared Transit Cache)"]
    EC2 --> Bedrock["Amazon Bedrock (Mission Planner & Copilot)"]
    EC2 --> S3["Amazon S3 (Ticket Documents)"]
    EB["Amazon EventBridge (Polling Scheduler)"] --> Lambda["AWS Lambda (Delay & Fog Evaluator)"]
    Lambda --> Providers["Authorized Transit APIs & Open-Meteo"]
    Lambda --> SQS["Amazon SQS (Delay Propagation Queue)"]
    SQS --> DDB
    Lambda --> SNS["Amazon SNS (Passenger Threshold Alerts)"]
    EC2 --> CW["Amazon CloudWatch (Metrics & Structured Logs)"]
```

### Security & Credential Boundaries
- All AWS clients under `src/lib/aws/` include `server-only` runtime checks or execute strictly in server contexts.
- Only safe public configuration (`NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_APP_ENV`, `NEXT_PUBLIC_OSM_TILE_URL`, `NEXT_PUBLIC_ENABLE_DEMO_MODE`) is readable on the client.
- Authentication screens in Phase 1 validate input client-side with Zod + React Hook Form and transparently communicate when Amazon Cognito / Google OAuth environment variables are not configured—never simulating fake sessions or storing credentials locally.

---

## 4. Core Deterministic Transfer Risk Formula

Given connecting legs $L_1$ and $L_2$ anchored on scheduled timestamps (supporting multi-day / midnight crossover via absolute epoch or minute-offset arithmetic):

$$\text{EffectiveArrival}(L_1) = \text{ScheduledArrival}(L_1) + \Delta_{\text{delay}}(L_1)$$

$$\text{EffectiveDeparture}(L_2) = \text{ScheduledDeparture}(L_2) + \Delta_{\text{delay}}(L_2)$$

$$\text{AvailableTransfer} = \text{EffectiveDeparture}(L_2) - \text{EffectiveArrival}(L_1)$$

$$\text{EffectiveRequiredTransfer} = \text{BasePlatformTransfer} + \Delta_{\text{weatherPenalty}}$$

$$\text{RemainingBuffer} = \text{AvailableTransfer} - \text{EffectiveRequiredTransfer}$$

Note: In the standard What-If Simulator acceptance mode (clear weather / zero extra weather transfer penalty), $\text{EffectiveRequiredTransfer} = \text{BasePlatformTransfer}$, yielding the exact canonical formula:

$$\text{RemainingBuffer} = \text{EffectiveDeparture}(L_2) - \text{EffectiveArrival}(L_1) - \text{RequiredTransferDuration}$$

Verified baseline scenarios (`Train 1 arrival 09:30`, `Train 2 departure 10:30`, `Required transfer 20m`):
- $\Delta_1 = 0, \Delta_2 = 0 \implies 10\text{:30} - 09\text{:30} - 20 = +40\text{ min buffer}$ (**Safe**)
- $\Delta_1 = 90, \Delta_2 = 0 \implies 10\text{:30} - 11\text{:00} - 20 = -50\text{ min}$ (**50 min shortfall / Missed**)
- $\Delta_1 = 90, \Delta_2 = 120 \implies 12\text{:30} - 11\text{:00} - 20 = +70\text{ min buffer}$ (**Safe**)
