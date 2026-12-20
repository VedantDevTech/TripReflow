# TripReflow — External API, Provider Architecture & AWS Integration Guide

TripReflow encapsulates every external data feed behind explicit, capability-aware provider contracts in `src/lib/providers/types.ts` and `src/lib/providers/registry.ts`.

> **Strict Compliance Policy:** TripReflow **never** scrapes restricted consumer portals (IRCTC, NTES, airline websites, or private bus portals) and **never** invents fake live endpoints. Unsupported capabilities return `{ status: "unsupported" }`, and unconfigured commercial feeds return `{ status: "unavailable", requiredEnvVars: [...] }` while Guest Demonstrations continue working independently on clearly labelled simulated schedules.

---

## 1. Live vs. Credential-Gated Provider Matrix (10 Domains)

| # | Domain | Adapter (`src/lib/providers/registry.ts`) | Current Status | Auth / Licensing Requirement | Supported Capabilities |
|---|---|---|---|---|---|
| **01** | **Indian Railways** | `indianRailwaysProvider` | Station index `Active`; Live status/schedules `Requires external API` | **Commercial Agreement** (CRIS/IRCTC B2B partner or licensed rail aggregator: `RAIL_PROVIDER_API_BASE_URL`, `RAIL_PROVIDER_API_KEY`) | `searchLocations`, `searchTransportationServices`, `getSchedules`, `getRunningStatus`, `getFares`, `getAvailability`, `getServiceDisruptions` (`getRouteGeometry` unsupported) |
| **02** | **Suburban Trains** | `suburbanTrainsProvider` | Station index `Active`; GTFS feed `Requires external API` | **Official Agency Authorization** (`SUBURBAN_GTFS_FEED_URL` — Central/Western Railway GTFS) | `searchLocations`, `searchTransportationServices`, `getSchedules`, `getFares`, `getServiceDisruptions` (`getRunningStatus` & `getAvailability` unsupported for unreserved rakes) |
| **03** | **Urban Metro** | `metroTransitProvider` | Station index `Active`; GTFS feed `Requires external API` | **Official Agency Authorization** (MahaMetro / DMRC / MMRC open GTFS: `BUS_METRO_GTFS_FEED_URL`, `BUS_METRO_API_KEY`) | `searchLocations`, `searchTransportationServices`, `getSchedules`, `getFares`, `getServiceDisruptions` |
| **04** | **State Buses** | `stateBusesProvider` | Terminal index `Active`; Live STU feed `Requires external API` | **Official Agency Authorization** (OTD Delhi / MSRTC / PMPML / BEST partner feed: `STATE_BUS_API_BASE_URL`, `STATE_BUS_API_KEY`) | `searchLocations`, `searchTransportationServices`, `getSchedules`, `getRunningStatus`, `getFares`, `getAvailability`, `getServiceDisruptions` |
| **05** | **Private Buses** | `privateBusesProvider` | Terminal index `Active`; Coach GDS `Requires external API` | **Commercial Agreement** (B2B Bus GDS such as Bitla / SeatSeller: `PRIVATE_BUS_GDS_BASE_URL`, `PRIVATE_BUS_GDS_API_KEY`) | `searchLocations`, `searchTransportationServices`, `getSchedules`, `getFares`, `getAvailability` |
| **06** | **Flights** | `flightsProvider` | Airport index `Active`; Aviation GDS `Requires external API` | **Commercial Agreement / API Key** (Amadeus, Duffel, Cirium, or FlightAware: `FLIGHT_PROVIDER_API_BASE_URL`, `FLIGHT_PROVIDER_API_KEY`) | `searchLocations`, `searchTransportationServices`, `getSchedules`, `getRunningStatus`, `getFares`, `getAvailability`, `getServiceDisruptions` |
| **07** | **Cabs & Auto-Rickshaws** | `cabsAndAutosProvider` | Local fare/time heuristics `Simulated`; Live quotes `Requires external API` | **API Key Registration** (ONDC Mobility / Beckn / ride-hail partner: `MOBILITY_PARTNER_API_URL`, `MOBILITY_PARTNER_API_KEY`) | `searchLocations`, `searchTransportationServices`, `getFares`, `getAvailability`, `getRouteGeometry` (`getSchedules` unsupported by design for on-demand vehicles) |
| **08** | **Walking & Road Routing** | `walkingAndRoadRoutingProvider` | Schematic geodesic arcs `Active`; Street polylines `Requires external API` | **API Key Registration** (OpenRouteService, Mapbox, or Amazon Location Service: `ROAD_ROUTING_API_URL`, `ROAD_ROUTING_API_KEY`) | `getRouteGeometry` |
| **09** | **Weather** | `openMeteoWeatherProvider` (`src/lib/providers/open-meteo-weather.ts`) | **LIVE CONNECTED** (`/api/weather`) | **Public No-Key** (Open-Meteo Forecast API `https://api.open-meteo.com/v1/forecast` for non-commercial/hackathon use; commercial production requires an Open-Meteo API key) | Current, 24h–168h hourly, 7-day daily forecasts, visibility, humidity, wind, precipitation, sunrise/sunset + `getServiceDisruptions` advisory |
| **10** | **Geocoding** | `openMeteoGeocodingProvider` (`src/lib/providers/geocoding.ts`) | **LIVE CONNECTED** (`/api/geocode`) | **Public No-Key** (TripReflow Verified Station Index + Open-Meteo Geocoding API `https://geocoding-api.open-meteo.com/v1/search`) | `searchLocations` (Never calls public Nominatim autocomplete) |

---

## 2. Interactive Geographical Mapping (`src/components/maps/*`)

- **Libraries:** `leaflet` (`^1.9.4`) + `react-leaflet` (`^5.0.0`), dynamically imported client-side (`ssr: false`) to prevent SSR/hydration mismatches.
- **Tiles & Attribution:** OpenStreetMap standard tiles (`NEXT_PUBLIC_OSM_TILE_URL=https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`) displaying mandatory `© OpenStreetMap contributors` attribution. High-traffic commercial deployments should switch `NEXT_PUBLIC_OSM_TILE_URL` to a commercial tile CDN (MapTiler, Stadia Maps, or Amazon Location Service).
- **Schematic Geometry Honesty:** Station-to-station arcs use quadratic Bezier curves (`buildSchematicArcPositions`) clearly labelled as schematic connections until a road/rail shape API (`ROAD_ROUTING_API_KEY`) is configured.

---

## 3. AWS Cloud Services Integration Status

| Service | Status in Phase 3A | Implementation Path |
|---|---|---|
| **Amazon Cognito User Pools & Google OAuth** | Code `Completed` & unit-tested; Live pool `Requires external API` | `src/lib/auth/*`, `docs/AUTH_SETUP.md` |
| **Amazon DynamoDB** | Single-table repository + CloudFormation template `Completed`; Live table `Requires external API` | `src/lib/db/dynamodb-repository.ts`, `infra/dynamodb-table.cloudformation.yaml`, `docs/DATABASE_SETUP.md` |
| **AWS EC2** | Server-capable Next.js build (`next start -p 3001`) `Completed`; Not deployed yet | `docs/AWS_SETUP.md` |
| **Amazon Bedrock / S3 / EventBridge / SQS / SNS** | Env contracts prepared; Scheduled for Phase 3B | `src/lib/aws/config.ts` |
