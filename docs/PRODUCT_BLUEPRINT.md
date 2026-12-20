# TripReflow — Complete Product Blueprint

**Product Name:** TripReflow  
**Primary Tagline:** Plans Change. Journeys Continue.  
**Secondary Tagline:** No Direct Route Doesn't Mean No Journey.  
**Full Title:** TripReflow — AI-Powered Multimodal Journey Planning, Schedule Optimization and Predictive Disruption Recovery Platform  
**Origin:** AWS × WeMakeDevs Winter Hacks 2026 — Designed as a startup-grade TravelTech SaaS platform engineered for commercial scale.

---

## 1. Core Problem Space & Founding Motivation

### 1.1 Official Problem Statement — Winter "Fog Mode" Connection Risk
A passenger is taking two connecting trains home during winter, and the first train begins running late. Traditional booking and live-status apps examine each train in isolation, leaving the traveller guessing whether their connection will hold.

The core engineering challenge is deciding **when and how to alert the passenger** when:
- Upstream train telemetry is incomplete, delayed, or stale
- Platform-to-platform transfer durations vary by station geometry, luggage, and accessibility needs
- Winter fog and low-visibility conditions introduce asymmetric propagation uncertainty across railway corridors

TripReflow solves this by evaluating connected legs as a single system—computing effective transfer margins, surfacing data confidence transparently, identifying the **Last Safe Decision Window**, and presenting verified onward transportation alternatives before the passenger is stranded.

### 1.2 Real-Life Founder Experience — Multi-Commitment Schedule Optimization
A student attends an EDM night at **IIT Bombay** ending at **10:00 PM** and must report to a **Google Hackathon at Coditas, Pune** the next morning by **08:45 AM** (for a 09:00 AM start), while stopping home briefly, maximizing sleep, and staying within a strict student budget.

The real-world door-to-door chain spans nine interdependent segments:
1. IIT Bombay campus departure
2. Auto-rickshaw to Kanjurmarg railway station
3. Mumbai suburban local train to Thane
4. Intercity express train to Pune Junction
5. Auto-rickshaw to home in Pune
6. Personal rest, sleep, and morning preparation window
7. PMPML city bus to nearest metro station
8. Pune Metro toward Kalyani Nagar
9. Final auto-rickshaw leg to Coditas before the 08:45 AM reporting deadline

A single 25-minute slip in Mumbai suburban rail or express departure cascades through sleep duration and morning transit. TripReflow treats personal rest, reporting deadlines, and local transit legs as first-class constraints alongside intercity schedules.

### 1.3 Interconnected Discovery When No Direct Route Exists
Traditional search portals return `"No direct trains/buses available"` when two towns or urban districts lack single-ticket service. TripReflow constructs multi-hop paths across intermediate junctions, nearby regional hubs, and mixed transport modes—comparing candidates across door-to-door cost, elapsed time, distance, transfer count, buffer safety, and traveller preference.

### 1.4 Long-Corridor Disruption & Intermediate-Station Recovery
On long multi-leg corridors (for example, **Pune → Mumbai → Delhi**), waiting until arrival at the primary interchange to react to a delay often means missing the onward departure and paying peak last-minute fares. TripReflow monitors both trains simultaneously, detects when an upstream delay threatens the interchange, evaluates whether switching at an earlier intermediate junction (e.g., Kalyan, Thane, or Vasai Road/Panvel depending on corridor) outperforms staying aboard, and minimizes recovery expenditure.

---

## 2. Complete 27-Module Product Roadmap

All 27 product modules below are preserved as first-class architectural domains in `src/features/` and `src/types/` for phased rollout:

