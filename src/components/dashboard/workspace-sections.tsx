"use client";

import * as React from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  Bell,
  Check,
  FileText,
  FolderKanban,
  Info,
  MessageSquareWarning,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { GuestScenariosPanel } from "@/components/dashboard/guest-scenarios-panel";
import { DEMO_SEARCH_ROUTES } from "@/data/demo/search-routes";
import { DEMO_STATIONS } from "@/data/demo/stations";
import { MULTIMODAL_COMPARISON_OPTIONS } from "@/data/demo/multimodal";
import { DIGITAL_TWIN_SCENARIOS } from "@/data/demo/digital-twin";
import { OFFICIAL_FOG_MODE_JOURNEY } from "@/data/demo/fog-simulator";
import {
  searchAndRankDemoRoutes,
  suggestLocations,
} from "@/features/routing/route-engine";
import { evaluateTransferConnection } from "@/features/simulation/transfer-engine";
import { classifyVisibilityMeters } from "@/features/weather";
import type { WorkspaceSectionId } from "@/config/dashboard-nav";
import type {
  SavedJourneyRecord,
  TravelExpenseRecord,
  TravellerNotificationRecord,
} from "@/types/account";
import type { SearchModeFilter, TravelPreference } from "@/types/journey";
import { formatDurationMinutes, formatINR, cn } from "@/lib/utils";

export interface WorkspaceSectionRendererProps {
  section: Exclude<WorkspaceSectionId, "dashboard" | "settings">;
  mode: "authenticated" | "guest";
  journeys: SavedJourneyRecord[];
  expenses: TravelExpenseRecord[];
  notifications: TravellerNotificationRecord[];
  onMarkAllNotificationsRead?: () => void;
}

export function WorkspaceSectionRenderer({
  section,
  mode,
  journeys,
  expenses,
  notifications,
  onMarkAllNotificationsRead,
}: WorkspaceSectionRendererProps) {
  switch (section) {
    case "plan":
      return <PlanJourneyWorkspace />;
    case "mission-planner":
      return <GuestScenariosPanel defaultScenario="scenario-b" />;
    case "routes":
      return <RouteExplorerWorkspace />;
    case "live-journey":
      return <LiveJourneyWorkspace mode={mode} journeys={journeys} />;
    case "weather":
      return <WeatherIntelligenceWorkspace />;
    case "recovery":
      return <RecoveryCenterWorkspace />;
    case "simulator":
      return <GuestScenariosPanel defaultScenario="scenario-a" />;
    case "assistant":
      return <AiCopilotWorkspace />;
    case "journeys":
      return <MyJourneysWorkspace mode={mode} journeys={journeys} />;
    case "documents":
      return <DocumentsPreviewWorkspace />;
    case "expenses":
      return <ExpensesWorkspace mode={mode} expenses={expenses} />;
    case "groups":
      return <GroupsWorkspace />;
    case "community":
      return <CommunityReportsWorkspace />;
    case "notifications":
      return (
        <NotificationsWorkspace
          mode={mode}
          notifications={notifications}
          onMarkAllRead={onMarkAllNotificationsRead}
        />
      );
    case "help":
      return <HelpSupportWorkspace />;
  }
}

/* ============================================================
   1. PLAN JOURNEY WORKSPACE
   ============================================================ */
