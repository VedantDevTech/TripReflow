# TripReflow

**Plans Change. Journeys Continue.**  
*No Direct Route Doesn't Mean No Journey.*

TripReflow is an AI-powered multimodal journey planning, schedule optimization, and predictive disruption recovery platform built for the **AWS × WeMakeDevs Winter Hacks 2026** hackathon and architected as a commercial-grade TravelTech SaaS platform.

---

## Quick Start (Local Development on Port 3001)

```bash
# 1. Install dependencies
npm install

# 2. Start development server on http://localhost:3001
npm run dev
```

> Note: Development and production servers default to port **3001** so co-located services on port 3000 remain unaffected. Phase 1 runs completely standalone without requiring AWS or external provider credentials.

---

## Verification Scripts

```bash
npm run typecheck   # Strict TypeScript check (tsc --noEmit)
npm run lint        # ESLint verification across src/ and tests/
npm run test        # Vitest deterministic transfer & routing unit tests
npm run build       # Production Next.js server build
npm run start       # Start production server on port 3001
```

---

## Architecture & Documentation

- [docs/PRODUCT_BLUEPRINT.md](docs/PRODUCT_BLUEPRINT.md) — Complete 27-module product vision, Fog Mode problem statement, and founder itinerary motivation
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — Feature-oriented codebase layout, AWS target topology, and deterministic transfer formulas
- [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) — Brand color system, Geist typography, SVG logo geometry, and accessibility standards
- [docs/DEVELOPMENT_PROGRESS.md](docs/DEVELOPMENT_PROGRESS.md) — Module-by-module status matrix (`Completed`, `Simulated`, `Requires external API`, `Planned`, `Tested`)
- [docs/API_INTEGRATIONS.md](docs/API_INTEGRATIONS.md) — AWS Cognito, DynamoDB, Bedrock, EventBridge/SQS/SNS, Open-Meteo, and transit provider contracts
- [docs/DECISIONS.md](docs/DECISIONS.md) — Architecture Decision Records (ADRs)
