"use client";

import * as React from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bot,
  Bus,
  CalendarClock,
  Car,
  CheckCircle2,
  Clock,
  CloudFog,
  Compass,
  FileUp,
  Footprints,
  History,
  MapPin,
  Plane,
  Plus,
  Route,
  ShieldAlert,
  SlidersHorizontal,
  TrainFront,
  TramFront,
  Wallet,
} from "lucide-react";
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { DIGITAL_TWIN_SCENARIOS } from "@/data/demo/digital-twin";
import type { WorkspaceSectionId } from "@/config/dashboard-nav";
import type {
  FavouriteDestinationRecord,
  JourneyHistoryEventRecord,
  RecentSearchRecord,
  SavedJourneyRecord,
  TravelExpenseRecord,
  TravellerNotificationRecord,
  UserProfileRecord,
} from "@/types/account";
import { findStationWithCoordinates } from "@/data/demo/stations";
import type { TransportMode } from "@/types/journey";
import { formatINR } from "@/lib/utils";
import { cn } from "@/lib/utils";

interface DashboardHomeProps {
  mode: "authenticated" | "guest";
  profile: UserProfileRecord;
  journeys: SavedJourneyRecord[];
  notifications: TravellerNotificationRecord[];
  expenses: TravelExpenseRecord[];
  history: JourneyHistoryEventRecord[];
  favourites?: FavouriteDestinationRecord[];
  recentSearches?: RecentSearchRecord[];
  onNavigateSection?: (section: WorkspaceSectionId) => void;
}

const MODE_LABELS: Record<TransportMode, string> = {
  indian_railways: "Railways",
  mumbai_local: "Local Train",
  metro: "Metro",
  bus_govt: "Public Bus",
  bus_private: "AC Coach",
  flight: "Flight",
  taxi: "Cab",
  shared_cab: "Shared Cab",
  auto_rickshaw: "Auto",
  walking: "Walk",
  personal_vehicle: "Car",
};

const EXPENSE_CATEGORY_LABELS: Record<TravelExpenseRecord["category"], string> =
  {
    rail: "Railways",
    flight: "Flights",
    bus: "Buses",
    metro: "Metro",
    local_cab_auto: "Cabs & Autos",
    accommodation: "Accommodation",
    food: "Food & Meals",
    miscellaneous: "Miscellaneous",
    recovery_delta: "Backup Switches",
  };

const PIE_COLORS = ["#2563EB", "#00B8A9", "#0D2847", "#38BDF8", "#64748B"];

function ModeIcon({ mode }: { mode: TransportMode | "rest_window" }) {
  switch (mode) {
    case "indian_railways":
    case "mumbai_local":
      return <TrainFront className="h-3.5 w-3.5" />;
    case "metro":
      return <TramFront className="h-3.5 w-3.5" />;
    case "flight":
      return <Plane className="h-3.5 w-3.5" />;
    case "bus_govt":
    case "bus_private":
      return <Bus className="h-3.5 w-3.5" />;
    case "taxi":
    case "shared_cab":
    case "personal_vehicle":
    case "auto_rickshaw":
      return <Car className="h-3.5 w-3.5" />;
    case "walking":
    default:
      return <Footprints className="h-3.5 w-3.5" />;
  }
}

