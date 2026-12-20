# TripReflow — External API & AWS Integration Specifications

Phase 1 operates completely without AWS credentials or paid third-party API keys. All external integrations are encapsulated behind typed TypeScript interfaces in `src/lib/providers/` and `src/lib/aws/` so Phase 2/3 adapters drop in without refactoring UI components.

---

## 1. AWS Cloud Services Blueprint

| Service | Architectural Role | Adapter Boundary | Phase |
|---|---|---|---|
| **AWS EC2** | Hosts the Node.js Next.js App Router server (`next start -p 3001`) behind Nginx/ALB in `ap-south-1` (Mumbai). | Standard HTTP server runtime | Phase 2 |
| **Amazon Cognito** | Manages Email/Password authentication, password recovery, and federated Google OAuth 2.0 sign-in. | `src/lib/aws/config.ts` | Phase 2 |
| **Amazon DynamoDB** | Single-digit millisecond storage for active Journey Digital Twins, user preferences, and deduplicated vehicle delay caches (`TTL` enabled). | `src/lib/aws/config.ts` | Phase 2 |
| **AWS Lambda** | Serverless workers polling transit status for active trains/flights and recalculating downstream transfer buffers. | Event-driven worker | Phase 2/3 |
| **Amazon EventBridge** | Scheduled rules triggering corridor polling based on departure proximity (e.g., every 5 min within T-2h of interchange). | Event bus | Phase 3 |
| **Amazon SQS** | Buffers bursty train/weather telemetry updates during widespread winter fog events, preventing downstream throttling. | Queue consumer | Phase 3 |
| **Amazon SNS** | Dispatches low-noise threshold notifications (SMS/Push/Email) when a connection crosses into Tight or High Risk. | Notification publisher | Phase 3 |
| **Amazon Bedrock** | Powers the Natural-Language AI Mission Planner and Multilingual Travel Copilot (English, Hindi, Marathi) with strict structured JSON tool outputs and Guardrails. | `src/lib/aws/config.ts` | Phase 3 |
| **Amazon S3** | Encrypted object storage (`SSE-S3` / `KMS`) for uploaded PDF/image rail, flight, and bus tickets with presigned server uploads. | Document vault | Phase 3 |
| **Amazon CloudWatch** | Centralized structured JSON logs, provider latency alarms, and risk-engine execution metrics. | Observability | Phase 2/3 |

---

## 2. Weather & Geospatial Providers

### Open-Meteo API (Phase 2)
- **Purpose:** Hourly visibility (`visibility`), fog/weather WMO codes (`weather_code`), temperature, and precipitation along rail/air interchange coordinates.
- **Endpoint Pattern:** `GET https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}&hourly=visibility,weather_code,precipitation`
- **Adapter Contract:** `WeatherProvider` in `src/lib/providers/types.ts`. Maps visibility `< 1000m` to `moderate_fog` and `< 300m` to `dense_fog` corridor risk states.

### Leaflet + OpenStreetMap (Phase 2)
- **Purpose:** Interactive multi-hop corridor visualization on `/routes` and `/live-journey` without proprietary map lock-in.
- **Tile Configuration:** Configured via `NEXT_PUBLIC_OSM_TILE_URL` with proper OpenStreetMap attribution.

---

## 3. Authorized Transportation Data Providers

TripReflow strictly prohibits scraping unauthorized consumer websites. Production transit feeds must connect exclusively through licensed commercial aggregators, open GTFS/GTFS-RT feeds, or official partner APIs:

1. **Indian Railways Schedule & Live Running Status:**
   - Normalized via `RailTransitProvider` (`getTrainStatus`, `searchStationPairs`).
   - Shared caching key: `TRAIN#{trainNumber}#{originDate}` in DynamoDB with 180-second freshness window; timestamps older than 15 minutes degrade `DataConfidence` from `live` to `stale`.
2. **Urban Metro & Municipal Bus Feeds (GTFS / GTFS-RT):**
   - Normalized via `UrbanTransitProvider` supporting Pune Metro, Mumbai Metro, Mumbai Suburban timetables, PMPML, and MSRTC schedules.
3. **Domestic Aviation Status & Schedules:**
   - Normalized via `FlightTransitProvider` tracking gate/terminal transfer minimums (typically 90–120 minutes domestic-to-domestic or terminal transfers).

---

## 4. Credential Safety Rules

- Variables without `NEXT_PUBLIC_` are readable **only** on the server.
- Client components never import AWS SDK packages or read `process.env` secrets.
- When Cognito or transit API keys are absent, `getIntegrationReadiness()` in `src/lib/aws/config.ts` returns structured readiness flags so UI screens render transparent setup notices instead of runtime crashes.