| ID | Module | Domain Directory | Strategic Capability |
|---|---|---|---|
| **01** | **Intelligent Multimodal Journey Planner** | `src/features/journeys` | Unified door-to-door itinerary synthesis across rail, air, bus, metro, cab, auto, and walking legs. |
| **02** | **Natural-Language AI Mission Planner** | `src/features/assistant` | Converts complex natural-language prompts (deadlines, sleep goals, budgets, intermediate stops) into structured multi-leg schedules via Amazon Bedrock. |
| **03** | **Journey Digital Twin** | `src/features/journeys` | Stateful real-time graph model of an active trip tracking scheduled vs. predicted node timestamps and downstream impact. |
| **04** | **Predictive Connection Risk Engine** | `src/features/simulation` | Evaluates transfer buffers against upstream delays, platform change times, weather penalties, and telemetry freshness. |
| **05** | **Intelligent Journey Recovery Engine** | `src/features/recovery` | Synthesizes ranked continuation plans when a connection becomes Tight, High Risk, or Missed. |
| **06** | **Last Safe Decision Window** | `src/features/recovery` | Computes the latest timestamp or station before which a traveller must commit to an alternative route before options expire. |
| **07** | **Sleep & Personal Schedule Optimization** | `src/features/journeys` | Treats rest blocks, home stops, and preparation buffers as explicit scheduling nodes rather than empty layovers. |
| **08** | **Reverse Journey Planning** | `src/features/routing` | Backward-chaining solver anchored on strict arrival/reporting deadlines (e.g., `"Must reach venue by 08:45 AM"`). |
| **09** | **Interactive What-If Simulator** | `src/features/simulation` | Deterministic sandbox enabling travellers to test delay combinations, transfer durations, weather states, and data freshness. |
| **10** | **Winter Weather & Fog Intelligence** | `src/features/weather` | Integrates visibility, fog advisories, and precipitation forecasts (Open-Meteo) into corridor risk assessments. |
| **11** | **Data Confidence & Reliability Engine** | `src/features/simulation` | Explicitly grades telemetry freshness (Live, Recent, Stale, Insufficient) so warnings never masquerade uncertain guesses as facts. |
| **12** | **Journey Resilience Score** | `src/features/journeys` | Composite structural metric evaluating buffer adequacy, hub redundancy, mode diversity, and single-point-of-failure exposure. |
| **13** | **Multilingual AI Travel Copilot** | `src/features/assistant` | Context-aware conversational assistant supporting English, Hindi, and Marathi for planning and live disruption guidance. |
| **14** | **Ticket & Travel Document Intelligence** | `src/features/journeys` | Structured PNR/ticket extraction for rail, flight, and bus bookings stored securely via Amazon S3 + server parsing. |
| **15** | **Family & Group Journey Management** | `src/features/journeys` | Coordinated itineraries for groups converging from different origins or travelling with elderly/child transfer pacing. |
| **16** | **Community Disruption Intelligence** | `src/features/weather` | Verified crowd-sourced station, platform, and local transit reports cross-checked against official feeds. |
| **17** | **Travel Financial Intelligence** | `src/features/recovery` | Tracks base spend, disruption delta cost, refund/TDR eligibility windows, and budget-constrained recovery options. |
| **18** | **Smart Notifications & Offline Access** | `src/features/journeys` | Low-noise threshold alerts via Amazon SNS/push plus cached offline fallback plans for poor-connectivity rail stretches. |
| **19** | **Multi-Hop Interconnected Route Discovery** | `src/features/routing` | Graph search across intermediate junctions when origin-destination pairs have zero direct services. |
| **20** | **Multimodal Transportation Comparison** | `src/features/routing` | Side-by-side matrix comparing Train+Train, Bus+Train, Train+Flight, Bus+Bus, Train+Train+Bus, and Cab+Flight+Cab combinations. |
| **21** | **Nearby Transportation Hub Discovery** | `src/features/routing` | Expands search radii to satellite stations, regional airports, and highway bus terminals (e.g., Thane/Kalyan/Panvel for Mumbai). |
| **22** | **Door-to-Door Cost & Time Optimization** | `src/features/routing` | Includes first-mile/last-mile fares and station access time so "cheap" intercity fares aren't distorted by expensive airport transfers. |
| **23** | **Live Transportation Data Aggregation** | `src/lib/providers` | Normalized provider adapter layer unifying rail, metro, bus, and flight status feeds with shared DynamoDB caching. |
| **24** | **Shared Failure Detection for Backup Routes** | `src/features/recovery` | Detects correlated bottlenecks (e.g., fog grounding or track block affecting both primary and naive backup trains). |
| **25** | **Minimum Constraint Relaxation** | `src/features/recovery` | Suggests the smallest acceptable trade-off (e.g., +₹350 budget or -30 min sleep) when strict constraints become infeasible. |
| **26** | **Stay Aboard vs. Intermediate Station Switching** | `src/features/recovery` | Compares continuing to the planned interchange versus alighting early at an intermediate junction to intercept another corridor. |
| **27** | **Journey Change History & Explanation** | `src/features/journeys` | Auditable timeline explaining *why* a recommendation changed, what telemetry triggered it, and what alternatives existed. |

---

## 3. Additional Platform Capabilities Preserved in Architecture