function getLocalGreeting(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function computeElapsedMinutes(
  depDateISO: string,
  depTime24: string,
  arrDateISO: string,
  arrTime24: string
): number {
  const dep = new Date(`${depDateISO}T${depTime24}:00`);
  const arr = new Date(`${arrDateISO}T${arrTime24}:00`);
  const diff = Math.round((arr.getTime() - dep.getTime()) / 60000);
  return Number.isFinite(diff) && diff > 0 ? diff : 0;
}

export function DashboardHome({
  mode,
  profile,
  journeys,
  notifications,
  expenses,
  history,
  favourites = [],
  recentSearches = [],
  onNavigateSection,
}: DashboardHomeProps) {
  const [greeting, setGreeting] = React.useState("Welcome");
  const [formattedDate, setFormattedDate] = React.useState("");
  const [twinMode, setTwinMode] = React.useState<"normal" | "disrupted">(
    "disrupted"
  );
  const [homeWeather, setHomeWeather] = React.useState<{
    tempC: number | null;
    desc: string;
    visibilityKm: number | null;
    source: string;
  } | null>(null);

  React.useEffect(() => {
    const city = profile.homeCity?.trim();
    if (!city) return;
    let active = true;
    const hub = findStationWithCoordinates(city);
    const loadWeather = async () => {
      try {
        let lat = hub?.latitude;
        let lon = hub?.longitude;
        if (lat === undefined || lon === undefined) {
          const geoRes = await fetch(
            `/api/geocode?q=${encodeURIComponent(city)}&limit=1`
          );
          if (!geoRes.ok) return;
          const geoJson = (await geoRes.json()) as {
            indexedResults?: { latitude: number; longitude: number }[];
            geocodedCities?: { latitude: number; longitude: number }[];
          };
          const match =
            geoJson.indexedResults?.[0] ?? geoJson.geocodedCities?.[0];
          lat = match?.latitude;
          lon = match?.longitude;
        }
        if (lat === undefined || lon === undefined) return;
        const wRes = await fetch(
          `/api/weather?lat=${lat}&lon=${lon}&name=${encodeURIComponent(city)}`
        );
        if (!wRes.ok) return;
        const wJson = (await wRes.json()) as {
          ok?: boolean;
          forecast?: {
            dataSource?: string;
            current?: {
              temperatureC?: number | null;
              weatherDescription?: string;
              visibilityMeters?: number | null;
            } | null;
          };
        };
        if (active && wJson.ok && wJson.forecast?.current) {
          const cur = wJson.forecast.current;
          setHomeWeather({
            tempC: cur.temperatureC ?? null,
            desc: cur.weatherDescription ?? "Available",
            visibilityKm:
              typeof cur.visibilityMeters === "number"
                ? Number((cur.visibilityMeters / 1000).toFixed(1))
                : null,
            source: "Open-Meteo Live",
          });
        }
      } catch {
        // Leave home weather blank if unreachable
      }
    };
    void loadWeather();
    return () => {
      active = false;
    };
  }, [profile.homeCity]);

  const savedJourneysCount = React.useMemo(
    () => journeys.filter((j) => j.status === "saved").length,
    [journeys]
  );

  const nextDepartureCountdown = React.useMemo(() => {
    const nowMs = Date.now();
    const candidates = journeys
      .filter((j) => j.status === "upcoming" || j.status === "active")
      .map((j) => ({
        journey: j,
        depMs: new Date(`${j.departureDateISO}T${j.departureTime24}:00`).getTime(),
      }))
      .filter((item) => Number.isFinite(item.depMs) && item.depMs > nowMs)
      .sort((a, b) => a.depMs - b.depMs);
    const next = candidates[0];
    if (!next) return null;
    const diffMinutes = Math.round((next.depMs - nowMs) / 60000);
    const days = Math.floor(diffMinutes / 1440);
    const hours = Math.floor((diffMinutes % 1440) / 60);
    return {
      title: next.journey.title,
      label: days > 0 ? `in ${days}d ${hours}h` : `in ${hours}h ${diffMinutes % 60}m`,
    };
  }, [journeys]);

  React.useEffect(() => {
    const now = new Date();
    setGreeting(getLocalGreeting(now.getHours()));
    setFormattedDate(
      new Intl.DateTimeFormat("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(now)
    );
  }, []);

  // Dynamically computed summary metrics from underlying arrays
  const upcomingJourneys = React.useMemo(
    () => journeys.filter((j) => j.status === "upcoming"),
    [journeys]
  );
  const activeJourneys = React.useMemo(
    () =>
      journeys.filter(
        (j) => j.status === "active" || j.status === "disrupted"
      ),
    [journeys]
  );
  const connectionsAtRiskCount = React.useMemo(
    () =>
      journeys.filter(
        (j) =>
          j.riskStatus === "tight" ||
          j.riskStatus === "high_risk" ||
          j.riskStatus === "missed"
      ).length,
    [journeys]
  );
  const totalEstimatedExpenseINR = React.useMemo(() => {
    if (expenses.length > 0) {
      return expenses.reduce((sum, item) => sum + item.amountINR, 0);
    }
    return journeys.reduce(
      (sum, item) => sum + item.estimatedTotalExpenseINR,
      0
    );
  }, [expenses, journeys]);

  // Mode distribution chart data calculated from journeys
  const modeDistributionData = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const journey of journeys) {
      for (const m of journey.modesSummary) {
        const label = MODE_LABELS[m] ?? m;
        counts.set(label, (counts.get(label) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .map(([name, legs]) => ({ name, legs }))
      .sort((a, b) => b.legs - a.legs);
  }, [journeys]);

  // Expense breakdown chart data calculated from expenses
  const expenseBreakdownData = React.useMemo(() => {
    const totals = new Map<TravelExpenseRecord["category"], number>();
    for (const exp of expenses) {
      totals.set(exp.category, (totals.get(exp.category) ?? 0) + exp.amountINR);
    }
    return Array.from(totals.entries())
      .map(([cat, amount]) => ({
        name: EXPENSE_CATEGORY_LABELS[cat],
        value: amount,
      }))
      .sort((a, b) => b.value - a.value);
  }, [expenses]);

  // Duration & transfer statistics calculated from journeys
  const durationAndTransferStats = React.useMemo(() => {
    if (journeys.length === 0) {
      return { avgHours: "0h", totalTransfers: 0, avgBufferMinutes: 0 };
    }
    const totalMinutes = journeys.reduce(
      (sum, j) =>
        sum +
        computeElapsedMinutes(
          j.departureDateISO,
          j.departureTime24,
          j.arrivalDateISO,
          j.arrivalTime24
        ),
      0
    );
    const avgMinutes = Math.round(totalMinutes / journeys.length);
    const totalTransfers = journeys.reduce(
      (sum, j) => sum + Math.max(0, j.modesSummary.length - 1),
      0
    );
    const avgBufferMinutes = Math.round(
      journeys.reduce((sum, j) => sum + j.remainingTransferBufferMinutes, 0) /
        journeys.length
    );

    return {
      avgHours: `${Math.floor(avgMinutes / 60)}h ${avgMinutes % 60}m`,
      totalTransfers,
      avgBufferMinutes,
    };
  }, [journeys]);

  const primaryActiveJourney = activeJourneys[0] ?? null;
  const twinScenario = DIGITAL_TWIN_SCENARIOS[twinMode];

  const renderSectionTrigger = (
    section: WorkspaceSectionId,
    href: string,
    content: React.ReactNode,
    className?: string
  ) => {
    if (mode === "guest" && onNavigateSection) {
      return (
        <button
          type="button"
          onClick={() => onNavigateSection(section)}
          className={className}
        >
          {content}
        </button>
      );
    }
    return (
      <Link href={href} className={className}>
        {content}
      </Link>
    );
  };

  return (
    <div className="space-y-6">
      {/* A. PERSONALIZED WELCOME SECTION */}
      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-subtle">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span>{formattedDate}</span>
              {profile.homeCity && (
                <>
                  <span>•</span>
                  <span className="inline-flex items-center gap-1 font-medium text-foreground">
                    <MapPin className="h-3.5 w-3.5 text-brand-teal" />
                    {profile.homeCity}
                  </span>
                </>
              )}
              {mode === "guest" && (
                <span className="rounded-full bg-brand-teal/15 px-2.5 py-0.5 text-[11px] font-semibold text-brand-tealAccessible dark:text-brand-teal">
                  Sample Demo Data
                </span>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
              {greeting}, {profile.preferredName || "Traveller"}
            </h1>
            <p className="text-sm text-muted-foreground max-w-2xl">
              {journeys.length > 0
                ? "Monitor your connected transfers, check winter weather cushions, and review backup connections before boarding."
                : "Your personal travel workspace is ready. Plan your first connected trip or test delay scenarios anytime."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {mode === "guest" && onNavigateSection ? (
              <Button onClick={() => onNavigateSection("plan")}>
                <Plus className="h-4 w-4" />
                Plan Journey
              </Button>
            ) : (
              <Button asChild>
                <Link href="/plan">
                  <Plus className="h-4 w-4" />
                  Plan Journey
                </Link>
              </Button>
            )}
          </div>
        </div>
      </section>

      {/* B. QUICK ACTIONS */}
      <section aria-label="Quick actions">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
          {(
            [
              {
                id: "plan" as WorkspaceSectionId,
                href: "/plan",
                label: "Plan Journey",
                sub: "Door-to-door search",
                icon: Compass,
              },
              {
                id: "assistant" as WorkspaceSectionId,
                href: "/assistant",
                label: "Ask AI",
                sub: "EN / HI / MR preview",
                icon: Bot,
              },
              {
                id: "documents" as WorkspaceSectionId,
                href: "/documents",
                label: "Import Ticket",
                sub: "PNR & ticket vault",
                icon: FileUp,
              },
              {
                id: "routes" as WorkspaceSectionId,
                href: "/routes",
                label: "Explore Routes",
                sub: "Compare 6 combinations",
                icon: Route,
              },
              {
                id: "simulator" as WorkspaceSectionId,
                href: "/simulator",
                label: "Simulate Disruption",
                sub: "Test train & fog delays",
                icon: SlidersHorizontal,
              },
            ] as const
          ).map((action) => {
            const Icon = action.icon;
            return (
              <React.Fragment key={action.id}>
                {renderSectionTrigger(
                  action.id,
                  action.href,
                  <>
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 text-left">
                      <span className="block text-xs font-semibold truncate">
                        {action.label}
                      </span>
                      <span className="block text-[11px] text-muted-foreground truncate">
                        {action.sub}
                      </span>
                    </span>
                  </>,
                  "flex items-center gap-3 rounded-2xl border border-border bg-card p-3.5 transition-all hover:border-primary/40 hover:shadow-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                )}
              </React.Fragment>
            );
          })}
        </div>
      </section>

      {/* C. CALCULATED JOURNEY SUMMARY CARDS */}
      <section aria-label="Journey summary metrics">
        <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
          <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-subtle space-y-2">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Upcoming journeys</span>
              <CalendarClock className="h-4 w-4 text-primary" />
            </div>
            <p className="text-2xl sm:text-3xl font-semibold tabular-nums">
              {upcomingJourneys.length}
            </p>
            <p className="text-xs text-muted-foreground">
              {upcomingJourneys.length === 0
                ? "No scheduled departures yet"
                : "Scheduled multi-leg itineraries"}
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-subtle space-y-2">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Active journeys</span>
              <Activity className="h-4 w-4 text-brand-teal" />
            </div>
            <p className="text-2xl sm:text-3xl font-semibold tabular-nums">
              {activeJourneys.length}
            </p>
            <p className="text-xs text-muted-foreground">
              {activeJourneys.length === 0
                ? "No trips currently in transit"
                : "Live transfer cushion tracked"}
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-subtle space-y-2">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Connections at risk</span>
              <ShieldAlert
                className={cn(
                  "h-4 w-4",
                  connectionsAtRiskCount > 0
                    ? "text-amber-500"
                    : "text-emerald-600"
                )}
              />
            </div>
            <p className="text-2xl sm:text-3xl font-semibold tabular-nums">
              {connectionsAtRiskCount}
            </p>
            <p className="text-xs text-muted-foreground">
              {connectionsAtRiskCount > 0
                ? "Backup switch option ready"
                : "All monitored transfers clear"}
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-subtle space-y-2">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{mode === "guest" ? "Estimated travel expenses" : "Recorded travel expenses"}</span>
              <Wallet className="h-4 w-4 text-primary" />
            </div>
            <p className="text-2xl sm:text-3xl font-semibold tabular-nums">
              {formatINR(totalEstimatedExpenseINR)}
            </p>
            <p className="text-xs text-muted-foreground">
              {mode === "guest"
                ? "Across 3 sample itineraries"
                : expenses.length > 0
                  ? `${expenses.length} recorded fare items`
                  : "Add expenses in Travel Expenses"}
            </p>
          </div>
        </div>

        {/* Personalized Real-User Signals Strip */}
        <div className="mt-3.5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-border bg-card p-4 shadow-subtle space-y-1">
            <p className="text-[11px] font-medium text-muted-foreground">
              Saved routes &amp; journeys
            </p>
            <p className="text-xl font-semibold tabular-nums">
              {savedJourneysCount}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {nextDepartureCountdown
                ? `Next: ${nextDepartureCountdown.label}`
                : "Ready to plan your next trip"}
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-card p-4 shadow-subtle space-y-1">
            <p className="text-[11px] font-medium text-muted-foreground">
              Favourite destinations
            </p>
            <p className="text-xl font-semibold tabular-nums">
              {favourites.length}
            </p>
            <p className="text-[11px] text-muted-foreground truncate">
              {favourites[0]?.name ?? "Star stations or routes in Plan Journey"}
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-card p-4 shadow-subtle space-y-1">
            <p className="text-[11px] font-medium text-muted-foreground">
              Recent searches
            </p>
            <p className="text-xl font-semibold tabular-nums">
              {recentSearches.length}
            </p>
            <p className="text-[11px] text-muted-foreground truncate">
              {recentSearches[0]
                ? `${recentSearches[0].originCode} → ${recentSearches[0].destinationCode}`
                : "Save searches for one-click repeat"}
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-card p-4 shadow-subtle space-y-1">
            <p className="text-[11px] font-medium text-muted-foreground">
              {profile.homeCity ? `Home Weather (${profile.homeCity})` : "Home City Weather"}
            </p>
            {homeWeather ? (
              <>
                <p className="text-xl font-semibold tabular-nums">
                  {homeWeather.tempC !== null ? `${homeWeather.tempC.toFixed(1)}°C` : "—"}
                </p>
                <p className="text-[11px] text-muted-foreground truncate">
                  {homeWeather.desc}
                  {homeWeather.visibilityKm !== null
                    ? ` • ${homeWeather.visibilityKm} km vis`
                    : ""}{" "}
                  • {homeWeather.source}
                </p>
              </>
            ) : (
              <>
                <p className="text-sm font-semibold text-muted-foreground">
                  {profile.homeCity ? "Loading forecast..." : "Set home city in Settings"}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Live Open-Meteo integration
                </p>
              </>
            )}
          </div>
        </div>
      </section>

      {/* D. ACTIVE JOURNEY DIGITAL TWIN + F. INTELLIGENT ALERTS */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Active Journey Digital Twin */}
        <section className="xl:col-span-8 rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-subtle space-y-5">
          {primaryActiveJourney ? (
            <>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-teal/15 px-2.5 py-0.5 text-[11px] font-semibold text-brand-tealAccessible dark:text-brand-teal">
                      <span className="h-1.5 w-1.5 rounded-full bg-brand-teal" />
                      Active Journey Digital Twin
                    </span>
                    {primaryActiveJourney.isDemoRecord && (
                      <span className="rounded-md bg-secondary px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                        Sample Corridor
                      </span>
                    )}
                  </div>
                  <h2 className="text-lg font-semibold">
                    {primaryActiveJourney.originName} ({primaryActiveJourney.originCode}) →{" "}
                    {primaryActiveJourney.destinationName} ({primaryActiveJourney.destinationCode})
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Departs {primaryActiveJourney.departureTime24} • Arrives{" "}
                    {primaryActiveJourney.arrivalTime24} next morning •{" "}
                    {primaryActiveJourney.weatherSummary}
                  </p>
                </div>

                {/* Scenario State Switcher */}
                <div className="inline-flex rounded-xl border border-border bg-secondary/70 p-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setTwinMode("normal")}
                    className={cn(
                      "rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                      twinMode === "normal"
                        ? "bg-card text-foreground shadow-subtle"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    On time
                  </button>
                  <button
                    type="button"
                    onClick={() => setTwinMode("disrupted")}
                    className={cn(
                      "rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                      twinMode === "disrupted"
                        ? "bg-amber-500 text-white shadow-subtle"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Fog delay (+55m)
                  </button>
                </div>
              </div>

              {/* Key Digital Twin Status Strip */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-border bg-secondary/40 p-3">
                  <p className="text-[11px] text-muted-foreground">
                    Transfer buffer
                  </p>
                  <p
                    className={cn(
                      "mt-0.5 text-sm font-semibold tabular-nums",
                      twinMode === "disrupted"
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-emerald-600 dark:text-emerald-400"
                    )}
                  >
                    {twinMode === "disrupted"
                      ? "Misses by 15 min"
                      : "38 min cushion"}
                  </p>
                </div>

                <div className="rounded-xl border border-border bg-secondary/40 p-3">
                  <p className="text-[11px] text-muted-foreground">
                    Decision countdown
                  </p>
                  <p className="mt-0.5 text-sm font-semibold tabular-nums">
                    {twinScenario.decisionWindowCountdown}
                  </p>
                </div>

                <div className="rounded-xl border border-border bg-secondary/40 p-3">
                  <p className="text-[11px] text-muted-foreground">
                    Weather condition
                  </p>
                  <p className="mt-0.5 text-sm font-semibold truncate">
                    {twinMode === "disrupted" ? "Lonavala fog" : "Clear mist"}
                  </p>
                </div>

                <div className="rounded-xl border border-border bg-secondary/40 p-3">
                  <p className="text-[11px] text-muted-foreground">
                    Resilience score
                  </p>
                  <p className="mt-0.5 text-sm font-semibold tabular-nums">
                    {twinScenario.resilienceScore}/100
                  </p>
                </div>
              </div>

              {/* Connected Journey Timeline */}
              <ol className="space-y-3">
                {twinScenario.nodes.map((node) => (
                  <li
                    key={node.id}
                    className={cn(
                      "flex flex-col gap-2 rounded-xl border p-3.5 sm:flex-row sm:items-center sm:justify-between",
                      node.status === "at_risk"
                        ? "border-rose-500/35 bg-rose-500/5"
                        : node.status === "recovered"
                          ? "border-brand-teal/40 bg-brand-teal/10"
                          : "border-border bg-background"
                    )}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-secondary text-foreground">
                        <ModeIcon mode={node.mode} />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-xs font-semibold">{node.station}</p>
                          <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                            {node.legLabel}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {node.note}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 sm:flex-col sm:items-end shrink-0 pl-10 sm:pl-0">
                      <span className="font-mono text-xs font-semibold tabular-nums">
                        {node.predictedTime}
                      </span>
                      {node.delayMinutes > 0 ? (
                        <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                          +{node.delayMinutes}m delay
                        </span>
                      ) : (
                        <span className="text-[11px] text-emerald-600 dark:text-emerald-400">
                          On schedule
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ol>

              {/* Recovery Alternative Banner */}
              {twinScenario.recoveryOption && (
                <div className="flex flex-col gap-3 rounded-xl border border-brand-teal/35 bg-brand-teal/10 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold">
                      {twinScenario.recoveryOption.title}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {twinScenario.recoveryOption.via} • Extra cost{" "}
                      <strong className="text-foreground">
                        +{formatINR(twinScenario.recoveryOption.extraCostINR)}
                      </strong>
                    </p>
                  </div>

                  {renderSectionTrigger(
                    "recovery",
                    "/recovery",
                    <>
                      <span>Open Recovery Center</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </>,
                    "inline-flex items-center gap-1.5 rounded-xl bg-brand-midnight px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90 shrink-0"
                  )}
                </div>
              )}
            </>
          ) : (
            /* Honest Empty State for Authenticated Accounts Without Journeys */
            <div className="flex flex-col items-center justify-center py-10 text-center space-y-4">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Route className="h-6 w-6" />
              </span>
              <div className="max-w-md space-y-1.5">
                <h2 className="text-lg font-semibold">
                  No active journeys on your account yet
                </h2>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Plan a multi-leg journey to monitor live station transfer buffers, weather cushions, and early-switch backup connections—or inspect our interactive sample scenarios in the Guest Demo.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                {mode === "guest" && onNavigateSection ? (
                  <Button size="sm" onClick={() => onNavigateSection("plan")}>
                    <Plus className="h-4 w-4" />
                    Plan Your First Journey
                  </Button>
                ) : (
                  <Button size="sm" asChild>
                    <Link href="/plan">
                      <Plus className="h-4 w-4" />
                      Plan Your First Journey
                    </Link>
                  </Button>
                )}
                <Button size="sm" variant="outline" asChild>
                  <Link href="/demo">Explore Sample Scenarios</Link>
                </Button>
              </div>
            </div>
          )}
        </section>

        {/* F. INTELLIGENT ALERTS */}
        <section className="xl:col-span-4 rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-subtle flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CloudFog className="h-4 w-4 text-primary" />
                <h2 className="text-base font-semibold">Intelligent Alerts</h2>
              </div>
              {mode === "guest" && (
                <span className="rounded bg-secondary px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                  Sample Alerts
                </span>
              )}
            </div>

            {notifications.length > 0 ? (
              <ul className="space-y-2.5">
                {notifications.slice(0, 5).map((item) => (
                  <li
                    key={item.notificationId}
                    className={cn(
                      "rounded-xl border p-3 text-xs space-y-1",
                      item.severity === "critical"
                        ? "border-rose-500/35 bg-rose-500/5"
                        : item.severity === "warning"
                          ? "border-amber-500/35 bg-amber-500/5"
                          : "border-border bg-background"
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold leading-snug">{item.title}</p>
                      {item.severity === "critical" ? (
                        <AlertTriangle className="h-3.5 w-3.5 text-rose-500 shrink-0 mt-0.5" />
                      ) : (
                        <Clock className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                      )}
                    </div>
                    <p className="text-muted-foreground leading-relaxed">
                      {item.message}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="rounded-xl border border-dashed border-border p-6 text-center space-y-2">
                <CheckCircle2 className="h-5 w-5 text-emerald-600 mx-auto" />
                <p className="text-xs font-semibold">All quiet right now</p>
                <p className="text-xs text-muted-foreground">
                  Winter fog advisories, connection warnings, and departure reminders appear here once you add a trip.
                </p>
              </div>
            )}
          </div>

          {renderSectionTrigger(
            "notifications",
            "/notifications",
            <>
              <span>Manage alert thresholds</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </>,
            "inline-flex items-center justify-between rounded-xl border border-border bg-secondary/50 px-3.5 py-2.5 text-xs font-semibold hover:bg-secondary"
          )}
        </section>
      </div>

      {/* E. UPCOMING JOURNEYS */}
      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-subtle space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Upcoming &amp; Monitored Journeys</h2>
            <p className="text-xs text-muted-foreground">
              Connected multi-leg itineraries with transfer cushions and estimated door-to-door fares.
            </p>
          </div>
          {renderSectionTrigger(
            "journeys",
            "/journeys",
            <span>View all</span>,
            "text-xs font-semibold text-primary hover:underline"
          )}
        </div>

        {journeys.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {journeys.map((journey) => (
              <article
                key={journey.journeyId}
                className="flex flex-col justify-between rounded-xl border border-border bg-background p-4 space-y-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize",
                        journey.riskStatus === "safe"
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                      )}
                    >
                      {journey.status} • {journey.remainingTransferBufferMinutes}m buffer
                    </span>
                    <span className="font-mono text-xs font-semibold tabular-nums">
                      {formatINR(journey.estimatedTotalExpenseINR)}
                    </span>
                  </div>

                  <h3 className="text-sm font-semibold leading-snug">
                    {journey.title}
                  </h3>

                  <p className="text-xs text-muted-foreground">
                    {journey.departureDateISO} at {journey.departureTime24} →{" "}
                    {journey.arrivalTime24}
                  </p>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {journey.modesSummary.map((m, idx) => (
                      <span
                        key={`${journey.journeyId}-${m}-${idx}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-border bg-secondary/60 px-2 py-1 text-[11px]"
                      >
                        <ModeIcon mode={m} />
                        <span>{MODE_LABELS[m]}</span>
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-border pt-3 text-xs">
                  <span className="text-muted-foreground">
                    Resilience:{" "}
                    <strong className="text-foreground tabular-nums">
                      {journey.resilienceScore}/100
                    </strong>
                  </span>
                  {renderSectionTrigger(
                    "simulator",
                    "/simulator",
                    <span className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">
                      Simulate delay
                      <ArrowRight className="h-3 w-3" />
                    </span>
                  )}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
            You haven&apos;t saved any upcoming journeys yet. Search a route on{" "}
            {renderSectionTrigger(
              "plan",
              "/plan",
              <span>Plan Journey</span>,
              "font-semibold text-primary hover:underline"
            )}{" "}
            to add your first connected itinerary.
          </div>
        )}
      </section>

      {/* G. TRAVEL ANALYTICS (RECHARTS) + H. RECENT ACTIVITY */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Travel Analytics */}
        <section className="xl:col-span-8 rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-subtle space-y-5">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold">Travel Analytics</h2>
              <p className="text-xs text-muted-foreground">
                Mode distribution, fare split, and transfer metrics calculated from your journeys.
              </p>
            </div>
            {journeys.length > 0 && (
              <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                <span>
                  Avg duration:{" "}
                  <strong className="text-foreground tabular-nums">
                    {durationAndTransferStats.avgHours}
                  </strong>
                </span>
                <span>•</span>
                <span>
                  Transfers:{" "}
                  <strong className="text-foreground tabular-nums">
                    {durationAndTransferStats.totalTransfers}
                  </strong>
                </span>
                <span>•</span>
                <span>
                  Avg buffer:{" "}
                  <strong className="text-foreground tabular-nums">
                    {durationAndTransferStats.avgBufferMinutes}m
                  </strong>
                </span>
              </div>
            )}
          </div>

          {journeys.length > 0 ? (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              {/* Bar Chart: Mode Distribution */}
              <div className="rounded-xl border border-border bg-background p-4 space-y-2">
                <p className="text-xs font-semibold">
                  Segments by Transport Mode
                </p>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={modeDistributionData}
                      margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                    >
                      <XAxis
                        dataKey="name"
                        tick={{ fontSize: 11, fill: "#64748B" }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: "#64748B" }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        formatter={(val: number) => [`${val} legs`, "Segments"]}
                        contentStyle={{
                          borderRadius: "12px",
                          fontSize: "12px",
                          border: "1px solid #CBD5E1",
                        }}
                      />
                      <Bar
                        dataKey="legs"
                        fill="#2563EB"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={36}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Pie Chart: Expense Breakdown */}
              <div className="rounded-xl border border-border bg-background p-4 space-y-2">
                <p className="text-xs font-semibold">
                  Expense Breakdown ({formatINR(totalEstimatedExpenseINR)})
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-2">
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={expenseBreakdownData}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={38}
                          outerRadius={64}
                          paddingAngle={3}
                        >
                          {expenseBreakdownData.map((entry, index) => (
                            <Cell
                              key={entry.name}
                              fill={PIE_COLORS[index % PIE_COLORS.length]}
                            />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(val: number) => formatINR(val)}
                          contentStyle={{
                            borderRadius: "12px",
                            fontSize: "12px",
                            border: "1px solid #CBD5E1",
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>

                  <ul className="space-y-2 text-xs">
                    {expenseBreakdownData.map((item, idx) => (
                      <li
                        key={item.name}
                        className="flex items-center justify-between gap-2"
                      >
                        <span className="inline-flex items-center gap-2 truncate">
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{
                              backgroundColor:
                                PIE_COLORS[idx % PIE_COLORS.length],
                            }}
                          />
                          <span className="truncate text-muted-foreground">
                            {item.name}
                          </span>
                        </span>
                        <span className="font-mono font-semibold tabular-nums">
                          {formatINR(item.value)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
              Mode distribution and fare breakdown charts populate automatically from your saved journeys and recorded tickets—no decorative placeholder numbers.
            </div>
          )}
        </section>

        {/* H. RECENT ACTIVITY */}
        <section className="xl:col-span-4 rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-subtle space-y-4">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-primary" />
            <h2 className="text-base font-semibold">Recent Activity</h2>
          </div>

          {history.length > 0 ? (
            <ol className="space-y-3">
              {history.map((ev) => (
                <li
                  key={ev.eventId}
                  className="relative rounded-xl border border-border bg-background p-3 text-xs space-y-1"
                >
                  <p className="font-semibold">{ev.title}</p>
                  <p className="text-muted-foreground leading-relaxed">
                    {ev.detail}
                  </p>
                </li>
              ))}
            </ol>
          ) : (
            <div className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
              Journey creation, route updates, delay checks, and simulations will be logged here chronologically.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
