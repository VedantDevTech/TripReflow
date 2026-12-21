"use client";

import * as React from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  GitFork,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { buildPuneMumbaiDelhiCorridorMap } from "@/components/maps/corridor-presets";
import { JourneyGeoMap } from "@/components/maps/journey-geo-map";
import {
  EXTENDED_RECOVERY_CENTER_ALTERNATIVES,
  OFFICIAL_FOG_MODE_JOURNEY,
} from "@/data/demo/fog-simulator";
import {
  evaluateRecoveryOptions,
  filterAndSortRecoveryAlternatives,
  type RecoveryCenterSortFilter,
} from "@/features/recovery";
import type { EvaluatedRecoveryAlternative, WeatherCondition } from "@/types/journey";
import { cn, formatINR, parseClockToMinutes } from "@/lib/utils";

const BASE_ORIGIN_DATE_LABEL = "21 Dec 2026";
const NEXT_DAY_DATE_LABEL = "22 Dec 2026";

export function RecoveryCenterView() {
  const [firstTrainDelay, setFirstTrainDelay] = React.useState(55);
  const [passengers, setPassengers] = React.useState(1);
  const [extraBudgetCap, setExtraBudgetCap] = React.useState(2000);
  const [deadlineClock, setDeadlineClock] = React.useState("08:30");
  const [weatherCondition, setWeatherCondition] =
    React.useState<WeatherCondition>("moderate_fog");
  const [currentPositionCode, setCurrentPositionCode] = React.useState("LNL");

  // Filters & sorting
  const [sortBy, setSortBy] =
    React.useState<RecoveryCenterSortFilter>("recommended");
  const [withinBudgetOnly, setWithinBudgetOnly] = React.useState(false);
  const [beforeDeadlineOnly, setBeforeDeadlineOnly] = React.useState(false);
  const [independentOnly, setIndependentOnly] = React.useState(false);

  // Explicit confirmation flow (never auto-applies recovery without explicit confirmation!)
  const [stagedAlternativeId, setStagedAlternativeId] = React.useState<
    string | null
  >(null);
  const [confirmedAlternativeId, setConfirmedAlternativeId] = React.useState<
    string | null
  >(null);

  const summary = React.useMemo(
    () =>
      evaluateRecoveryOptions({
        alternatives: EXTENDED_RECOVERY_CENTER_ALTERNATIVES,
        riskStatus: firstTrainDelay >= 40 ? "missed" : "tight",
        firstTrainDelayMinutes: firstTrainDelay,
        secondTrainDelayMinutes: 0,
        weatherCondition,
        dataFreshness: "live",
        checkpoints: OFFICIAL_FOG_MODE_JOURNEY.checkpoints,
        currentPositionCode,
        passengers,
        maxExtraBudgetINR: extraBudgetCap,
        destinationArrivalDeadlineMinutes: deadlineClock
          ? parseClockToMinutes(deadlineClock, 1)
          : undefined,
      }),
    [
      firstTrainDelay,
      weatherCondition,
      currentPositionCode,
      passengers,
      extraBudgetCap,
      deadlineClock,
    ]
  );

  const displayedList = React.useMemo(
    () =>
      filterAndSortRecoveryAlternatives({
        evaluated: summary.allEvaluated,
        sortBy,
        withinBudgetOnly,
        beforeDeadlineOnly,
        independentOnly,
      }),
    [
      summary.allEvaluated,
      sortBy,
      withinBudgetOnly,
      beforeDeadlineOnly,
      independentOnly,
    ]
  );

  const stagedOption: EvaluatedRecoveryAlternative | null = React.useMemo(
    () =>
      stagedAlternativeId
        ? summary.allEvaluated.find(
            (x) => x.alternative.id === stagedAlternativeId
          ) ?? null
        : null,
    [stagedAlternativeId, summary.allEvaluated]
  );

  const confirmedOption: EvaluatedRecoveryAlternative | null = React.useMemo(
    () =>
      confirmedAlternativeId
        ? summary.allEvaluated.find(
            (x) => x.alternative.id === confirmedAlternativeId
          ) ?? null
        : null,
    [confirmedAlternativeId, summary.allEvaluated]
  );

  const mapData = React.useMemo(
    () =>
      buildPuneMumbaiDelhiCorridorMap({
        isDisrupted: firstTrainDelay >= 35,
        isRecoveredEarlySwitch: Boolean(confirmedOption || stagedOption),
        positionMode: "estimated",
      }),
    [firstTrainDelay, confirmedOption, stagedOption]
  );

  const stayVsSwitch = summary.stayAboardComparison;

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">
            Disruption Recovery Center
          </h1>
          <span className="rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            Shared-Failure Detection • Explicit Confirmation Required
          </span>
        </div>
        <p className="text-sm text-muted-foreground">
          Compare independent vs. correlated backup routes, inspect Stay Aboard vs. Switch Early math, and preview your before-and-after itinerary before confirming any change.
        </p>
      </div>

      {/* Controls Strip */}
      <div className="rounded-2xl border border-border bg-card p-5 shadow-subtle grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <div className="flex justify-between text-xs mb-1.5">
            <label htmlFor="rc-delay" className="font-semibold">
              Train 1 delay
            </label>
            <span className="font-mono font-semibold text-primary tabular-nums">
              +{firstTrainDelay}m
            </span>
          </div>
          <input
            id="rc-delay"
            type="range"
            min={0}
            max={150}
            step={5}
            value={firstTrainDelay}
            onChange={(e) => {
              setFirstTrainDelay(Number(e.target.value));
              setConfirmedAlternativeId(null);
            }}
            className="w-full accent-brand-royal"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs mb-1.5">
            <label htmlFor="rc-budget" className="font-semibold">
              Extra budget cap
            </label>
            <span className="font-mono font-semibold text-primary tabular-nums">
              {formatINR(extraBudgetCap)}
            </span>
          </div>
          <input
            id="rc-budget"
            type="range"
            min={400}
            max={5500}
            step={100}
            value={extraBudgetCap}
            onChange={(e) => {
              setExtraBudgetCap(Number(e.target.value));
              setConfirmedAlternativeId(null);
            }}
            className="w-full accent-brand-royal"
          />
        </div>

        <div>
          <label htmlFor="rc-pos" className="block text-xs font-semibold mb-1.5">
            Current checkpoint
          </label>
          <select
            id="rc-pos"
            value={currentPositionCode}
            onChange={(e) => setCurrentPositionCode(e.target.value)}
            className="h-10 w-full rounded-xl border border-input bg-background px-3 text-xs"
          >
            {OFFICIAL_FOG_MODE_JOURNEY.checkpoints.map((cp) => (
              <option key={cp.code} value={cp.code}>
                {cp.name} ({cp.code})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="rc-deadline"
            className="block text-xs font-semibold mb-1.5"
          >
            Next-day Delhi deadline
          </label>
          <input
            id="rc-deadline"
            type="time"
            value={deadlineClock}
            onChange={(e) => setDeadlineClock(e.target.value)}
            className="h-10 w-full rounded-xl border border-input bg-background px-3 text-xs"
          />
        </div>

        <div>
          <label htmlFor="rc-pax" className="block text-xs font-semibold mb-1.5">
            Travellers &amp; weather
          </label>
          <div className="grid grid-cols-2 gap-2">
            <select
              id="rc-pax"
              value={passengers}
              onChange={(e) => setPassengers(Number(e.target.value))}
              className="h-10 rounded-xl border border-input bg-background px-2 text-xs"
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n} pax
                </option>
              ))}
            </select>
            <select
              aria-label="Corridor weather"
              value={weatherCondition}
              onChange={(e) =>
                setWeatherCondition(e.target.value as WeatherCondition)
              }
              className="h-10 rounded-xl border border-input bg-background px-2 text-xs"
            >
              <option value="clear">Clear</option>
              <option value="light_mist">Mist</option>
              <option value="moderate_fog">Fog</option>
              <option value="dense_fog">Dense fog</option>
            </select>
          </div>
        </div>
      </div>

      {/* Stay Aboard vs Switch Early Comparison + Map */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-5 rounded-2xl border border-border bg-card p-5 shadow-subtle flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">
                Stay Aboard vs. Switch Early
              </h2>
              <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary capitalize">
                {stayVsSwitch.recommendedStrategy.replace(/_/g, " ")}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
              <div
                className={cn(
                  "rounded-xl border p-3.5 space-y-1",
                  stayVsSwitch.stayAboardFeasibleForOriginalConnection
                    ? "border-emerald-500/35 bg-emerald-500/5"
                    : "border-rose-500/35 bg-rose-500/5"
                )}
              >
                <p className="font-semibold">Option 1: Stay Aboard</p>
                <p className="text-muted-foreground">
                  {stayVsSwitch.stayAboardStationName} at{" "}
                  <strong className="text-foreground">
                    {stayVsSwitch.stayAboardArrivalFormatted}
                  </strong>
                </p>
                <p className="font-medium">
                  {stayVsSwitch.stayAboardSummary}
                </p>
              </div>

              <div className="rounded-xl border border-brand-teal/40 bg-brand-teal/10 p-3.5 space-y-1">
                <p className="font-semibold">Option 2: Switch Early</p>
                {stayVsSwitch.switchEarlyStationName ? (
                  <>
                    <p className="text-muted-foreground">
                      Alight at{" "}
                      <strong className="text-foreground">
                        {stayVsSwitch.switchEarlyStationName}
                      </strong>
                    </p>
                    <p className="font-medium">
                      +{formatINR(stayVsSwitch.switchEarlyExtraCostINR ?? 0)} •
                      Delhi {stayVsSwitch.switchEarlyArrivalAtDestinationFormatted}
                    </p>
                  </>
                ) : (
                  <p className="text-muted-foreground">
                    Intermediate switches already passed—rebook from terminal.
                  </p>
                )}
              </div>
            </div>

            <p className="text-xs text-muted-foreground leading-relaxed">
              {stayVsSwitch.rationale}
            </p>
          </div>

          {confirmedOption && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-xs space-y-1">
              <div className="flex items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Confirmed Recovery Active</span>
              </div>
              <p>
                <strong>{confirmedOption.alternative.title}</strong> (+
                {formatINR(confirmedOption.totalAdditionalCostINR)}, total{" "}
                {formatINR(confirmedOption.alternativeTotalGroupCostINR)})
              </p>
            </div>
          )}
        </div>

        <div className="xl:col-span-7">
          <JourneyGeoMap
            title="Original vs. Replacement Corridor Map"
            subtitle="Dashed crimson = disrupted leg • Dashed/solid teal-blue = bypass recovery"
            markers={mapData.markers}
            segments={mapData.segments}
            heightClassName="h-[310px]"
          />
        </div>
      </div>

      {/* Explicit Before-and-After Confirmation Modal / Drawer Card */}
      {stagedOption && (
        <section
          aria-label="Confirm recovery itinerary"
          className="rounded-2xl border-2 border-primary bg-card p-5 sm:p-6 shadow-elevated space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                Before &amp; After Itinerary Preview — Explicit Confirmation Required
              </span>
              <h2 className="mt-1 text-lg font-semibold">
                Confirm switching to: {stagedOption.alternative.title}
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setStagedAlternativeId(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setConfirmedAlternativeId(stagedOption.alternative.id);
                  setStagedAlternativeId(null);
                }}
              >
                <Check className="h-4 w-4" />
                {stagedOption.budgetOverrunINR
                  ? `Approve +${formatINR(stagedOption.budgetOverrunINR)} Over-Budget & Apply`
                  : "Confirm & Apply Recovery"}
              </Button>
            </div>
          </div>

          {stagedOption.budgetOverrunINR !== null &&
            stagedOption.budgetOverrunINR > 0 && (
              <div className="flex items-center gap-2 rounded-xl border border-amber-500/45 bg-amber-500/10 p-3 text-xs font-medium text-amber-800 dark:text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  Budget notice: This option adds{" "}
                  {formatINR(stagedOption.totalAdditionalCostINR)}, exceeding
                  your {formatINR(extraBudgetCap)} extra-spend cap by{" "}
                  <strong>{formatINR(stagedOption.budgetOverrunINR)}</strong>.
                </span>
              </div>
            )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 text-xs">
            <div className="rounded-xl border border-border bg-secondary/40 p-4 space-y-1.5">
              <p className="font-semibold text-muted-foreground uppercase text-[11px]">
                Before (Original Disrupted Plan)
              </p>
              <p className="font-semibold text-sm">
                Pune Jn → Mumbai Central → New Delhi
              </p>
              <p className="text-muted-foreground">
                {stayVsSwitch.stayAboardSummary} • Base group fare{" "}
                <strong>{formatINR(stagedOption.baseJourneyGroupCostINR)}</strong>
              </p>
            </div>

            <div className="rounded-xl border border-brand-teal/40 bg-brand-teal/10 p-4 space-y-1.5">
              <p className="font-semibold text-brand-tealAccessible dark:text-brand-teal uppercase text-[11px]">
                After (Replacement Itinerary)
              </p>
              <p className="font-semibold text-sm">
                Switch at {stagedOption.alternative.switchingPoint} →{" "}
                {stagedOption.alternative.modes.join(" + ").replace(/_/g, " ")}
              </p>
              <p className="text-muted-foreground">
                Departs {stagedOption.effectiveAlternativeDepartureFormatted} •
                Arrives Delhi {stagedOption.effectiveDestinationArrivalFormatted} •
                New total{" "}
                <strong className="text-foreground">
                  {formatINR(stagedOption.alternativeTotalGroupCostINR)}
                </strong>{" "}
                (+{formatINR(stagedOption.totalAdditionalCostINR)})
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Filter & Sort Controls (All 8 Required Criteria + Independent Toggle) */}
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-subtle lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ["recommended", "Recommended"],
              ["cheapest", "Cheapest"],
              ["fastest", "Fastest"],
              ["most_reliable", "Most Reliable"],
              ["minimum_transfers", "Min Transfers"],
              ["shortest_distance", "Shortest Distance"],
              ["maximum_rest", "Max Rest"],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setSortBy(val)}
              className={cn(
                "rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors",
                sortBy === val
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary/60 text-muted-foreground hover:text-foreground"
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={withinBudgetOnly}
              onChange={(e) => setWithinBudgetOnly(e.target.checked)}
              className="h-4 w-4 rounded border-input text-primary"
            />
            <span>Within budget</span>
          </label>

          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={beforeDeadlineOnly}
              onChange={(e) => setBeforeDeadlineOnly(e.target.checked)}
              className="h-4 w-4 rounded border-input text-primary"
            />
            <span>Before deadline</span>
          </label>

          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={independentOnly}
              onChange={(e) => setIndependentOnly(e.target.checked)}
              className="h-4 w-4 rounded border-input text-primary"
            />
            <span>Independent only</span>
          </label>
        </div>
      </div>

      {/* Evaluated Alternatives Cards */}
      <div className="space-y-4">
        {displayedList.map((ev) => {
          const alt = ev.alternative;
          const isConfirmed = confirmedAlternativeId === alt.id;
          const canStage =
            ev.isFeasible || ev.requiresExplicitBudgetApproval;

          return (
            <article
              key={alt.id}
              className={cn(
                "rounded-2xl border bg-card p-5 shadow-subtle space-y-4 transition-all",
                isConfirmed
                  ? "border-emerald-500 ring-2 ring-emerald-500/20"
                  : ev.isFeasible
                    ? "border-border"
                    : "border-border opacity-80"
              )}
            >
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                      {alt.modes.map((m) => m.replace(/_/g, " ")).join(" → ")}
                    </span>
                    <span className="rounded-md bg-secondary px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                      {alt.scheduleType === "on_demand_bridge"
                        ? "On-Demand Cab Bridge + Fixed Rail"
                        : "Fixed-Schedule Service"}
                    </span>
                    {ev.isDependentAlternative ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                        <GitFork className="h-3 w-3" />
                        Dependent Feeder Risk
                      </span>
                    ) : (
                      <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                        Independent Option
                      </span>
                    )}
                  </div>

                  <h3 className="text-base font-semibold">{alt.title}</h3>
                  <p className="text-xs text-muted-foreground">
                    Original: Pune Jn → Mumbai Central → New Delhi{" "}
                    <ArrowRight className="inline h-3 w-3 mx-1" /> Replacement:
                    Switch at <strong>{alt.switchingPoint}</strong>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <div className="text-right">
                    <p className="font-mono text-lg font-semibold tabular-nums">
                      {formatINR(ev.alternativeTotalGroupCostINR)}
                    </p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      Extra +{formatINR(ev.totalAdditionalCostINR)}
                    </p>
                  </div>

                  {isConfirmed ? (
                    <Button size="sm" variant="midnight" disabled>
                      <Check className="h-3.5 w-3.5" />
                      Active Recovery
                    </Button>
                  ) : canStage ? (
                    <Button
                      type="button"
                      size="sm"
                      variant={
                        ev.requiresExplicitBudgetApproval ? "outline" : "default"
                      }
                      onClick={() => setStagedAlternativeId(alt.id)}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {ev.requiresExplicitBudgetApproval
                        ? "Review Over-Budget Option"
                        : "Preview & Select"}
                    </Button>
                  ) : (
                    <span className="rounded-lg bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400">
                      Infeasible
                    </span>
                  )}
                </div>
              </div>

              {/* 8-Column Detail Grid */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-8 rounded-xl bg-secondary/45 p-3 text-xs">
                <div>
                  <span className="block text-[10px] text-muted-foreground">
                    Departure
                  </span>
                  <strong className="font-mono tabular-nums">
                    {BASE_ORIGIN_DATE_LABEL}, {ev.effectiveAlternativeDepartureFormatted}
                  </strong>
                </div>

                <div>
                  <span className="block text-[10px] text-muted-foreground">
                    Arrival
                  </span>
                  <strong className="font-mono tabular-nums">
                    {alt.destinationArrivalDayOffset ? NEXT_DAY_DATE_LABEL : BASE_ORIGIN_DATE_LABEL},{" "}
                    {ev.effectiveDestinationArrivalFormatted}
                  </strong>
                </div>

                <div>
                  <span className="block text-[10px] text-muted-foreground">
                    Time saved
                  </span>
                  <strong className="tabular-nums">
                    {ev.timeSavedVsNextBestMinutes > 0
                      ? `${ev.timeSavedVsNextBestMinutes}m faster`
                      : "Baseline"}
                  </strong>
                </div>

                <div>
                  <span className="block text-[10px] text-muted-foreground">
                    Extra dist / changes
                  </span>
                  <strong className="tabular-nums">
                    +{ev.additionalDistanceKm} km • {ev.transfersCount} chg
                  </strong>
                </div>

                <div>
                  <span className="block text-[10px] text-muted-foreground">
                    Transfer margin
                  </span>
                  <strong
                    className={cn(
                      "tabular-nums",
                      ev.transferSlackMinutes < 0
                        ? "text-rose-600"
                        : "text-emerald-600 dark:text-emerald-400"
                    )}
                  >
                    {ev.transferSlackMinutes >= 0
                      ? `${ev.transferSlackMinutes}m spare`
                      : `Short ${Math.abs(ev.transferSlackMinutes)}m`}
                  </strong>
                </div>

                <div>
                  <span className="block text-[10px] text-muted-foreground">
                    Weather exposure
                  </span>
                  <strong className="capitalize">
                    {weatherCondition.replace(/_/g, " ")}
                  </strong>
                </div>

                <div>
                  <span className="block text-[10px] text-muted-foreground">
                    Decision cutoff
                  </span>
                  <strong className="font-mono tabular-nums">
                    {ev.decisionDeadlineFormatted}
                  </strong>
                </div>

                <div>
                  <span className="block text-[10px] text-muted-foreground">
                    Inventory status
                  </span>
                  <strong>{ev.inventoryDisclosureLabel}</strong>
                </div>
              </div>

              {ev.boardingRuleWarning && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{ev.boardingRuleWarning}</span>
                </div>
              )}

              {ev.sharedFailureWarning && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
                  <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{ev.sharedFailureWarning}</span>
                </div>
              )}

              {!ev.isFeasible && ev.infeasibilityNotes.length > 0 && (
                <p className="text-xs text-rose-600 dark:text-rose-400">
                  {ev.infeasibilityNotes.join(" • ")}
                </p>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