- **Ticket Refund & TDR Eligibility Assistance:** Rule-based guidance when train delays or missed connections qualify for Indian Railways TDR filing windows.
- **Alternative Ticket Availability Verification:** Adapter hooks for checking real seat/berth/flight inventory via authorized APIs.
- **Dynamic Delay Propagation:** Downstream arrival/departure recalculation across N-leg itineraries, handling midnight date rollovers cleanly.
- **Personalized Transfer Durations:** Adjustable transfer pacing (standard, heavy luggage, senior/accessible mobility, unfamiliar large junction).
- **Emergency Arrival Deadlines:** Hard deadline locks (`arriveBy`) that prioritize schedule certainty over cost.
- **Accessible Transportation Preferences:** Step-free metro/station preferences and minimal-vehicle-change filters.
- **Calendar Integration:** ICS/calendar export and event-driven departure backwards planning.
- **Flight, Railway & Bus Ticket Extraction:** Structured ingestion schema prepared for PDF/SMS/email itinerary parsing.
- **Budget-Aware Recovery:** Ceiling filters on incremental recovery expenditure in INR (`₹`).
- **Live Fare Changes:** Dynamic pricing delta tracking between original booking and emergency rebooking.
- **Multiple Transportation Provider Integrations:** Vendor-neutral adapter contracts under `src/lib/providers/`.
- **Minimum Vehicle Changes:** Optimization mode penalizing transfer count for night travel or luggage-heavy trips.
- **Estimated Emissions Comparison:** Per-mode CO2-equivalent estimation metadata across rail, bus, metro, cab, and flight legs.
- **Nearby Accommodation Recommendations:** Layover hotel/retiring-room fallback hooks when overnight recovery is safer than stranded transit.
- **Journey Sharing:** Read-only live status links for family members or event organizers.
- **Travel Checklist:** Pre-departure readiness items tied to mode transitions and weather conditions.
- **Voice Interaction & Multilingual Support:** Prepared locale architecture for **English (`en-IN`)**, **Hindi (`hi-IN`)**, and **Marathi (`mr-IN`)**.
- **First-Mile & Last-Mile Transportation:** Explicit modeling of auto-rickshaws, shared cabs, taxis, city buses, walking, and personal vehicles.
- **Automatic Journey Reconstruction:** One-action itinerary rebuild when a leg fails.
- **Authorized Booking Integrations (Future):** Deep-link and partner handoff boundaries without scraping unauthorized portals.
- **Shared Transportation Monitoring & Caching:** Deduplicated vehicle-level polling in DynamoDB so 500 passengers on the same train trigger 1 upstream query.

---

## 4. Supported Transportation Modes

TripReflow's canonical `TransportMode` schema natively models all 10 required modes:
1. `indian_railways` — Indian Railways (Express, Mail, Vande Bharat, Shatabdi, Rajdhani)
2. `mumbai_local` — Suburban railway networks (Central, Western, Harbour lines)
3. `metro` — Urban metro systems (Pune Metro, Mumbai Metro, Delhi Metro)
4. `bus_govt` — State transport & municipal buses (MSRTC Shivneri/Shivshahi, PMPML, BEST)
5. `bus_private` — Intercity private AC/sleeper coaches
6. `flight` — Domestic commercial aviation
7. `taxi` — App-based & metered point-to-point cabs
8. `shared_cab` — Intercity & hub shared taxis
9. `auto_rickshaw` — Urban first-mile and last-mile three-wheelers
10. `walking` / `personal_vehicle` — Station platform transfers, pedestrian links, and two/four-wheeler park-and-ride legs

---

## 5. Phased Execution Strategy

- **Phase 1 (Current):** Complete project foundation, scalable AWS-ready architecture, original TripReflow SVG brand system, design system tokens, unit-tested deterministic transfer & risk calculation engine, rich interactive public landing page (all 13 sections including Fog Mode What-If Simulator, Multimodal Comparison, AI Mission Planner preview, Journey Digital Twin, and Dashboard preview), functional `/demo` workspace, informational pages, and honest authentication entry flows.
- **Phase 2:** Persistent user accounts (Amazon Cognito), DynamoDB journey persistence, Open-Meteo live fog/weather ingestion, Leaflet + OpenStreetMap interactive corridor maps, and authorized transit schedule feeds.
- **Phase 3:** Amazon Bedrock natural-language AI Mission Planner & Multilingual Copilot, EventBridge + SQS + Lambda proactive delay monitoring, SNS smart alerts, and S3 ticket document intelligence.
