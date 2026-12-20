<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./public/brand/logo-horizontal-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="./public/brand/logo-horizontal-light.svg" />
  <img alt="TripReflow Original Brand Logo" src="./public/brand/logo-horizontal-light.svg" width="280" />
</picture>

# TripReflow

### **Plans Change. Journeys Continue.**
*No Direct Route Doesn't Mean No Journey.*

**AI-Powered Multimodal Journey Planning, Schedule Optimization and Predictive Disruption Recovery Platform**

Built for **AWS × WeMakeDevs Winter Hacks 2026**

[![Live Production URL — Pending EC2 Verification](https://img.shields.io/badge/Live_Platform_(EC2_Pending_Verification)-tripreflow.vedantai.me-2563EB?style=for-the-badge&logo=amazonaws&logoColor=white)](https://tripreflow.vedantai.me)
[![Guest Judge Demo — No Sign-Up Needed](https://img.shields.io/badge/Instant_Guest_Demo_(No_Login)-tripreflow.vedantai.me%2Fdemo-00B8A9?style=for-the-badge&logo=googlemaps&logoColor=white)](https://tripreflow.vedantai.me/demo)

[![Next.js 15](https://img.shields.io/badge/Next.js-15.3_(App_Router)-081B33?style=flat-square&logo=nextdotjs)](https://nextjs.org/)
[![TypeScript 5.8](https://img.shields.io/badge/TypeScript-5.8_(Strict)-2563EB?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Open-Meteo](https://img.shields.io/badge/Weather-Open--Meteo_Live_API-0F766E?style=flat-square&logo=icloud&logoColor=white)](https://open-meteo.com/)
[![Leaflet Maps](https://img.shields.io/badge/Maps-Leaflet_%2B_OSM_WGS84-16A34A?style=flat-square&logo=openstreetmap&logoColor=white)](https://leafletjs.com/)
[![Vitest](https://img.shields.io/badge/Vitest-64%2F64_Passing_(11_Suites)-059669?style=flat-square&logo=vitest&logoColor=white)](./tests)
[![Deployment Status](https://img.shields.io/badge/EC2_Deployment_Suite-Ready_(Pending_Live_Verification)-F59E0B?style=flat-square&logo=ubuntu&logoColor=white)](./docs/EC2_DEPLOYMENT.md)

> **Deployment Transparency Note:** Production Ubuntu EC2, Nginx, PM2, and Certbot scripts are complete in [`deploy/`](./deploy) and configured for **`https://tripreflow.vedantai.me`** and **`https://tripreflow.vedantai.me/demo`**. Deployment status remains marked **Pending Verification** until the EC2 instance is brought live and verified. Locally, the full platform runs immediately on `http://localhost:3001` and `http://localhost:3001/demo`.

</div>

---

## Table of Contents

1. [Official Problem Statement — Fog Mode](#1-official-problem-statement--fog-mode)
2. [Founder Inspiration (December 18 Story)](#2-founder-inspiration-december-18-story)
3. [Problem Explanation](#3-problem-explanation)
4. [Our Solution](#4-our-solution)
5. [Interactive Demonstration Instructions (For Judges)](#5-interactive-demonstration-instructions-for-judges)
6. [Core Innovations](#6-core-innovations)
7. [Multimodal Transportation Support](#7-multimodal-transportation-support)
8. [Features & 27-Module Implementation Status](#8-features--27-module-implementation-status)
9. [Real-World Journey Examples](#9-real-world-journey-examples)
10. [Technical Architecture (Implemented vs. Proposed AWS)](#10-technical-architecture-implemented-vs-proposed-aws)
11. [Application Workflow Diagrams](#11-application-workflow-diagrams)
12. [Journey Recovery, Mission, Weather & Founder Workflows](#12-journey-recovery-mission-weather--founder-workflows)
13. [Technology Stack](#13-technology-stack)
14. [AWS Services Matrix](#14-aws-services-matrix)
15. [Algorithms & Engineering Challenges](#15-algorithms--engineering-challenges)
16. [Testing & Verification](#16-testing--verification)
17. [Local Installation Instructions](#17-local-installation-instructions)
18. [Environment Configuration](#18-environment-configuration)
19. [AWS EC2 Production Deployment Instructions](#19-aws-ec2-production-deployment-instructions)
20. [Impact & Benefits](#20-impact--benefits)
21. [Scalability](#21-scalability)
22. [Business Model](#22-business-model)
23. [Future Scope](#23-future-scope)
24. [Limitations & Data Transparency](#24-limitations--data-transparency)

---

## 1. Official Problem Statement — Fog Mode

During Indian winter travel, a passenger books **two connecting trains** to reach home. While en route, the **first train begins running late** in dense morning fog.

Traditional booking apps treat each PNR in isolation. The passenger is left guessing:
- *Will I still make my platform transfer if Train 1 arrives 45 or 90 minutes late—or is Train 2 also delayed?*
- *When is the exact last minute I can switch plans before backup options depart?*
- *Should I stay aboard to the terminal, or get off early at an intermediate junction to intercept my connection?*

<p align="center">
  <img src="./public/brand/readme-fog-corridor.svg" alt="Official Fog Mode and Intermediate Station Bypass Diagram" width="100%" />
</p>

**TripReflow solves the Fog Mode challenge** by tracking both connecting legs simultaneously, factoring in platform transfer times, live corridor weather exposure, and data freshness, alerting passengers before their **Last Safe Decision Window** closes, and validating reachable, budget-aware alternatives.

---

## 2. Founder Inspiration (December 18 Story)

TripReflow grew directly out of a real student travel dilemma on **December 18**:

On December 18, a student attending **IIT Bombay Techfest** wanted to stay for the **EDM night ending at 10:00 PM** in Mumbai and still report to the **Google Gemini Sprint at Coditas, Pune**, the next morning by **8:45 AM**—all while stopping home briefly to sleep, freshen up, and stay within a **₹1,500 student budget**.

<p align="center">
  <img src="./public/brand/readme-founder-mission.svg" alt="December 18 Founder Journey Chain from IIT Bombay to Coditas Pune" width="100%" />
</p>

The journey required **nine tightly linked stages**:
1. **IIT Bombay Campus** (Techfest EDM night ending at 10:00 PM)
2. **Auto-rickshaw** to Kanjurmarg Railway Station
3. **Mumbai Suburban Local Train** to Thane Junction
4. **Overnight Express Train** to Pune Junction
5. **Auto-rickshaw** to Home (Pune)
6. **Sleep & Personal Preparation** (protected rest window)
7. **PMPML City Bus** to Metro Feeder
8. **Pune Metro** toward Kalyani Nagar
9. **Last-mile Auto** to **Coditas, Pune** before the **8:45 AM** reporting cutoff

A single delay—the concert running 90 minutes late, winter fog slowing the express train, or a missed morning alarm—could break the entire chain. That experience inspired TripReflow to treat travel not as isolated tickets, but as one **living door-to-door schedule** balancing **connections, deadlines, budget, and human rest**.

---

## 3. Problem Explanation

| Travel Failure Mode | Why Legacy Booking Apps Fail | How Travellers Pay the Price |
|---|---|---|
| **1. "No Direct Route Found"** | Point-to-point search engines only query a single mode or direct terminal pair. | Passengers miss faster or cheaper Train + Bus, Local + Express, or Cab + Flight combinations via nearby hubs. |
| **2. Silent Missed Winter Connections** | Tickets do not watch each other; station exit, foot-overbridge, and fog buffers are ignored. | Travellers arrive at the terminal 10 minutes after their onward train departs—losing non-refundable fares. |
| **3. Broken Commitments, Budgets & Sleep** | Transit apps know nothing about an 8:45 AM reporting deadline, a ₹1,200 wallet limit, or needing 4 hours of sleep. | Panic cab bookings blow student budgets or force unsafe, zero-sleep overnight scrambles. |

---

## 4. Our Solution

**TripReflow** unifies four capabilities inside a single TravelTech platform:

1. **Interconnected Multimodal Route Discovery:** Synthesizes door-to-door routes across railways, suburban locals, metro, buses, flights, cabs, autos, and walking—respecting station-vs-city precision and mandatoryarrival deadlines.
2. **Predictive Connection & Fog Intelligence:** Computes exact transfer margins across midnight rollovers, pairs itinerary timestamps with **live Open-Meteo visibility/fog telemetry**, and calculates alternative-specific **Last Safe Decision Windows**.
3. **Feasibility-Checked & Budget-Protected Recovery:** Never recommends an already-departed bus or train, separates fixed-schedule services from on-demand cabs, flags shared upstream failures, compares **Stay Aboard vs. Intermediate Switch**, and blocks over-budget auto-application without explicit traveller approval.
4. **Personal Schedule & Rest Optimization:** Protects home turnarounds, calculates remaining sleep windows and wake-up alarms dynamically, and shows clear before-and-after itinerary trade-offs.

---

## 5. Interactive Demonstration Instructions (For Judges)

Judges can test every implemented module **immediately without creating an account**:

- **Guest Judge Workspace (Production Target):** `https://tripreflow.vedantai.me/demo` *(or `http://localhost:3001/demo` locally)*
- **Public Interactive Landing Page:** `https://tripreflow.vedantai.me` *(or `http://localhost:3001` locally)*

### 4-Step Judge Walkthrough (`~2.5 minutes`)

| Step | Where to Click | What to Test & Verify |
|---|---|---|
| **1. Official Fog Mode** | Open `/demo` → **Scenario A: Official Fog Mode** | Drag **Train 1 Delay** from `0m` (`+40m` safe buffer) → `90m` (`missed by 50m`) → set **Train 2 Delay** to `120m` (`+70m` restored buffer). Inspect the **Last Safe Decision Window** and click **Kalyan → Vasai Road** bypass. |
| **2. Founder Dec 18 Mission** | Click **Scenario B: IIT Bombay → Coditas Hackathon** | Click preset **EDM +90m**: verify Thane arrival (`00:23`) rejects the `00:10` bus as **Already Departed** and advances to the immutable `00:45` bus. Lower budget to `₹1,200` to trigger the **Pre-Selection Budget Gate** (`₹60` over budget—requires explicit approval). |
| **3. Live Weather & Maps** | Switch top toggle to **Full SaaS Dashboard** → **Weather Intelligence** / **Live Journey** | Inspect **live Open-Meteo** temperature, visibility (km), humidity, wind, Recharts hourly curves, and interactive **Leaflet WGS84 maps** with schematic corridor polylines and station popups. |
| **4. Station Precision & Recovery** | Open **Plan Journey** & **Recovery Center** | Search `Pune Airport` vs `Pune Junction` vs `Puneville` to see structured 7-category location matching, and filter backup routes by **Within Budget**, **Before Deadline**, and **Independent Feeders**. |

---

## 6. Core Innovations

| Innovation | Engineering Capability | Current Status |
|---|---|---|
| **Journey Digital Twin** | Synchronizes connected legs, scheduled vs. predicted times, transfer cushions, and map markers. | `Implemented` (Demo transit data + live weather) |
| **Predictive Connection Risk** | Evaluates net transfer margin across midnight rollovers (`safe`, `tight`, `at_risk`, `missed`, `unverified`). | `Implemented` |
| **Last Safe Decision Window** | Dynamic cutoff per backup option accounting for exit, transfer, walk, boarding buffer, and booking cutoff. | `Implemented` |
| **Intelligent Recovery Engine** | Validates earliest reachable boarding time against immutable scheduled departures. | `Implemented` |
| **Intermediate Station Recovery** | Evaluates alighting early (e.g., Kalyan Junction → Vasai Road) to re-intercept an onward train. | `Implemented` |
| **Multi-Hop Route Discovery** | Connects multiple modes across intermediate hubs when direct services are absent or infeasible. | `Implemented` (Curated corridor dataset) |
| **Minimum Vehicle Changes** | Dedicated route preference ranking minimizing interchanges for luggage or family comfort. | `Implemented` |
| **Door-to-Door Cost Comparison** | Aggregates rail/bus/flight fares with first-mile and last-mile cab/auto estimates in INR (`₹`). | `Implemented` (Illustrative fares) |
| **Sleep Optimization** | Computes net rest window at home, wake-up alarm time, and rest loss under late-night delays. | `Implemented` |
| **Reverse Journey Planning** | Enforces hard arrival deadlines (e.g., `08:45 AM`), separating infeasible routes with exact shortfall minutes. | `Implemented` |
| **Weather Intelligence** | Live server-side Open-Meteo integration + prototype visibility/fog/wind/rain risk classification. | `Implemented` (Live API) |
| **Data Confidence Engine** | Adjusts uncertainty buffers when telemetry freshness degrades (`live`, `recent`, `stale`, `offline`). | `Implemented` |
| **Journey Resilience Score** | Composite `0–100` score reflecting transfer cushions, independent backups, and weather exposure. | `Implemented` |
| **Shared Failure Detection** | Flags backup routes that depend on the same disrupted upstream feeder train. | `Implemented` |
| **Minimum Constraint Relaxation** | Surfaces over-budget or tight-deadline trade-offs transparently instead of hiding near-feasible recoveries. | `Implemented` |
| **Stay Aboard vs. Switch** | Side-by-side comparison between staying on the delayed train to terminal vs. switching early. | `Implemented` |
| **Personal Commitment Planning** | Preserves fixed event end times, mandatory home stops, and morning reporting deadlines. | `Implemented` |
| **Budget Protection** | Pre-selection cost delta validation that blocks automatic application of over-budget recovery plans. | `Implemented` |
| **Journey Change History** | Chronological audit log recording every delay simulation and recovery switch with clear reasons. | `Implemented` |

---

## 7. Multimodal Transportation Support

TripReflow's type system, routing engine, map symbology, and 10-domain provider registry (`src/lib/providers/`) model **10 Indian transportation modes**:

| Mode | Corridor Role | Current Data Layer |
|---|---|---|
| **Indian Railways (Express/Mail)** | Long-distance intercity backbone (Pune–Mumbai–Delhi) | Deterministic engine + labelled demo schedules; provider contract ready |
| **Suburban Local Trains** | High-frequency Mumbai Central/Harbour feeder legs (Kanjurmarg → Thane) | Deterministic engine + labelled demo schedules; GTFS contract ready |
| **Urban Metro** | Predictable city transit (Pune Metro Aqua Line → Kalyani Nagar) | Deterministic engine + verified WGS84 station coordinates |
| **Government State Buses (MSRTC / PMPML)** | Intercity Shivneri & city feeder buses | Immutable schedule validation + labelled demo schedules |
| **Private Intercity Buses** | Overnight sleeper/seater backups | Immutable schedule validation + GDS provider contract ready |
| **Domestic Flights** | Emergency deadline recovery (Pune / Mumbai → Delhi Airport) | Multimodal comparison + flight provider contract ready |
| **Taxis & Intercity Cabs** | On-demand bridge links (Kalyan → Vasai Road, Thane → Pune) | On-demand availability logic separated from fixed-schedule transit |
| **Shared Cabs** | Budget-conscious hub transfers | Supported in transport preferences & multimodal schema |
| **Auto-Rickshaws** | First-mile / last-mile campus & venue links (IITB → Kanjurmarg, Metro → Coditas) | Integrated into door-to-door cost & transfer time math |
| **Walking & Personal Vehicles** | Station platform/exit transfers & park-and-ride segments | Explicit walking transfer durations + map polylines |

---

## 8. Features & 27-Module Implementation Status

Every module from [`docs/PRODUCT_BLUEPRINT.md`](./docs/PRODUCT_BLUEPRINT.md) is tracked honestly using four strict classifications: **`Implemented`**, **`Simulated`**, **`Requires configuration`**, or **`Planned`**.

| # | Roadmap Module | Classification | Implementation Notes |
|---|---|---|---|
| **01** | Intelligent multimodal journey planner | `Implemented` | Search, passenger fare scaling, intermediate stops, deadlines & 7-category station matching (`src/features/routing/`). |
| **02** | Natural-language AI Mission Planner | `Simulated` | Interactive Founder Dec 18 mission simulator implemented; live Amazon Bedrock LLM parsing `Planned` / `Requires configuration`. |
| **03** | Journey Digital Twin | `Implemented` | Synchronized timeline, scheduled vs. predicted times, position modes & Leaflet map (`LiveJourneyView`). |
| **04** | Predictive connection risk engine | `Implemented` | Deterministic epoch-minute transfer & midnight rollover engine (`src/features/simulation/transfer-engine.ts`). |
| **05** | Intelligent journey recovery engine | `Implemented` | Immutable departure checks, boarding buffer math & budget gate (`src/features/recovery/`). |
| **06** | Last Safe Decision Window | `Implemented` | Alternative-specific dynamic cutoff calculation handling expired & unreachable options. |
| **07** | Sleep and personal schedule optimization | `Implemented` | Dynamic home arrival, net sleep window, wake-up alarm & prep window math (`hackathon-msn-simulator.ts`). |
| **08** | Reverse journey planning | `Implemented` | Hard arrival deadline enforcement with explicit `no_feasible_route` status and shortfall reporting. |
| **09** | Interactive What-If Simulator | `Implemented` | Real-time sliders & disruption presets for Official Fog Mode and Founder Hackathon scenarios. |
| **10** | Winter weather and fog intelligence | `Implemented` | **Live Open-Meteo API** (`/api/weather`) + prototype fog/visibility/wind/precipitation advisory engine. |
| **11** | Data confidence and reliability engine | `Implemented` | Telemetry freshness tiers (`live`, `recent`, `stale`, `offline`) dynamically widen safety buffers. |
| **12** | Journey resilience score | `Implemented` | Deterministic `0–100` resilience scoring across active and saved journeys. |
| **13** | Multilingual AI Travel Copilot | `Simulated` | English, Hindi (`हिन्दी`), and Marathi (`मराठी`) preview switcher; live Bedrock chat `Planned`. |
| **14** | Ticket and travel document intelligence | `Planned` | PNR/ticket upload vault UI previewed (`/documents`); S3 + OCR extraction planned. |
| **15** | Family and group journey management | `Planned` | Shared coordinator workspace previewed (`/groups`); multi-traveller sync planned. |
| **16** | Community disruption intelligence | `Simulated` | Crowd disruption feed UI previewed (`/community`); DynamoDB moderation pipeline planned. |
| **17** | Travel financial intelligence | `Implemented` | Pre-selection budget protection, cost delta math, passenger multipliers & Recharts expense breakdown. |
| **18** | Smart notifications and offline access | `Simulated` | In-app threshold alerts & read state implemented; SNS/SMS/WebPush delivery `Requires configuration`. |
| **19** | Multi-hop interconnected route discovery | `Implemented` | Multi-leg route synthesis & mode filtering on curated demonstration schedules. |
| **20** | Multimodal transportation comparison | `Implemented` | Sortable/filterable comparison across 6 mode combinations (`Train+Train`, `Cab+Flight+Cab`, etc.). |
| **21** | Nearby transportation hub discovery | `Implemented` | Separates exact station matches from nearby city terminals with explicit transfer time & cost (`station-matcher.ts`). |
| **22** | Door-to-door cost and time optimization | `Implemented` | Optimizes across `Best Overall`, `Cheapest`, `Fastest`, `Min Transfers`, `Shortest Distance`, and `Max Rest`. |
| **23** | Live transportation data aggregation | `Requires configuration` | 10-domain provider interfaces implemented (`src/lib/providers/`); live rail/bus/flight feeds require commercial keys. |
| **24** | Shared failure detection for backup routes | `Implemented` | Detects and flags recovery options sharing the same delayed upstream feeder service. |
| **25** | Minimum constraint relaxation | `Implemented` | Quantifies exact rupee budget shortfall or deadline miss so users can consciously approve trade-offs. |
| **26** | Stay aboard versus intermediate switching | `Implemented` | Side-by-side comparison in `/recovery` evaluating terminal arrival vs. early junction intercept. |
| **27** | Journey change history and explanation | `Implemented` | Full chronological event log and segment-by-segment change reasons in Live Journey & Founder Simulator. |

*Authentication & Persistence Note:* **Amazon Cognito** (`@aws-sdk/client-cognito-identity-provider` + Google OAuth PKCE + HTTP-only `AES-256-GCM` session cookies) and **Amazon DynamoDB** (`@aws-sdk/lib-dynamodb` + CloudFormation template) are **`Implemented`** in code and **`Requires configuration`** of AWS account environment variables on EC2.

---

## 9. Real-World Journey Examples

### Example A — Official Fog Mode (`Pune → Mumbai Central → New Delhi`)
- **Train 1:** Scheduled arrival at Mumbai Central `09:30 AM`
- **Train 2:** Scheduled departure from Mumbai Central `10:30 AM`
- **Required Platform Transfer:** `20 minutes`

| Scenario | Train 1 Delay | Train 2 Delay | Effective Arrival | Effective Departure | Net Transfer Margin | System Verdict |
|---|---|---|---|---|---|---|
| **Nominal Morning** | `+0m` | `+0m` | `09:30 AM` | `10:30 AM` | **`+40 min` buffer** | `Safe Connection` |
| **Lonavala Fog Delay** | `+90m` | `+0m` | `11:00 AM` | `10:30 AM` | **`Missed by 50 min`** | `Missed — Switch at Kalyan Jn (+₹640 cab to Vasai Rd)` |
| **Correlated Corridor Fog** | `+90m` | `+120m` | `11:00 AM` | `12:30 PM` | **`+70 min` buffer** | `Safe Connection Restored (Stay Aboard)` |

### Example B — Founder Dec 18 Hackathon Scenario (`IIT Bombay → Coditas, Pune`)
- **EDM Event Extended `+90m` (`11:30 PM` exit):** Traveller reaches **Thane Junction at `12:23 AM`**. TripReflow **rejects** the `12:10 AM` bus as `Already Departed`, preserves immutable timetable departures, and recommends the **`12:45 AM` MSRTC Shivneri (`+₹310`)**, preserving `3h 25m` of sleep at home and reaching Coditas at **`08:32 AM`** (`13m` before the `08:45 AM` cutoff).
- **Tight Student Budget (`₹1,200` cap vs. `₹1,260` recovery):** TripReflow **blocks automatic application**, highlights the exact **`₹60` budget shortfall**, and lets the student either approve the extra `₹60` or choose a within-budget alternative.

---

## 10. Technical Architecture (Implemented vs. Proposed AWS)

### Diagram 1 — Currently Implemented Application Architecture

```mermaid
flowchart TD
    User["Traveller or Hackathon Judge Browser"] --> Nginx["Nginx Reverse Proxy (HTTPS :443)"]
    Nginx --> NextServer["Next.js 15 App Router Server (127.0.0.1:3001 via PM2)"]

    subgraph PublicAndGuest["Zero-Auth Public & Judge Layer"]
        Landing["Public Landing Page (/)"]
        GuestHub["Guest Demo Workspace (/demo)"]
        Maps["SSR-Safe Leaflet + OSM Geo Maps"]
    end

    subgraph DomainEngines["Deterministic TypeScript Domain Engines"]
        LocEngine["7-Category Structured Location Matcher"]
        RouteEngine["Multi-Hop & Reverse Deadline Route Engine"]
        SimEngine["Epoch Transfer & Last Safe Decision Engine"]
        RecEngine["Immutable Schedule & Budget-Gated Recovery Engine"]
        WeatherRisk["Winter Fog & Advisory Classification Engine"]
    end

    subgraph ServerAPIs["Next.js Route Handlers (/api/*)"]
        HealthAPI["GET /api/health (Zero-Secret Probe)"]
        WeatherAPI["GET /api/weather (Deduped + TTL Cache)"]
        GeocodeAPI["GET /api/geocode (Local Hub Index + Open-Meteo)"]
        AuthAPI["/api/auth/* (Cognito SDK + PKCE + AES-256-GCM Cookie)"]
        AccountAPI["/api/account/* (CSRF + Ownership Checked)"]
    end

    NextServer --> PublicAndGuest
    PublicAndGuest --> DomainEngines
    NextServer --> ServerAPIs
    WeatherAPI --> OpenMeteo["Open-Meteo Live Forecast API (Connected)"]
    GeocodeAPI --> OpenMeteoGeo["Open-Meteo Geocoding API (Connected)"]
    AuthAPI -. "Requires AWS Env Config" .-> Cognito["Amazon Cognito User Pools + Google OAuth"]
    AccountAPI -. "Requires AWS Env Config" .-> DynamoDB["Amazon DynamoDB Single-Table Store"]
```

### Diagram 2 — AWS EC2 Production Deployment Architecture (`tripreflow.vedantai.me`)

```mermaid
flowchart TD
    Internet["Public HTTPS Traffic (tripreflow.vedantai.me)"] --> SG["AWS EC2 Security Group (Ports 80, 443 Only)"]
    SG --> CertbotNginx["Nginx + Let's Encrypt TLS Termination"]
    CertbotNginx -- "Proxy http://127.0.0.1:3001" --> PM2["PM2 Process Manager (App: tripreflow)"]
    PM2 --> Node22["Node.js 22 LTS — Next.js Production Server"]
    Node22 --> HealthProbe["Internal Loopback Health Check (/api/health)"]
    Node22 --> ExtWeather["Outbound HTTPS: api.open-meteo.com"]
    Node22 -. "IAM Instance Role (When Configured)" .-> AWSCloud["Amazon Cognito & DynamoDB (ap-south-1)"]
```

### Diagram 3 — Proposed Post-Hackathon Event-Driven AWS Architecture (Planned)

```mermaid
flowchart TD
    TransitFeeds["Authorized Rail, Metro, Bus & Flight APIs (Planned)"] --> EventBridge["Amazon EventBridge Transit Bus (Planned)"]
    EventBridge --> SQS["Amazon SQS Delay Ingestion Queue (Planned)"]
    SQS --> Lambda["AWS Lambda Connection Risk Evaluator (Planned)"]
    Lambda --> DynamoProd["Amazon DynamoDB Active Journey State"]
    Lambda --> Bedrock["Amazon Bedrock Mission & Copilot LLM (Planned)"]
    Lambda --> SNS["Amazon SNS Push, Email & SMS Alerts (Planned)"]
    TicketUpload["Ticket & PNR PDF Upload (Planned)"] --> S3["Amazon S3 Encrypted Document Vault (Planned)"]
    Lambda --> CloudWatch["Amazon CloudWatch Metrics & Alarms (Planned)"]
```

---

## 11. Application Workflow Diagrams

### Diagram 4 — Multimodal Route Discovery & Station Matching Workflow

```mermaid
flowchart TD
    Query["User Enters Origin, Destination, Date, Time, Passengers & Deadline"] --> Match["Structured 7-Category Location Matcher"]
    Match --> ValidLoc{"Exact Station, City, or Unknown?"}
    ValidLoc -- "Unknown / Unverified" --> PendingNotice["Return Honest Coverage-Pending Notice (Never Fake Routes)"]
    ValidLoc -- "Station or City Verified" --> CandidateGen["Filter Corridors by Station Precision, Stops & Departure Epoch"]
    CandidateGen --> NearbyCheck["Separate Nearby City Terminals with Transfer Time & Cost"]
    NearbyCheck --> DeadlineGate{"Meets Hard Arrival Deadline?"}
    DeadlineGate -- "All Routes Late" --> InfeasibleOut["Return Explicit no_feasible_route + Deadline Shortfall Minutes"]
    DeadlineGate -- "1+ Feasible Routes" --> RankRoutes["Scale Passenger Fares & Rank by User Travel Preference"]
```

### Diagram 5 — Official Fog Mode Predictive Connection Workflow

```mermaid
flowchart TD
    InputLegs["Monitor Leg 1 Arrival & Leg 2 Departure + Platform Transfer"] --> DelayCalc["Compute Effective Epoch Arrival & Effective Epoch Departure"]
    DelayCalc --> WeatherSync["Align Leg Timestamps with Live Open-Meteo Visibility & Fog"]
    WeatherSync --> FreshnessCheck["Evaluate Telemetry Freshness (Live, Recent, Stale, Offline)"]
    FreshnessCheck --> MarginMath["Net Buffer = Effective Dep - Effective Arr - Required Transfer"]
    MarginMath --> RiskTier{"Classify Connection Risk"}
    RiskTier -- "Buffer >= Safe Cushion" --> SafeState["Status: Safe Connection"]
    RiskTier -- "Positive but Narrow" --> TightState["Status: Tight / At Risk — Compute Last Safe Decision Window"]
    RiskTier -- "Buffer < 0" --> MissedState["Status: Missed by X Minutes — Trigger Recovery Engine"]
```

---

## 12. Journey Recovery, Mission, Weather & Founder Workflows

### Diagram 6 — Intelligent Journey Recovery & Budget Protection Workflow

```mermaid
flowchart TD
    Disruption["Connection At Risk or Missed"] --> LoadAlts["Load Fixed-Schedule & On-Demand Backup Candidates"]
    LoadAlts --> ImmutableCheck["Enforce Immutable Scheduled Departures"]
    ImmutableCheck --> ReachableGate{"Passenger Arrival + Exit + Walk + Buffer <= Scheduled Dep?"}
    ReachableGate -- "No (Already Departed)" --> RejectAlt["Mark Unreachable & Advance to Next Feasible Service"]
    ReachableGate -- "Yes (Reachable)" --> SharedCheck["Run Shared Upstream Feeder Failure Detection"]
    SharedCheck --> BudgetGate{"Alternative Total Cost <= Traveller Budget?"}
    BudgetGate -- "Within Budget" --> ReadySelect["Rank Stay-Aboard vs. Early-Switch & Present Confirmation"]
    BudgetGate -- "Exceeds Budget" --> ExplicitWarn["Block Auto-Apply: Show Exact Rupee Shortfall & Require Explicit Approval"]
```

### Diagram 7 — Live Weather Intelligence Pipeline

```mermaid
flowchart TD
    RouteNodes["Extract Origin, Interchange & Destination Coordinates + Arrival Hours"] --> CacheCheck{"Valid Entry in Server Deduplicated Cache?"}
    CacheCheck -- "Cache Hit" --> AlignHours["Match Expected Arrival Hour to Asia/Kolkata Hourly Forecast"]
    CacheCheck -- "Cache Miss" --> FetchOM["Server Fetches https://api.open-meteo.com/v1/forecast"]
    FetchOM --> ProviderOK{"Provider Reachable?"}
    ProviderOK -- "Timeout / Error" --> HonestFallback["Return Explicit Unavailable / Labelled Fallback Status"]
    ProviderOK -- "200 OK" --> AlignHours
    AlignHours --> HeuristicEval["Evaluate Visibility, Fog Codes, Precipitation & Wind"]
    HeuristicEval --> AdvisoryOut["Emit Advisory (Low, Moderate, High, Severe, Unknown) + Cushion Guidance"]
```

### Diagram 8 — Founder Journey Workflow (Dec 18 IIT Bombay → Coditas, Pune)

```mermaid
flowchart TD
    EDM["IIT Bombay Techfest EDM Ends (22:00 Base or +30m / +90m Late)"] --> LocalChain["Auto to Kanjurmarg -> Local Train to Thane Junction"]
    LocalChain --> NightTransit{"Reach Thane Before Express / Shivneri Cutoff?"}
    NightTransit -- "On Time" --> NightTrain["Board Scheduled Overnight Pune Service"]
    NightTransit -- "Missed Cutoff" --> NextImmutable["Select Next Reachable Immutable Departure or On-Demand Cab"]
    NextImmutable --> HomeTurn["Auto to Pune Home -> Recalculate Net Sleep & Wake-Up Alarm"]
    NightTrain --> HomeTurn
    HomeTurn --> MorningChain["PMPML Bus -> Pune Metro (or Direct Auto if Metro Disrupted)"]
    MorningChain --> VenueCheck["Verify Arrival at Coditas Before 08:45 AM & Budget <= ₹1,500"]
```

### Diagram 9 — AI Mission Planner Target Architecture (Previewed Today → Bedrock Next)

```mermaid
flowchart TD
    Prompt["Natural-Language Travel & Commitment Prompt"] --> Guardrails["Zod Constraint Schema (Deadlines, Home Stop, Budget, Min Rest)"]
    Guardrails --> CurrentPreview["Today: Deterministic Founder Mission Simulator (Scripted NLP Preview)"]
    Guardrails -. "Planned Phase 4" .-> BedrockLLM["Amazon Bedrock Claude Haiku / Sonnet Intent Extractor"]
    BedrockLLM -.-> Solver["Deterministic Multi-Hop & Schedule Optimizer"]
    CurrentPreview --> VerifiedPlan["Explainable Door-to-Door Itinerary + Sleep & Budget Breakdown"]
    Solver -.-> VerifiedPlan
```

---

## 13. Technology Stack

| Layer | Technologies Used |
|---|---|
| **Framework & Runtime** | Next.js `15.3` (App Router, Server & Edge Middleware), React `19.1`, Node.js `22 LTS` |
| **Language & Validation** | TypeScript `5.8` (`strict: true`), Zod `3.24`, React Hook Form `7.56`, `date-fns` `4.1` |
| **Styling & Design System** | Tailwind CSS `3.4`, Radix UI primitives (`shadcn/ui` architecture), `Geist` Sans & Mono, Lucide Icons, Motion (`motion/react`) |
| **Geographical Maps & Weather** | Leaflet `1.9`, React-Leaflet `5.0`, OpenStreetMap raster tiles, **Open-Meteo Forecast & Geocoding APIs** |
| **Data Visualization** | Recharts `2.15` (hourly weather curves, mode & fare analytics), custom accessible SVG corridor diagrams |
| **Authentication & Security** | `@aws-sdk/client-cognito-identity-provider`, `jose` JWKS verification, `S256` PKCE, WebCrypto `AES-256-GCM` HTTP-only cookies |
| **Database Layer** | `@aws-sdk/client-dynamodb`, `@aws-sdk/lib-dynamodb` (single-table repository) + isolated Guest Demo store |
| **Testing & Production Ops** | Vitest `3.1` (`64` tests), ESLint `9`, PM2 (`ecosystem.config.cjs`), Nginx, Certbot Let's Encrypt |

---

## 14. AWS Services Matrix

| AWS Service | Role in TripReflow | Current Status |
|---|---|---|
| **Amazon EC2 (Ubuntu Linux)** | Hosts the server-capable Next.js 15 production server (`127.0.0.1:3001`) behind Nginx & PM2 | **Deployment scripts complete** (`deploy/*`, `docs/EC2_DEPLOYMENT.md`) |
| **Amazon Cognito User Pools** | Email/password sign-up, 6-digit verification, password recovery, and federated Google Sign-In (`S256` PKCE) | **SDK code implemented** (`src/lib/auth/`); requires User Pool env vars |
| **Amazon DynamoDB** | Single-table storage (`PK`/`SK` + `GSI1`) for profiles, preferences, journeys, segments, expenses & history | **Repository + CloudFormation ready** (`infra/dynamodb-table.cloudformation.yaml`); requires table env var |
| **AWS IAM** | Least-privilege EC2 Instance Profile policy scoped strictly to DynamoDB table & Cognito User Pool | **Policy documented** (`docs/AWS_SETUP.md`) |
| **Amazon Bedrock** | Natural-language constraint extraction for AI Mission Planner & multilingual Copilot | **Planned** (architecture & env placeholders prepared) |
| **Amazon EventBridge + SQS + Lambda** | Asynchronous live train/bus delay ingestion and proactive risk re-evaluation | **Planned** (event contracts documented) |
| **Amazon SNS + S3 + CloudWatch** | Push/SMS disruption alerts, encrypted PNR/ticket vault, and structured telemetry | **Planned** |

---

## 15. Algorithms & Engineering Challenges

1. **Midnight-Safe Epoch Transfer Arithmetic (`src/features/simulation/transfer-engine.ts`):**
   Converts ISO journey dates and `HH:mm` timestamps into absolute epoch minutes so overnight journeys (e.g., `23:55` → `00:23` next day) never suffer negative modulo wrap-around bugs.
2. **Dynamic Last Safe Decision Window:**
   Replaces naive fixed countdowns with per-alternative cutoffs:
   `DecisionCutoff = AlternativeDeparture - (StationExit + HubTransfer + Walk + BoardingBuffer + BookingCutoff + UncertaintyMargin)`.
3. **Immutable Scheduled Departures & Reachability Gate (`src/features/recovery/`):**
   Fixed-schedule trains, metros, and buses never shift their scheduled departure time to match a late passenger. If `EarliestBoardingTime > ScheduledDeparture`, the service is rejected as `Already Departed` and the engine advances to the next feasible departure or an explicitly labelled on-demand cab.
4. **Pre-Selection Budget Protection:**
   Computes `deltaCostINR`, `remainingBudgetINR`, and `budgetShortfallINR` before selection—blocking automatic application of any plan that exceeds the user's budget unless explicitly approved.
5. **7-Category Structured Location Matching (`src/features/routing/station-matcher.ts`):**
   Distinguishes `city`, `railway_station`, `airport`, `bus_terminal`, `metro_station`, `interchange`, and `locality`. Prevents substring hallucinations (`Puneville` does not match `Pune`; `Pune Airport` never silently returns `Pune Junction` rail departures without an explicit surface transfer).
6. **Shared Upstream Failure Detection:**
   Builds feeder dependency sets across candidate backups so routes sharing a delayed upstream train are flagged as correlated rather than independent.

---

## 16. Testing & Verification

All verification gates pass cleanly in CI/local checks:

| Check | Command | Verified Result |
|---|---|---|
| **TypeScript Strict Mode** | `npm run typecheck` | **Pass** (`0` errors) |
| **ESLint (`src` & `tests`)** | `npm run lint` | **Pass** (`0` errors, `0` warnings) |
| **Automated Unit & Regression Suite** | `npm run test` | **`64 / 64` tests passing across `11` test suites** |
| **Production Server Build** | `npm run build` | **Pass** (Standard server-capable App Router build) |

Covered test suites in [`tests/`](./tests):
- `transfer-engine.test.ts` — Official Fog Mode buffer math (`+40m`, `-50m`, `+70m`), confidence tiers & midnight rollovers
- `nexa-audit-regressions.test.ts` — Hard arrival deadlines, passenger fare multipliers, intermediate stops & dynamic decision windows
- `station-matching.test.ts` — `Pune Airport`, `Puneville`, `Pune Junction` vs `Swargate` terminal isolation
- `phase3a-recovery-and-budget.test.ts` — Immutable scheduled departures, unreachable `00:10` bus rejection & `₹1,200` budget gate
- `hackathon-scenario-sim.test.ts` — Founder Dec 18 overnight schedule, sleep optimization & multi-disruption recovery
- `weather-intelligence.test.ts` — Fog/visibility risk classification, freshness handling & Open-Meteo smoke verification
- `geocoding-and-coordinates.test.ts` — Verified WGS84 station coordinates & coordinate bounds validation
- `auth-and-db-security.test.ts` — `AES-256-GCM` session sealing, open-redirect blocks & DynamoDB ownership isolation
- `provider-architecture.test.ts` — 10-domain transit provider capability declarations
- `navigation-and-datasets.test.ts` — Route registry integrity & dataset invariants
- `production-readiness.test.ts` — `tripreflow.vedantai.me` domain audit, zero-secret `/api/health` verification & LF bash script checks

---

## 17. Local Installation Instructions

### Prerequisites
- **Node.js 22 LTS** (or `>= 20.11`) and **npm**
- Port **`3001`** available *(TripReflow binds strictly to `:3001` so independent apps on `:3000` are never disturbed)*

```bash
# 1. Clone the official repository
git clone https://github.com/VedantDevTech/TripReflow.git
cd TripReflow

# 2. Install dependencies
npm install

# 3. (Optional) Copy environment template — Guest Demo & Live Weather work immediately without keys
cp .env.example .env.local

# 4. Start development server on http://localhost:3001
npm run dev
```

Open:
- **Public Homepage:** `http://localhost:3001`
- **Guest Judge Demo Workspace:** `http://localhost:3001/demo`
- **Health Check JSON:** `http://localhost:3001/api/health`

---

## 18. Environment Configuration

TripReflow separates zero-key public capabilities from optional cloud credentials (see [`.env.example`](./.env.example) and [`.env.production.example`](./.env.production.example)):

| Variable Group | Key Variables | Required for `/demo` & Weather? |
|---|---|---|
| **Runtime & Domain** | `NODE_ENV`, `PORT=3001`, `NEXT_PUBLIC_APP_URL` (`https://tripreflow.vedantai.me`) | Uses safe defaults automatically |
| **Weather & Maps (Live)** | `OPEN_METEO_FORECAST_URL`, `OPEN_METEO_GEOCODING_URL`, `NEXT_PUBLIC_OSM_TILE_URL` | **No keys needed** — active out of the box |
| **Amazon Cognito (Optional)** | `COGNITO_USER_POOL_ID`, `COGNITO_CLIENT_ID`, `COGNITO_DOMAIN`, `COGNITO_REDIRECT_URI`, `AUTH_SESSION_SECRET` | **Optional** — sign-in stays honestly disabled until set |
| **Amazon DynamoDB (Optional)** | `AWS_REGION`, `DYNAMODB_MAIN_TABLE` (+ EC2 IAM Role) | **Optional** — `/demo` uses isolated guest memory |

---

## 19. AWS EC2 Production Deployment Instructions

Full idempotent Ubuntu deployment scripts are included in [`deploy/`](./deploy) and documented step-by-step in **[`docs/EC2_DEPLOYMENT.md`](./docs/EC2_DEPLOYMENT.md)**:

```bash
# On a fresh Ubuntu 22.04 / 24.04 EC2 instance:
sudo mkdir -p /var/www/tripreflow
sudo chown -R "$USER":"$(id -gn)" /var/www/tripreflow
git clone https://github.com/VedantDevTech/TripReflow.git /var/www/tripreflow
cd /var/www/tripreflow

# 1. Install Node.js 22 LTS, PM2, Nginx & Certbot safely
sudo ./deploy/setup-ubuntu.sh

# 2. Configure production environment
cp .env.production.example .env.production
chmod 600 .env.production

# 3. Build Next.js, bind PM2 to 127.0.0.1:3001, configure Nginx & verify /api/health
./deploy/deploy.sh

# 4. Enable Let's Encrypt HTTPS for tripreflow.vedantai.me
sudo certbot --nginx -d tripreflow.vedantai.me
```

- **Zero-downtime updates:** `./deploy/update.sh`
- **Instant commit rollback:** `./deploy/rollback.sh`

---

## 20. Impact & Benefits

- **Prevents Stranded Overnight Passengers:** Early junction warnings give travellers actionable switching options *before* reaching a dead-end terminal late at night.
- **Unlocks Connectivity for Tier-2 & Tier-3 Towns:** Multi-hop hub synthesis connects origins and destinations that have zero direct trains or flights.
- **Protects Student & Family Budgets:** Pre-selection rupee comparisons prevent panic last-minute overspending while preserving essential rest windows.

---

## 21. Scalability

- **Stateless Compute Tier:** Next.js App Router server processes hold no sticky user state; encrypted HTTP-only session cookies allow horizontal scaling behind an AWS Application Load Balancer.
- **Request Deduplication & Caching:** `/api/weather` deduplicates concurrent in-flight corridor queries and caches responses (`WEATHER_CACHE_TTL_MS`) to protect upstream API quotas.
- **Single-Table DynamoDB Partitioning:** `USER#<sub>` partition keys isolate per-traveller reads/writes with single-digit millisecond latency at scale.
- **Pluggable 10-Domain Provider Contracts:** Authorized rail, metro, bus, and flight adapters drop into `src/lib/providers/` without rewriting UI or recovery engines.

---

## 22. Business Model

1. **Freemium Traveller Tier:** Free multi-hop route search, weather advisories, and manual connection risk checks.
2. **TripReflow Pass (B2C Subscription / Per-Trip Shield):** Real-time PNR monitoring, SMS/WhatsApp fog alerts, intermediate-station recovery guidance, and TDR refund assistance.
3. **Authorized Booking & Mobility Commissions:** Affiliate referral revenue when travellers book verified backup buses, flights, or intercity cabs.
4. **B2B Event, Campus & Corporate Travel API:** Group arrival coordination for conferences, hackathons, weddings, and distributed enterprise offsites.

---

## 23. Future Scope

- Connect licensed **CRIS / IRCTC B2B** running-status feeds, **GTFS-Realtime** metro/bus feeds, and **ONDC Mobility** cab quotes via `src/lib/providers/`.
- Activate live **Amazon Bedrock** conversational parsing for arbitrary natural-language missions and voice-enabled Hindi/Marathi/English Copilot support.
- Launch **Amazon S3 + OCR Ticket Vault** to auto-import railway PNRs, bus tickets, and boarding passes from PDFs/screenshots.
- Add automated **IRCTC TDR refund eligibility tracking** when connecting trains are missed due to railway delays.

---

## 24. Limitations & Data Transparency

We maintain strict engineering honesty across code, UI badges, and documentation:

- **Live External APIs Connected Today:** **Open-Meteo Weather Forecast API**, **Open-Meteo Geocoding API**, and **OpenStreetMap raster tiles** (rendered via Leaflet with WGS84 station coordinates).
- **Simulated / Curated Demonstration Data:** Train, suburban local, metro, bus, flight, and cab timetables, fares, and seat availability in `/` and `/demo` come from clearly labelled demonstration datasets (`src/data/demo/`). Map polylines represent schematic station-to-station connections rather than survey-grade rail track geometry.
- **Cloud Credentials Optional for Evaluation:** Amazon Cognito and DynamoDB SDK integrations are real and unit-tested, and remain cleanly disabled until production AWS credentials are supplied—never faking sign-in or storing passwords locally.
- **Heuristic Weather Advisories:** Winter fog risk categories (`Low` to `Severe`) use transparent visibility/precipitation/wind thresholds rather than claiming historical railway delay probabilities.

---

<div align="center">

**TripReflow** — *Plans Change. Journeys Continue.*  
Built for **AWS × WeMakeDevs Winter Hacks 2026** • [GitHub Repository](https://github.com/VedantDevTech/TripReflow)

</div>
