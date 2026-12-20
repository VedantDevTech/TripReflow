# TripReflow — Brand & Design System

## 1. Design Philosophy

TripReflow is designed with the visual rigor, calm precision, and typographic clarity of an established international TravelTech SaaS platform. When a passenger's train is delayed in winter fog at 11:30 PM, the interface must reduce cognitive load—presenting timestamps, buffer margins, data freshness, and actionable alternatives at a glance.

### Core Tenets
- **Precision Over Decoration:** Every diagram, badge, and motion transition communicates route topology, schedule slack, or disruption recovery.
- **Tabular Numerical Clarity:** Times (`09:30 AM`), durations (`1h 40m`), transfer margins (`+40 min` / `50 min shortfall`), and INR fares (`₹1,420`) always render with `font-variant-numeric: tabular-nums` so numbers align cleanly in comparisons and live sliders.
- **Accessible Contrast First:** While `#00B8A9` (Travel Teal) serves as our vibrant brand accent on dark surfaces and graphical route strokes, text and interactive badges on light surfaces use accessible deep teal variants (`#007F75` and `#00665E`) meeting WCAG AA contrast ratios (`>= 4.5:1`).

---

## 2. Color Palette & Semantic Tokens

### Brand Primitives
| Token Name | Hex | Role |
|---|---|---|
| **Midnight Navy** | `#081B33` | Brand anchor, primary dark surface, wordmark & hero structural framing |
| **Royal Blue** | `#2563EB` | Primary interactive CTA, active route paths, focus rings |
| **Travel Teal** | `#00B8A9` | Intelligent rerouting accent, brand mark recovery vector, dark-surface highlight |
| **Accessible Teal** | `#007F75` | High-contrast teal text/labels on `#FFFFFF` and `#F8FAFC` surfaces |
| **Ice White** | `#F8FAFC` | Secondary section canvas, subtle table headers, input backgrounds |
| **Pure White** | `#FFFFFF` | Primary page canvas and elevated surface cards |
| **Primary Text (Ink)** | `#0F172A` | Headlines, primary metrics, station names |
| **Secondary Text (Slate)** | `#475569` | Supporting descriptions, metadata labels, secondary captions |

### Connection Risk Status Semantics
- **Comfortable / Safe (`>= 20 min` margin):** Emerald (`#047857` text on `#ECFDF5` subtle background, `#A7F3D0` border)
- **Tight / Caution (`5–19 min` margin):** Amber (`#B45309` text on `#FFFBEB` subtle background, `#FDE68A` border)
- **High Risk (`0–4 min` margin):** Orange-Red (`#C2410C` text on `#FFF7ED` subtle background, `#FED7AA` border)
- **Missed / Shortfall (`< 0 min` margin):** Rose-Red (`#BE123C` text on `#FFF1F2` subtle background, `#FECDD3` border)
- **Insufficient Telemetry:** Neutral Slate (`#334155` text on `#F1F5F9` subtle background, `#CBD5E1` border)

### Dark Mode Readiness
`src/app/globals.css` defines complete `:root` (default premium light theme) and `.dark` CSS custom properties (`--background`, `--foreground`, `--card`, `--primary`, `--accent`, `--border`, `--muted`, `--ring`) enabling seamless theme switching in future user settings without refactoring component classes.

---

## 3. Typography

- **Primary Sans:** **Geist Sans** (`geist/font/sans`) — Clean geometric-grotesque legibility across dense itineraries, station codes, and confident display headlines.
- **Technical / Monospace:** **Geist Mono** (`geist/font/mono`) — Used selectively for train numbers (`12124`, `12951`), station codes (`PUNE`, `CSMT`, `NDLS`), and telemetry freshness badges.
- **Scale & Rhythm:**
  - Hero Headline: `clamp(2.35rem, 4.6vw, 3.75rem)`, `font-semibold`, `tracking-tight`, `leading-[1.08]`
  - Section Title: `clamp(1.75rem, 3vw, 2.5rem)`, `font-semibold`, `tracking-tight`, `leading-[1.15]`
  - Card Heading: `1.125rem` (`18px`), `font-semibold`, `leading-snug`
  - Body Copy: `1rem` (`16px`), `leading-relaxed` (`1.625`)
  - Micro-labels & Eyebrows: `0.75rem` (`12px`), `font-medium`, `tracking-wider`

---

## 4. Original TripReflow Brand Identity

### Logo Concept
The TripReflow symbol depicts a **continuous transit trajectory** originating at a lower-left origin node, encountering a subtle disruption marker along the straight corridor, smoothly **reflowing upward along a precision teal bypass arc**, and forming both a **forward directional arrowhead** and an architectural **letter "T"** canopy along the top bar.

### Asset Suite (`public/brand/` & `src/components/branding/`)
1. **Primary Horizontal Logo (Light Background):** Midnight Navy `#081B33` & Travel Teal `#00B8A9` symbol paired with bespoke `TripReflow` typography.
2. **Primary Horizontal Logo (Dark Background):** Pure White `#FFFFFF` & Travel Teal `#00B8A9` variant for dark headers/cards.
3. **Standalone Brand Symbol:** 40x40 scalable geometric mark for compact headers, mobile drawers, and app badges.
4. **Favicon (`src/app/icon.svg` & `public/brand/favicon.svg`):** High-contrast Midnight Navy rounded-square badge housing crisp white + teal reflow paths, legible down to `16×16px`.

---

## 5. Layout, Elevation & Motion Guidelines

- **Container:** Max width `1320px` with responsive horizontal gutters (`20px` mobile, `24px` tablet, `32px–40px` desktop).
- **Borders & Shadows:** `1px solid` subtle slate borders (`#E2E8F0`) paired with natural low-opacity navy shadows (`shadow-subtle`, `shadow-card`, `shadow-elevated`). Zero heavy neon glows or frosted-glass blur overload.
- **Motion & Accessibility:**
  - Powered by `motion/react` with `useReducedMotion()` respected across route animations, tab transitions, and itinerary reveals.
  - Interactive controls maintain `>= 40px` touch targets on mobile viewports (`360px`, `390px`) and explicit `:focus-visible` keyboard rings (`ring-2 ring-brand-royal ring-offset-2`).
- **Strict Anti-Patterns Enforced:**
  - Zero emojis used as UI icons (100% custom SVGs + Lucide icons)
  - Zero purple/magenta AI gradients
  - Zero fabricated customer logos, fake user counts, fake testimonials, or invented probability percentages
  - Zero horizontal viewport overflow across `360px` through `1920px`