function PlanJourneyWorkspace() {
  const [fromInput, setFromInput] = React.useState("Pune Junction");
  const [toInput, setToInput] = React.useState("New Delhi");
  const [departureDate, setDepartureDate] = React.useState("2026-12-21");
  const [departureTime, setDepartureTime] = React.useState("06:00");
  const [passengers, setPassengers] = React.useState(1);
  const [modeFilter, setModeFilter] = React.useState<SearchModeFilter>("all");
  const [preference, setPreference] =
    React.useState<TravelPreference>("best_overall");
  const [deadlineTime, setDeadlineTime] = React.useState("");

  const fromSuggestions = React.useMemo(
    () => suggestLocations(DEMO_STATIONS, fromInput, 5),
    [fromInput]
  );
  const toSuggestions = React.useMemo(
    () => suggestLocations(DEMO_STATIONS, toInput, 5),
    [toInput]
  );

  const evaluation = React.useMemo(
    () =>
      searchAndRankDemoRoutes({
        stations: DEMO_STATIONS,
        catalog: DEMO_SEARCH_ROUTES,
        fromInput,
        toInput,
        modeFilter,
        preference,
        departureDateISO: departureDate,
        departureTime24: departureTime,
        arrivalDeadlineDateISO: deadlineTime ? "2026-12-22" : undefined,
        arrivalDeadline24: deadlineTime || undefined,
        passengers,
      }),
    [
      fromInput,
      toInput,
      modeFilter,
      preference,
      departureDate,
      departureTime,
      deadlineTime,
      passengers,
    ]
  );

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">Plan Journey</h1>
          <span className="rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            7-Category Structured Terminal Matching • Sample Corridors
          </span>
        </div>
        <p className="text-sm text-muted-foreground">
          Search station-specific or city-wide connected routes. Nearby terminals are separated with connecting cab/auto time and cost.
        </p>
      </div>

      {/* Search Form */}
      <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-subtle space-y-4">
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-12 items-end">
          <div className="md:col-span-5">
            <label
              htmlFor="ws-plan-from"
              className="block text-xs font-semibold mb-1.5"
            >
              Origin city, station, or airport
            </label>
            <input
              id="ws-plan-from"
              list="ws-from-list"
              value={fromInput}
              onChange={(e) => setFromInput(e.target.value)}
              placeholder="e.g. Pune Junction, Pune Airport, Nashik"
              className="h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm"
            />
            <datalist id="ws-from-list">
              {fromSuggestions.map((s) => (
                <option key={s.id} value={s.name}>
                  {s.city} ({s.code})
                </option>
              ))}
            </datalist>
          </div>

          <div className="md:col-span-2 flex justify-center">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setFromInput(toInput);
                setToInput(fromInput);
              }}
              aria-label="Swap origin and destination"
              className="w-full md:w-auto"
            >
              <ArrowLeftRight className="h-4 w-4" />
              <span className="md:hidden">Swap</span>
            </Button>
          </div>

          <div className="md:col-span-5">
            <label
              htmlFor="ws-plan-to"
              className="block text-xs font-semibold mb-1.5"
            >
              Destination city, station, or airport
            </label>
            <input
              id="ws-plan-to"
              list="ws-to-list"
              value={toInput}
              onChange={(e) => setToInput(e.target.value)}
              placeholder="e.g. New Delhi, Bengaluru, Mumbai"
              className="h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm"
            />
            <datalist id="ws-to-list">
              {toSuggestions.map((s) => (
                <option key={s.id} value={s.name}>
                  {s.city} ({s.code})
                </option>
              ))}
            </datalist>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-5">
          <div>
            <label
              htmlFor="ws-dep-date"
              className="block text-xs font-semibold mb-1.5"
            >
              Departure date
            </label>
            <input
              id="ws-dep-date"
              type="date"
              value={departureDate}
              onChange={(e) => setDepartureDate(e.target.value)}
              className="h-10 w-full rounded-xl border border-input bg-background px-3 text-xs"
            />
          </div>

          <div>
            <label
              htmlFor="ws-dep-time"
              className="block text-xs font-semibold mb-1.5"
            >
              Earliest time
            </label>
            <input
              id="ws-dep-time"
              type="time"
              value={departureTime}
              onChange={(e) => setDepartureTime(e.target.value)}
              className="h-10 w-full rounded-xl border border-input bg-background px-3 text-xs"
            />
          </div>

          <div>
            <label
              htmlFor="ws-passengers"
              className="block text-xs font-semibold mb-1.5"
            >
              Travellers
            </label>
            <select
              id="ws-passengers"
              value={passengers}
              onChange={(e) => setPassengers(Number(e.target.value))}
              className="h-10 w-full rounded-xl border border-input bg-background px-3 text-xs"
            >
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? "Traveller" : "Travellers"}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="ws-mode"
              className="block text-xs font-semibold mb-1.5"
            >
              Mode filter
            </label>
            <select
              id="ws-mode"
              value={modeFilter}
              onChange={(e) => setModeFilter(e.target.value as SearchModeFilter)}
              className="h-10 w-full rounded-xl border border-input bg-background px-3 text-xs"
            >
              <option value="all">All Modes</option>
              <option value="trains">Trains</option>
              <option value="flights">Flights</option>
              <option value="buses">Buses</option>
              <option value="metro">Metro</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="ws-pref"
              className="block text-xs font-semibold mb-1.5"
            >
              Priority
            </label>
            <select
              id="ws-pref"
              value={preference}
              onChange={(e) =>
                setPreference(e.target.value as TravelPreference)
              }
              className="h-10 w-full rounded-xl border border-input bg-background px-3 text-xs"
            >
              <option value="best_overall">Best Overall</option>
              <option value="cheapest">Cheapest</option>
              <option value="fastest">Fastest</option>
              <option value="minimum_transfers">Minimum Transfers</option>
              <option value="maximum_rest">Maximum Rest</option>
              <option value="shortest_distance">Shortest Distance</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="text-muted-foreground">Try station matching cases:</span>
          {[
            ["Pune Junction", "New Delhi"],
            ["Pune Airport", "New Delhi"],
            ["Nashik", "Bengaluru"],
            ["Puneville", "New Delhi"],
          ].map(([f, t]) => (
            <button
              key={`${f}-${t}`}
              type="button"
              onClick={() => {
                setFromInput(f!);
                setToInput(t!);
                setDeadlineTime("");
              }}
              className="rounded-lg border border-border bg-secondary/50 px-2.5 py-1 hover:border-primary hover:text-primary"
            >
              {f} → {t}
            </button>
          ))}
        </div>
      </div>

      {/* Search Results */}
      {evaluation.status === "unknown_location" ||
      evaluation.status === "unsupported_coverage" ? (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-5 text-xs space-y-1.5">
          <p className="font-semibold text-sm flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            <span>
              {evaluation.status === "unknown_location"
                ? "Unrecognized location — never matched silently"
                : "Provider coverage pending for this corridor"}
            </span>
          </p>
          <p className="text-muted-foreground leading-relaxed">
            {evaluation.coverageMessage}
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {evaluation.routes.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-semibold">
                Exact Terminal Matches ({evaluation.routes.length})
              </h2>
              {evaluation.routes.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl border border-border bg-card p-5 shadow-subtle space-y-3"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                        {item.recommendedBadge ?? "Connected Route"}
                      </span>
                      <h3 className="mt-1 text-base font-semibold">
                        {item.modeCombinationLabel} — {item.viaSummary}
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        {item.reliabilityReason}
                      </p>
                    </div>
                    <div className="sm:text-right">
                      <p className="font-mono text-lg font-semibold tabular-nums">
                        {formatINR(item.totalGroupCostINR)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatDurationMinutes(item.totalDurationMinutes)} •{" "}
                        {item.transferCount} transfer(s)
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {evaluation.nearbyAlternatives.length > 0 && (
            <div className="space-y-3">
              <div className="rounded-xl border border-brand-teal/35 bg-brand-teal/10 p-3.5 text-xs">
                <strong>Nearby Terminal Options Separated:</strong> No departures leave directly from{" "}
                <strong>{evaluation.originHub?.name}</strong> for this query, so nearby city terminals are listed separately with connecting ride time and fare included.
              </div>

              {evaluation.nearbyAlternatives.map((near) => (
                <div
                  key={near.route.id}
                  className="rounded-2xl border border-border bg-card p-5 shadow-subtle space-y-2"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-xs font-semibold text-brand-tealAccessible dark:text-brand-teal">
                        {near.explanation}
                      </p>
                      <h3 className="mt-1 text-base font-semibold">
                        {near.route.modeCombinationLabel} — {near.route.viaSummary}
                      </h3>
                    </div>
                    <div className="sm:text-right">
                      <p className="font-mono text-lg font-semibold tabular-nums">
                        {formatINR(near.adjustedTotalGroupCostINR)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Total {formatDurationMinutes(near.adjustedTotalDurationMinutes)} incl. terminal transfer
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ============================================================
   2. ROUTE EXPLORER WORKSPACE
   ============================================================ */
function RouteExplorerWorkspace() {
  const [sortBy, setSortBy] = React.useState<"cost" | "duration" | "buffer">(
    "cost"
  );

  const sorted = React.useMemo(() => {
    return [...MULTIMODAL_COMPARISON_OPTIONS].sort((a, b) => {
      if (sortBy === "cost") return a.doorToDoorCostINR - b.doorToDoorCostINR;
      if (sortBy === "duration")
        return a.totalDurationMinutes - b.totalDurationMinutes;
      return b.transferMarginMinutes - a.transferMarginMinutes;
    });
  }, [sortBy]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Multimodal Route Explorer
          </h1>
          <p className="text-sm text-muted-foreground">
            Compare 6 connected mode combinations side-by-side (Sample Pune → Delhi NCR fares).
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-border bg-card p-1">
          {(
            [
              ["cost", "Lowest Cost"],
              ["duration", "Fastest"],
              ["buffer", "Widest Buffer"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSortBy(key)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                sortBy === key
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {sorted.map((opt) => (
          <article
            key={opt.id}
            className="rounded-2xl border border-border bg-card p-5 shadow-subtle space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                  {opt.recommendedCategory}
                </span>
                <h2 className="mt-1.5 text-base font-semibold">
                  {opt.combinationLabel}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {opt.corridorSubtitle}
                </p>
              </div>
              <p className="font-mono text-lg font-semibold tabular-nums">
                {formatINR(opt.doorToDoorCostINR)}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 rounded-xl bg-secondary/50 p-3 text-xs">
              <div>
                <span className="block text-[11px] text-muted-foreground">
                  Duration
                </span>
                <strong className="tabular-nums">
                  {formatDurationMinutes(opt.totalDurationMinutes)}
                </strong>
              </div>
              <div>
                <span className="block text-[11px] text-muted-foreground">
                  Changes
                </span>
                <strong className="tabular-nums">{opt.changesCount}</strong>
              </div>
              <div>
                <span className="block text-[11px] text-muted-foreground">
                  Buffer
                </span>
                <strong className="tabular-nums">
                  {opt.transferMarginMinutes}m
                </strong>
              </div>
            </div>

            <p className="text-xs text-muted-foreground leading-relaxed">
              {opt.reliabilityNote}
            </p>
          </article>
        ))}
      </div>
    </div>
  );
}

/* ============================================================
   3. LIVE JOURNEY DIGITAL TWIN WORKSPACE
   ============================================================ */
function LiveJourneyWorkspace({
  mode,
  journeys,
}: {
  mode: "authenticated" | "guest";
  journeys: SavedJourneyRecord[];
}) {
  const [scenarioKey, setScenarioKey] = React.useState<"normal" | "disrupted">(
    "disrupted"
  );
  const scenario = DIGITAL_TWIN_SCENARIOS[scenarioKey];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Live Journey Digital Twin
          </h1>
          <p className="text-sm text-muted-foreground">
            {mode === "authenticated" && journeys.length === 0
              ? "Interactive corridor preview shown below—save a journey from Plan Journey to track your own trip."
              : "Connected timeline tracking scheduled vs. predicted arrival and early-switch decision windows."}
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-border bg-card p-1">
          <button
            type="button"
            onClick={() => setScenarioKey("normal")}
            className={cn(
              "rounded-lg px-3 py-1.5 text-xs font-semibold",
              scenarioKey === "normal"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground"
            )}
          >
            On time
          </button>
          <button
            type="button"
            onClick={() => setScenarioKey("disrupted")}
            className={cn(
              "rounded-lg px-3 py-1.5 text-xs font-semibold",
              scenarioKey === "disrupted"
                ? "bg-amber-500 text-white"
                : "text-muted-foreground"
            )}
          >
            Fog delay (+55m)
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-6 shadow-subtle space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">{scenario.corridorName}</h2>
          <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
            Resilience {scenario.resilienceScore}/100 • {scenario.decisionWindowCountdown}
          </span>
        </div>
        <p className="text-xs text-muted-foreground">{scenario.changeHistoryNote}</p>

        <ol className="space-y-3">
          {scenario.nodes.map((node) => (
            <li
              key={node.id}
              className="flex flex-col gap-2 rounded-xl border border-border bg-background p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="text-sm font-semibold">
                  {node.station} ({node.code}) — {node.legLabel}
                </p>
                <p className="text-xs text-muted-foreground">{node.note}</p>
              </div>
              <div className="text-xs sm:text-right">
                <p className="font-mono font-semibold tabular-nums">
                  Predicted: {node.predictedTime}
                </p>
                <p className="text-muted-foreground tabular-nums">
                  Scheduled: {node.scheduledTime}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/* ============================================================
   4. WEATHER INTELLIGENCE WORKSPACE
   ============================================================ */
function WeatherIntelligenceWorkspace() {
  const [visibilityMeters, setVisibilityMeters] = React.useState(650);
  const condition = classifyVisibilityMeters(visibilityMeters);

  const cushionMap = {
    clear: { label: "Clear visibility", extraMinutes: 0 },
    light_mist: { label: "Light morning mist", extraMinutes: 5 },
    moderate_fog: { label: "Moderate winter fog", extraMinutes: 15 },
    dense_fog: { label: "Dense winter fog alert", extraMinutes: 25 },
  }[condition];

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">
            Weather &amp; Winter Fog Intelligence
          </h1>
          <span className="rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            Open-Meteo Adapter Ready • Interactive Visibility Classifier
          </span>
        </div>
        <p className="text-sm text-muted-foreground">
          Test how corridor visibility automatically adjusts recommended rail transfer safety buffers.
        </p>
      </div>

      <div className="rounded-2xl border border-border bg-card p-6 shadow-subtle space-y-5">
        <div className="space-y-2">
          <div className="flex justify-between text-xs">
            <label htmlFor="vis-slider" className="font-semibold">
              Simulated corridor visibility (meters)
            </label>
            <span className="font-mono font-semibold text-primary tabular-nums">
              {visibilityMeters} m
            </span>
          </div>
          <input
            id="vis-slider"
            type="range"
            min={100}
            max={4000}
            step={50}
            value={visibilityMeters}
            onChange={(e) => setVisibilityMeters(Number(e.target.value))}
            className="w-full accent-brand-royal"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-border bg-background p-4">
            <p className="text-xs text-muted-foreground">Classified state</p>
            <p className="mt-1 text-base font-semibold">{cushionMap.label}</p>
          </div>
          <div className="rounded-xl border border-border bg-background p-4">
            <p className="text-xs text-muted-foreground">
              Added transfer safety buffer
            </p>
            <p className="mt-1 font-mono text-base font-semibold text-primary tabular-nums">
              +{cushionMap.extraMinutes} minutes
            </p>
          </div>
          <div className="rounded-xl border border-border bg-background p-4">
            <p className="text-xs text-muted-foreground">Live feed status</p>
            <p className="mt-1 text-xs font-medium text-muted-foreground">
              Open-Meteo live polling activates in Phase 3
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   5. RECOVERY CENTER WORKSPACE
   ============================================================ */
function RecoveryCenterWorkspace() {
  const [extraBudgetCap, setExtraBudgetCap] = React.useState(1600);
  const [passengers, setPassengers] = React.useState(1);

  const result = React.useMemo(
    () =>
      evaluateTransferConnection({
        scheduledArrival24: OFFICIAL_FOG_MODE_JOURNEY.leg1.scheduledArrival24,
        scheduledDeparture24:
          OFFICIAL_FOG_MODE_JOURNEY.leg2.scheduledDeparture24,
        firstTrainDelayMinutes: 65,
        secondTrainDelayMinutes: 0,
        requiredTransferMinutes: 20,
        weatherCondition: "moderate_fog",
        dataFreshness: "live",
        currentPositionCode: "LNL",
        passengers,
        maxExtraBudgetINR: extraBudgetCap,
      }),
    [extraBudgetCap, passengers]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Disruption Recovery Center
        </h1>
        <p className="text-sm text-muted-foreground">
          6-constraint validator checking intermediate station reachability, departure cutoffs, seat counts, and your extra-spend budget cap.
        </p>
      </div>

      <div className="rounded-2xl border border-border bg-card p-6 shadow-subtle space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <label htmlFor="rec-budget" className="font-semibold">
                Maximum extra recovery spend (group total)
              </label>
              <span className="font-mono font-semibold text-primary tabular-nums">
                {formatINR(extraBudgetCap)}
              </span>
            </div>
            <input
              id="rec-budget"
              type="range"
              min={300}
              max={5000}
              step={100}
              value={extraBudgetCap}
              onChange={(e) => setExtraBudgetCap(Number(e.target.value))}
              className="w-full accent-brand-royal"
            />
          </div>

          <div>
            <label
              htmlFor="rec-pax"
              className="block text-xs font-semibold mb-1.5"
            >
              Group size
            </label>
            <select
              id="rec-pax"
              value={passengers}
              onChange={(e) => setPassengers(Number(e.target.value))}
              className="h-10 w-full rounded-xl border border-input bg-background px-3 text-xs"
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? "Passenger" : "Passengers"}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-3">
          {result.evaluatedAlternatives.map((ev) => (
            <div
              key={ev.alternative.id}
              className={cn(
                "rounded-xl border p-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between",
                ev.isFeasible
                  ? "border-border bg-background"
                  : "border-rose-500/25 bg-rose-500/5"
              )}
            >
              <div>
                <p className="text-sm font-semibold">{ev.alternative.title}</p>
                <p className="text-xs text-muted-foreground">
                  {ev.isFeasible
                    ? `Decide by ${ev.decisionDeadlineFormatted} • Switch at ${ev.alternative.switchingPoint}`
                    : ev.infeasibilityNotes[0]}
                </p>
              </div>
              <span className="font-mono text-sm font-semibold tabular-nums">
                +{formatINR(ev.totalAdditionalCostINR)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   6. MULTILINGUAL AI COPILOT PREVIEW WORKSPACE
   ============================================================ */
function AiCopilotWorkspace() {
  const [lang, setLang] = React.useState<"en" | "hi" | "mr">("en");

  const responses = {
    en: {
      prompt:
        "My Pune–Mumbai train is delayed by 55 minutes in Lonavala fog. Should I stay aboard till Mumbai Central?",
      reply:
        "No—staying until Mumbai Central reaches at 10:25 AM, missing the 20-minute transfer for your 10:30 AM New Delhi train by 15 minutes. Step off early at Kalyan Junction (09:37 AM) and take a 48-minute connecting cab (+₹640) to Vasai Road to catch the same New Delhi train at 11:20 AM.",
    },
    hi: {
      prompt:
        "मेरी पुणे–मुंबई ट्रेन लोनावला कोहरे में 55 मिनट लेट है। क्या मुझे मुंबई सेंट्रल तक ट्रेन में रहना चाहिए?",
      reply:
        "नहीं — मुंबई सेंट्रल तक जाने पर आप सुबह 10:25 बजे पहुँचेंगे और 10:30 बजे की नई दिल्ली ट्रेन का 20-मिनट ट्रांसफर चूक जाएंगे। इसके बजाय कल्याण जंक्शन (09:37 AM) पर उतरें और वसई रोड तक 48-मिनट की कनेक्टिंग कैब (+₹640) लेकर 11:20 AM पर अपनी वही दिल्ली ट्रेन पकड़ें।",
    },
    mr: {
      prompt:
        "माझी पुणे–मुंबई एक्सप्रेस लोणावळ्याच्या धुक्यामुळे ५५ मिनिटे उशिराने धावत आहे. मी मुंबई सेंट्रलपर्यंतच राहू का?",
      reply:
        "नाही — मुंबई सेंट्रलला १०:२५ वाजता पोहोचल्यास १०:३० च्या नवी दिल्ली ट्रेनसाठी लागणारा २० मिनिटांचा प्लॅटफॉर्म बदल १५ मिनिटांनी हुकेल. त्याऐवजी कल्याण जंक्शनला (सकाळी ०९:३७) उतरा आणि वसई रोडपर्यंत कनेक्टिंग कॅबने (+₹६४०) जाऊन ११:२० वाजता तीच दिल्ली ट्रेन पकडा.",
    },
  }[lang];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">
              AI Travel Copilot
            </h1>
            <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
              Scripted Preview • Amazon Bedrock Pending
            </span>
          </div>
          <p className="text-sm text-muted-foreground">
            Multilingual guidance in English, Hindi, and Marathi grounded in TripReflow&apos;s deterministic transfer engine.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-border bg-card p-1">
          {(
            [
              ["en", "English"],
              ["hi", "हिन्दी"],
              ["mr", "मराठी"],
            ] as const
          ).map(([code, label]) => (
            <button
              key={code}
              type="button"
              onClick={() => setLang(code)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-semibold",
                lang === code
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground"
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-6 shadow-subtle space-y-4">
        <div className="rounded-xl bg-secondary/70 p-4 text-sm">
          <p className="text-[11px] font-semibold uppercase text-muted-foreground mb-1">
            Traveller Question (Sample)
          </p>
          <p>{responses.prompt}</p>
        </div>

        <div className="rounded-xl border border-primary/25 bg-primary/5 p-4 text-sm leading-relaxed">
          <p className="text-[11px] font-semibold uppercase text-primary mb-1">
            TripReflow Copilot Preview
          </p>
          <p>{responses.reply}</p>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   7. MY JOURNEYS WORKSPACE
   ============================================================ */
function MyJourneysWorkspace({
  mode,
  journeys,
}: {
  mode: "authenticated" | "guest";
  journeys: SavedJourneyRecord[];
}) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">My Journeys</h1>
        <p className="text-sm text-muted-foreground">
          {mode === "guest"
            ? "Sample itineraries in your isolated Guest Demo workspace."
            : "Your private saved itineraries protected by Cognito ownership checks."}
        </p>
      </div>

      {journeys.length > 0 ? (
        <div className="space-y-3.5">
          {journeys.map((j) => (
            <div
              key={j.journeyId}
              className="rounded-2xl border border-border bg-card p-5 shadow-subtle flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold capitalize text-primary">
                    {j.status}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {j.departureDateISO} • {j.departureTime24} → {j.arrivalTime24}
                  </span>
                </div>
                <h2 className="text-base font-semibold">{j.title}</h2>
                <p className="text-xs text-muted-foreground">
                  {j.weatherSummary} • Transfer buffer: {j.remainingTransferBufferMinutes}m
                </p>
              </div>
              <div className="sm:text-right">
                <p className="font-mono text-lg font-semibold tabular-nums">
                  {formatINR(j.estimatedTotalExpenseINR)}
                </p>
                <p className="text-xs text-muted-foreground">
                  Resilience {j.resilienceScore}/100
                </p>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center space-y-3">
          <FolderKanban className="h-8 w-8 text-primary mx-auto" />
          <h2 className="text-base font-semibold">No saved journeys yet</h2>
          <p className="text-xs text-muted-foreground max-w-md mx-auto">
            Your account starts completely clean—no sample trips are mixed into your personal list. Use Plan Journey to search connected routes.
          </p>
          <Button size="sm" asChild>
            <Link href="/plan">Search Routes</Link>
          </Button>
        </div>
      )}
    </div>
  );
}

/* ============================================================
   8. TRAVEL DOCUMENTS WORKSPACE (HONEST PHASE 3 PREVIEW)
   ============================================================ */
function DocumentsPreviewWorkspace() {
  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">
            Travel Documents &amp; PNR Vault
          </h1>
          <span className="rounded-md bg-secondary px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
            Planned — Phase 3 S3 &amp; Extraction
          </span>
        </div>
        <p className="text-sm text-muted-foreground">
          Upload rail, flight, and bus PDFs to automatically populate multi-leg schedules and refund rules.
        </p>
      </div>

      <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center space-y-3">
        <FileText className="h-8 w-8 text-primary mx-auto" />
        <h2 className="text-base font-semibold">
          Encrypted S3 Ticket Import Coming in Phase 3
        </h2>
        <p className="text-xs text-muted-foreground max-w-lg mx-auto leading-relaxed">
          Automatic PDF/SMS ticket parsing requires Amazon S3 bucket storage and document extraction permissions. Until configured, enter departure stations and times directly in Plan Journey or the What-If Simulator.
        </p>
      </div>
    </div>
  );
}

/* ============================================================
   9. TRAVEL EXPENSES WORKSPACE
   ============================================================ */
function ExpensesWorkspace({
  mode,
  expenses,
}: {
  mode: "authenticated" | "guest";
  expenses: TravelExpenseRecord[];
}) {
  const total = expenses.reduce((s, e) => s + e.amountINR, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Travel Expenses &amp; Refund Eligibility
          </h1>
          <p className="text-sm text-muted-foreground">
            {mode === "guest"
              ? "Door-to-door sample fare ledger across rail, flights, metro, and local rides."
              : "Track door-to-door trip spend and delayed-train TDR refund eligibility."}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card px-4 py-2 text-right">
          <span className="block text-[11px] text-muted-foreground">
            Total tracked
          </span>
          <strong className="font-mono text-lg tabular-nums">
            {formatINR(total)}
          </strong>
        </div>
      </div>

      {expenses.length > 0 ? (
        <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-subtle">
          <ul className="divide-y divide-border">
            {expenses.map((exp) => (
              <li
                key={exp.expenseId}
                className="flex items-center justify-between gap-4 p-4 text-xs"
              >
                <div>
                  <p className="font-semibold text-sm">{exp.label}</p>
                  <p className="text-muted-foreground">
                    {exp.incurredDateISO}
                    {exp.isRefundEligible
                      ? " • Eligible for TDR reminder if train delay exceeds 3 hours"
                      : ""}
                  </p>
                </div>
                <span className="font-mono text-sm font-semibold tabular-nums">
                  {formatINR(exp.amountINR)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center space-y-2">
          <Wallet className="h-8 w-8 text-primary mx-auto" />
          <h2 className="text-base font-semibold">No recorded expenses yet</h2>
          <p className="text-xs text-muted-foreground max-w-md mx-auto">
            Door-to-door ticket and cab estimates appear here once you save a journey.
          </p>
        </div>
      )}
    </div>
  );
}

/* ============================================================
   10. FAMILY & GROUPS WORKSPACE
   ============================================================ */
function GroupsWorkspace() {
  const [groupSize, setGroupSize] = React.useState(4);
  const cabsNeeded = Math.ceil(groupSize / 3);
  const sampleRailPerPerson = 685;
  const sampleCabPerVehicle = 640;
  const totalGroup =
    groupSize * sampleRailPerPerson + cabsNeeded * sampleCabPerVehicle;

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">
            Family &amp; Group Journeys
          </h1>
          <span className="rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            Group Fare Calculator Active • Shared Live Links in Phase 3
          </span>
        </div>
        <p className="text-sm text-muted-foreground">
          TripReflow prices per-seat tickets separately from shared 3-passenger autos and 4-passenger cabs.
        </p>
      </div>

      <div className="rounded-2xl border border-border bg-card p-6 shadow-subtle space-y-4">
        <div className="flex items-center justify-between text-xs">
          <label htmlFor="grp-size" className="font-semibold">
            Travellers in group
          </label>
          <span className="font-mono font-semibold text-primary">
            {groupSize} travellers ({cabsNeeded} connecting cab{cabsNeeded > 1 ? "s" : ""})
          </span>
        </div>
        <input
          id="grp-size"
          type="range"
          min={1}
          max={9}
          value={groupSize}
          onChange={(e) => setGroupSize(Number(e.target.value))}
          className="w-full accent-brand-royal"
        />

        <div className="rounded-xl bg-secondary/50 p-4 text-xs flex items-center justify-between">
          <span>
            Sample group recovery cost ({groupSize} rail seats + {cabsNeeded} shared cab bridge)
          </span>
          <strong className="font-mono text-base tabular-nums">
            {formatINR(totalGroup)}
          </strong>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   11. COMMUNITY REPORTS WORKSPACE
   ============================================================ */
function CommunityReportsWorkspace() {
  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">
            Community Disruption Reports
          </h1>
          <span className="rounded-md bg-secondary px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
            Preview — Verified Crowd Reports in Phase 3
          </span>
        </div>
        <p className="text-sm text-muted-foreground">
          Station platform congestion, escalator outages, and fog observations from fellow travellers.
        </p>
      </div>

      <div className="rounded-2xl border border-border bg-card p-6 shadow-subtle space-y-3 text-xs">
        <div className="flex items-center gap-2 text-muted-foreground">
          <MessageSquareWarning className="h-4 w-4 text-primary" />
          <span>
            Live crowd submission is disabled until moderation &amp; DynamoDB GSI feeds are enabled in Phase 3. Sample format:
          </span>
        </div>
        <div className="rounded-xl border border-border bg-background p-4 space-y-1">
          <p className="font-semibold">
            Kalyan Junction — East Foot-Overbridge Busy (Sample Preview)
          </p>
          <p className="text-muted-foreground">
            Allow +6 extra minutes when walking from Platform 4 to prepaid cab stand with check-in luggage.
          </p>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   12. NOTIFICATIONS WORKSPACE
   ============================================================ */
function NotificationsWorkspace({
  mode,
  notifications,
  onMarkAllRead,
}: {
  mode: "authenticated" | "guest";
  notifications: TravellerNotificationRecord[];
  onMarkAllRead?: () => void;
}) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Notifications
          </h1>
          <p className="text-sm text-muted-foreground">
            {mode === "guest"
              ? "Sample disruption, fog, and departure alerts in Guest Demo mode."
              : "Threshold alerts when connections tighten or weather changes."}
          </p>
        </div>
        {notifications.length > 0 && onMarkAllRead && (
          <Button variant="outline" size="sm" onClick={onMarkAllRead}>
            <Check className="h-3.5 w-3.5" />
            Mark all read
          </Button>
        )}
      </div>

      {notifications.length > 0 ? (
        <ul className="space-y-3">
          {notifications.map((n) => (
            <li
              key={n.notificationId}
              className={cn(
                "rounded-2xl border p-4 text-xs space-y-1",
                !n.isRead
                  ? "border-primary/35 bg-card shadow-subtle"
                  : "border-border bg-card/70 opacity-80"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-sm">{n.title}</p>
                {!n.isRead && (
                  <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold text-primary">
                    New
                  </span>
                )}
              </div>
              <p className="text-muted-foreground leading-relaxed">
                {n.message}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center space-y-2">
          <Bell className="h-8 w-8 text-primary mx-auto" />
          <h2 className="text-base font-semibold">No notifications yet</h2>
          <p className="text-xs text-muted-foreground max-w-md mx-auto">
            Alerts trigger when an active journey&apos;s transfer buffer narrows below your preferred threshold.
          </p>
        </div>
      )}
    </div>
  );
}

/* ============================================================
   13. HELP & SUPPORT WORKSPACE
   ============================================================ */
function HelpSupportWorkspace() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Help &amp; Support
        </h1>
        <p className="text-sm text-muted-foreground">
          How TripReflow calculates connection safety, what is live vs. simulated, and how to configure cloud services.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-5 space-y-2 text-xs leading-relaxed">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <Activity className="h-4 w-4 text-primary" />
            <span>How transfer risk &amp; decision cutoffs work</span>
          </div>
          <p className="text-muted-foreground">
            Remaining buffer equals your second train&apos;s updated departure minus your first train&apos;s updated arrival and required platform walking time. Each backup route calculates its own Last Safe Decision Window from departure time, connecting ride duration, booking cutoff, and weather caution.
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 space-y-2 text-xs leading-relaxed">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <Info className="h-4 w-4 text-brand-teal" />
            <span>Data privacy &amp; honest boundaries</span>
          </div>
          <p className="text-muted-foreground">
            Passwords are never stored in browser storage or logged. Real user data is scoped to your Amazon Cognito subject ID in DynamoDB and never written to the Guest Demo store.
          </p>
        </div>
      </div>
    </div>
  );
}
