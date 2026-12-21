"use client";

import * as React from "react";
import {
  AlertTriangle,
  AlarmClockOff,
  BellRing,
  Check,
  CheckCircle2,
  GitCompare,
  Home,
  Moon,
  RotateCcw,
  Sparkles,
  TrainFront,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  buildFounderHackathonMap,
  buildPuneMumbaiDelhiCorridorMap,
} from "@/components/maps/corridor-presets";
import { JourneyGeoMap } from "@/components/maps/journey-geo-map";
import { OFFICIAL_FOG_MODE_JOURNEY } from "@/data/demo/fog-simulator";
import { evaluateTransferConnection } from "@/features/simulation/transfer-engine";
import {
  DEFAULT_HACKATHON_SIM_INPUT,
  simulateHackathonMission,
  type HackathonSimulationInput,
} from "@/features/simulation/hackathon-mission-sim";
import type { DataFreshness, WeatherCondition } from "@/types/journey";
import { cn, formatINR } from "@/lib/utils";

export interface GuestScenariosPanelProps {
  defaultScenario?: "scenario-a" | "scenario-b";
  onRecoverySelected?: (title: string, extraCostINR: number) => void;
  onResetAll?: () => void;
}

const OVERNIGHT_PRESET_CASES: {
  id: string;
  label: string;
  patch: Partial<HackathonSimulationInput>;
}[] = [
  {
    id: "baseline",
    label: "On schedule",
    patch: {
      edmLateMinutes: 0,
      fogTrainDelayMinutes: 0,
      forceMissedConnection: false,
      missedAlarm: false,
      metroDisruption: false,
      budgetLimitINR: 1500,
      requiredArrivalMinutesFromMidnight: 525,
      weatherScenario: "clear",
    },
  },
  {
    id: "event-30",
    label: "Event Delay +30m",
    patch: {
      edmLateMinutes: 30,
      fogTrainDelayMinutes: 0,
      forceMissedConnection: false,
      missedAlarm: false,
      metroDisruption: false,
      budgetLimitINR: 1500,
    },
  },
  {
    id: "event-90",
    label: "Event Delay +90m (12:23 AM Thane)",
    patch: {
      edmLateMinutes: 90,
      fogTrainDelayMinutes: 0,
      forceMissedConnection: false,
      missedAlarm: false,
      metroDisruption: false,
      budgetLimitINR: 1500,
    },
  },
  {
    id: "fog-train",
    label: "Train Delay +45m",
    patch: {
      edmLateMinutes: 0,
      fogTrainDelayMinutes: 45,
      forceMissedConnection: false,
      missedAlarm: false,
      metroDisruption: false,
      weatherScenario: "moderate_fog",
      budgetLimitINR: 1500,
    },
  },
  {
    id: "missed-conn",
    label: "Missed Connection",
    patch: {
      edmLateMinutes: 45,
      fogTrainDelayMinutes: 15,
      forceMissedConnection: true,
      missedAlarm: false,
      metroDisruption: false,
      budgetLimitINR: 1500,
    },
  },
  {
    id: "missed-alarm",
    label: "Morning Alarm Delay",
    patch: {
      edmLateMinutes: 0,
      fogTrainDelayMinutes: 0,
      forceMissedConnection: false,
      missedAlarm: true,
      metroDisruption: false,
      budgetLimitINR: 1500,
    },
  },
  {
    id: "metro-outage",
    label: "Metro Service Disruption",
    patch: {
      edmLateMinutes: 0,
      fogTrainDelayMinutes: 0,
      forceMissedConnection: false,
      missedAlarm: false,
      metroDisruption: true,
      budgetLimitINR: 1500,
    },
  },
  {
    id: "tight-budget",
    label: "Tight ₹1,200 Budget",
    patch: {
      edmLateMinutes: 0,
      fogTrainDelayMinutes: 0,
      forceMissedConnection: false,
      missedAlarm: true,
      metroDisruption: true,
      budgetLimitINR: 1200,
    },
  },
  {
    id: "multi-disrupt",
    label: "Multiple Disruptions",
    patch: {
      edmLateMinutes: 90,
      fogTrainDelayMinutes: 35,
      forceMissedConnection: false,
      missedAlarm: true,
      metroDisruption: true,
      weatherScenario: "dense_fog",
      budgetLimitINR: 1650,
    },
  },
];

export function GuestScenariosPanel({
  defaultScenario = "scenario-a",
  onRecoverySelected,
  onResetAll,
}: GuestScenariosPanelProps) {
  const [activeScenario, setActiveScenario] = React.useState<
    "scenario-a" | "scenario-b"
  >(defaultScenario);

  // Scenario A State (Official Fog Mode: Pune -> Mumbai -> Delhi)
  const [train1Delay, setTrain1Delay] = React.useState(55);
  const [train2Delay, setTrain2Delay] = React.useState(0);
  const [transferDuration, setTransferDuration] = React.useState(20);
  const [weatherCondition, setWeatherCondition] =
    React.useState<WeatherCondition>("moderate_fog");
  const [dataFreshness, setDataFreshness] =
    React.useState<DataFreshness>("live");
  const [currentPositionCode, setCurrentPositionCode] =
    React.useState<string>("LNL");
  const [selectedAlternativeId, setSelectedAlternativeId] = React.useState<
    string | null
  >(null);

  // Scenario B State (Mumbai to Pune Overnight Journey)
  const [hackathonInput, setHackathonInput] =
    React.useState<HackathonSimulationInput>(DEFAULT_HACKATHON_SIM_INPUT);
  const [itineraryViewMode, setItineraryViewMode] = React.useState<
    "active" | "original_vs_reconstructed"
  >("active");

  const fogResult = React.useMemo(
    () =>
      evaluateTransferConnection({
        scheduledArrival24: OFFICIAL_FOG_MODE_JOURNEY.leg1.scheduledArrival24,
        scheduledDeparture24:
          OFFICIAL_FOG_MODE_JOURNEY.leg2.scheduledDeparture24,
        firstTrainDelayMinutes: train1Delay,
        secondTrainDelayMinutes: train2Delay,
        requiredTransferMinutes: transferDuration,
        weatherCondition,
        dataFreshness,
        currentPositionCode,
      }),
    [
      train1Delay,
      train2Delay,
      transferDuration,
      weatherCondition,
      dataFreshness,
      currentPositionCode,
    ]
  );

  const scenarioAMap = React.useMemo(
    () =>
      buildPuneMumbaiDelhiCorridorMap({
        isDisrupted: fogResult.isShortfall || fogResult.riskStatus === "high_risk",
        isRecoveredEarlySwitch: Boolean(selectedAlternativeId),
        positionMode: "estimated",
      }),
    [fogResult.isShortfall, fogResult.riskStatus, selectedAlternativeId]
  );

  const hackathonResult = React.useMemo(
    () => simulateHackathonMission(hackathonInput),
    [hackathonInput]
  );

  const founderMap = React.useMemo(
    () =>
      buildFounderHackathonMap({
        activeSteps: hackathonResult.steps,
        baselineSteps: hackathonResult.originalBaselineSteps,
        showOriginalComparison: Boolean(hackathonResult.appliedRecoveryOptionId),
      }),
    [
      hackathonResult.steps,
      hackathonResult.originalBaselineSteps,
      hackathonResult.appliedRecoveryOptionId,
    ]
  );

  const handleReset = () => {
    setTrain1Delay(0);
    setTrain2Delay(0);
    setTransferDuration(20);
    setWeatherCondition("clear");
    setDataFreshness("live");
    setCurrentPositionCode("LNL");
    setSelectedAlternativeId(null);
    setHackathonInput(DEFAULT_HACKATHON_SIM_INPUT);
    setItineraryViewMode("active");
    onResetAll?.();
  };

  return (
    <div className="space-y-6">
      {/* Top Scenario Header & Reset */}
      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-subtle lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
              Interactive Guest Demo
            </span>
            <span className="rounded-md bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground">
              Deterministic Math • Verified Station Coordinates • Simulated Schedules
            </span>
          </div>
          <h2 className="text-xl font-semibold tracking-tight">
            Multimodal Disruption Recovery &amp; Schedule Optimization
          </h2>
          <p className="text-xs text-muted-foreground max-w-2xl">
            All transportation timetables in both demonstrations are simulated; station coordinates use verified WGS84 pins and recovery calculations enforce immutable scheduled departures and pre-selection budget checks.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleReset}
          className="shrink-0"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Simulation
        </Button>
      </div>

      {/* Scenario Selector Tabs */}
      <div
        role="tablist"
        aria-label="Guest demonstration scenarios"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeScenario === "scenario-a"}
          onClick={() => setActiveScenario("scenario-a")}
          className={cn(
            "flex flex-col items-start rounded-2xl border p-4 text-left transition-all",
            activeScenario === "scenario-a"
              ? "border-primary bg-primary/10 shadow-subtle"
              : "border-border bg-card hover:bg-secondary/50"
          )}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-primary">
              Scenario A
            </span>
            <span className="rounded bg-secondary px-2 py-0.5 text-[10px] font-medium text-foreground">
              Pune → Mumbai → New Delhi
            </span>
          </div>
          <span className="mt-1 text-base font-semibold">
            Winter Fog &amp; Missed Connections
          </span>
          <span className="mt-0.5 text-xs text-muted-foreground">
            Discover how TripReflow predicts connection risks and recommends alternative journeys during winter disruptions.
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeScenario === "scenario-b"}
          onClick={() => setActiveScenario("scenario-b")}
          className={cn(
            "flex flex-col items-start rounded-2xl border p-4 text-left transition-all",
            activeScenario === "scenario-b"
              ? "border-primary bg-primary/10 shadow-subtle"
              : "border-border bg-card hover:bg-secondary/50"
          )}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-brand-tealAccessible dark:text-brand-teal">
              Scenario B
            </span>
            <span className="rounded bg-secondary px-2 py-0.5 text-[10px] font-medium text-foreground">
              Mumbai → Pune
            </span>
          </div>
          <span className="mt-1 text-base font-semibold">
            Smart Journey Simulator
          </span>
          <span className="mt-0.5 text-xs text-muted-foreground">
            Plan an overnight journey around multiple commitments, personal schedules, travel disruptions and budget constraints.
          </span>
        </button>
      </div>

      {/* ============================================================
          SCENARIO A — OFFICIAL FOG MODE
          ============================================================ */}
      {activeScenario === "scenario-a" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Controls Column */}
            <div className="lg:col-span-5 rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-subtle space-y-5">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold">
                  Train &amp; Weather Controls
                </h3>
                <span className="rounded bg-secondary px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                  Simulated Timetable
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                {[
                  { label: "On time (0m)", t1: 0, t2: 0, w: "clear" as WeatherCondition },
                  { label: "Fog +55m", t1: 55, t2: 0, w: "moderate_fog" as WeatherCondition },
                  { label: "Fog +90m", t1: 90, t2: 0, w: "dense_fog" as WeatherCondition },
                  { label: "Both delayed (90m / 120m)", t1: 90, t2: 120, w: "moderate_fog" as WeatherCondition },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setTrain1Delay(preset.t1);
                      setTrain2Delay(preset.t2);
                      setWeatherCondition(preset.w);
                      setSelectedAlternativeId(null);
                    }}
                    className="rounded-lg border border-border bg-background px-2.5 py-1 text-xs font-medium hover:border-primary hover:text-primary"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <label htmlFor="demo-t1-delay" className="font-semibold">
                    Train 1 delay (Pune → Mumbai, due 09:30 AM)
                  </label>
                  <span className="font-mono font-semibold text-primary tabular-nums">
                    +{train1Delay} min
                  </span>
                </div>
                <input
                  id="demo-t1-delay"
                  type="range"
                  min={0}
                  max={180}
                  step={5}
                  value={train1Delay}
                  onChange={(e) => setTrain1Delay(Number(e.target.value))}
                  className="w-full accent-brand-royal"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <label htmlFor="demo-t2-delay" className="font-semibold">
                    Train 2 delay (Mumbai → Delhi, leaves 10:30 AM)
                  </label>
                  <span className="font-mono font-semibold text-primary tabular-nums">
                    +{train2Delay} min
                  </span>
                </div>
                <input
                  id="demo-t2-delay"
                  type="range"
                  min={0}
                  max={180}
                  step={5}
                  value={train2Delay}
                  onChange={(e) => setTrain2Delay(Number(e.target.value))}
                  className="w-full accent-brand-royal"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <label htmlFor="demo-transfer-min" className="font-semibold">
                    Required platform transfer time
                  </label>
                  <span className="font-mono font-semibold tabular-nums">
                    {transferDuration} min
                  </span>
                </div>
                <input
                  id="demo-transfer-min"
                  type="range"
                  min={10}
                  max={45}
                  step={5}
                  value={transferDuration}
                  onChange={(e) => setTransferDuration(Number(e.target.value))}
                  className="w-full accent-brand-royal"
                />
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="demo-checkpoint"
                    className="block text-xs font-semibold mb-1.5"
                  >
                    Current train position
                  </label>
                  <select
                    id="demo-checkpoint"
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
                    htmlFor="demo-weather"
                    className="block text-xs font-semibold mb-1.5"
                  >
                    Winter weather condition
                  </label>
                  <select
                    id="demo-weather"
                    value={weatherCondition}
                    onChange={(e) =>
                      setWeatherCondition(e.target.value as WeatherCondition)
                    }
                    className="h-10 w-full rounded-xl border border-input bg-background px-3 text-xs"
                  >
                    <option value="clear">Clear sky</option>
                    <option value="light_mist">Light morning mist</option>
                    <option value="moderate_fog">Moderate winter fog</option>
                    <option value="dense_fog">Dense winter fog</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="demo-freshness"
                  className="block text-xs font-semibold mb-1.5"
                >
                  Live update freshness
                </label>
                <select
                  id="demo-freshness"
                  value={dataFreshness}
                  onChange={(e) =>
                    setDataFreshness(e.target.value as DataFreshness)
                  }
                  className="h-10 w-full rounded-xl border border-input bg-background px-3 text-xs"
                >
                  <option value="live">Live update (&lt; 2 mins ago)</option>
                  <option value="recent">Updated 8 mins ago</option>
                  <option value="stale">Older update (25+ mins ago)</option>
                  <option value="insufficient">Live updates unavailable</option>
                </select>
              </div>
            </div>

            {/* Scenario A Output & Map */}
            <div className="lg:col-span-7 space-y-5">
              <JourneyGeoMap
                title="Pune → Mumbai → New Delhi Geographical Corridor"
                subtitle="Verified railway coordinates with Kalyan → Vasai Road early-switch bypass"
                markers={scenarioAMap.markers}
                segments={scenarioAMap.segments}
                heightClassName="h-[290px]"
              />

              <div className="rounded-2xl border border-border bg-card p-5 shadow-subtle space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold",
                      fogResult.riskStatus === "safe"
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        : fogResult.riskStatus === "missed"
                          ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                          : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                    )}
                  >
                    {fogResult.riskLabel}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {fogResult.dataConfidenceLabel}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl border border-border bg-background p-3">
                    <p className="text-[11px] text-muted-foreground">
                      Updated Train 1 arrival
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums">
                      {fogResult.effectiveArrivalFormatted}
                    </p>
                  </div>

                  <div className="rounded-xl border border-border bg-background p-3">
                    <p className="text-[11px] text-muted-foreground">
                      Updated Train 2 departure
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums">
                      {fogResult.effectiveDepartureFormatted}
                    </p>
                  </div>

                  <div className="rounded-xl border border-border bg-background p-3">
                    <p className="text-[11px] text-muted-foreground">
                      Transfer outcome
                    </p>
                    <p
                      className={cn(
                        "mt-0.5 text-sm font-semibold tabular-nums",
                        fogResult.isShortfall
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-emerald-600 dark:text-emerald-400"
                      )}
                    >
                      {fogResult.isShortfall
                        ? `Misses by ${fogResult.shortfallMinutes} min`
                        : `${fogResult.remainingBufferMinutes} min spare`}
                    </p>
                  </div>

                  <div className="rounded-xl border border-border bg-background p-3">
                    <p className="text-[11px] text-muted-foreground">
                      Last safe decision
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums">
                      {fogResult.decisionWindow.decisionDeadlineFormatted ?? "--"}
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {fogResult.evaluatedAlternatives.map((evaluated) => {
                    const alt = evaluated.alternative;
                    const isSelected = selectedAlternativeId === alt.id;
                    return (
                      <div
                        key={alt.id}
                        className={cn(
                          "rounded-xl border p-3.5 transition-all flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between",
                          isSelected
                            ? "border-brand-teal bg-brand-teal/10"
                            : evaluated.isFeasible
                              ? "border-border bg-background"
                              : "border-border bg-secondary/40 opacity-75"
                        )}
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-xs font-semibold">{alt.title}</p>
                            <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground">
                              {evaluated.inventoryDisclosureLabel}
                            </span>
                          </div>
                          <p className="text-[11px] text-muted-foreground">
                            {evaluated.isFeasible
                              ? `Switch at ${alt.switchingPoint} • Leaves ${evaluated.effectiveAlternativeDepartureFormatted} • Delhi ${evaluated.effectiveDestinationArrivalFormatted}`
                              : evaluated.infeasibilityNotes[0]}
                          </p>
                          {evaluated.isFeasible &&
                            evaluated.boardingRuleWarning && (
                              <p className="text-[11px] text-amber-700 dark:text-amber-300">
                                {evaluated.boardingRuleWarning}
                              </p>
                            )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono text-xs font-semibold tabular-nums">
                            +{formatINR(evaluated.totalAdditionalCostINR)}
                          </span>
                          {evaluated.isFeasible && (
                            <Button
                              type="button"
                              size="sm"
                              variant={isSelected ? "default" : "outline"}
                              onClick={() => {
                                setSelectedAlternativeId(alt.id);
                                onRecoverySelected?.(
                                  alt.title,
                                  evaluated.totalAdditionalCostINR
                                );
                              }}
                            >
                              {isSelected ? (
                                <>
                                  <Check className="h-3.5 w-3.5" />
                                  Selected
                                </>
                              ) : (
                                "Select Recovery"
                              )}
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          SCENARIO B — SMART JOURNEY SIMULATOR (MUMBAI -> PUNE)
          ============================================================ */}
      {activeScenario === "scenario-b" && (
        <div className="space-y-6">
          {/* Scenario Context & 9 One-Click Simulation Presets */}
          <div className="rounded-2xl border border-border bg-card p-5 shadow-subtle space-y-3.5">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-primary">
                  Mumbai to Pune Overnight Journey — Multi-Event Journey Planning
                </span>
                <span className="text-muted-foreground">
                  Simulated Scenario Date: {hackathonResult.scenarioOriginDateISO}
                </span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                You are attending an evening event in Mumbai that ends at 10 PM. You have an important business meeting in Pune at 9 AM the following morning. You need to reach your destination by 8:45 AM, visit home, maximize your available rest and manage your journey within a budget of ₹1,500. TripReflow helps you coordinate multiple transportation services and automatically recalculates your itinerary when conditions change.
              </p>
            </div>

            <div className="flex flex-wrap gap-2 pt-1 border-t border-border">
              {OVERNIGHT_PRESET_CASES.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    setHackathonInput((prev) => ({
                      ...prev,
                      ...preset.patch,
                      applyRecommendedRecovery: false,
                      approveOverBudget: false,
                      selectedRecoveryOptionId: undefined,
                    }))
                  }
                  className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium hover:border-primary hover:text-primary"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Controls & Pre-Selection Validation Column */}
            <div className="lg:col-span-5 rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-subtle space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold">
                  Smart Journey Simulator Controls
                </h3>
                <span className="rounded bg-secondary px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                  Simulated Schedules
                </span>
              </div>

              {/* Event Delay Slider */}
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <label htmlFor="sim-event-delay" className="font-semibold">
                    Event Delay (past 10:00 PM)
                  </label>
                  <span className="font-mono font-semibold text-primary tabular-nums">
                    +{hackathonInput.edmLateMinutes} min (Thane{" "}
                    {hackathonResult.thaneArrivalClockLabel})
                  </span>
                </div>
                <input
                  id="sim-event-delay"
                  type="range"
                  min={0}
                  max={120}
                  step={5}
                  value={hackathonInput.edmLateMinutes}
                  onChange={(e) =>
                    setHackathonInput((prev) => ({
                      ...prev,
                      edmLateMinutes: Number(e.target.value),
                      forceMissedConnection: false,
                      applyRecommendedRecovery: false,
                      approveOverBudget: false,
                      selectedRecoveryOptionId: undefined,
                    }))
                  }
                  className="w-full accent-brand-royal"
                />
              </div>

              {/* Train Delay Slider */}
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <label htmlFor="hack-fog-delay" className="font-semibold">
                    Train Delay (overnight express)
                  </label>
                  <span className="font-mono font-semibold text-primary tabular-nums">
                    +{hackathonInput.fogTrainDelayMinutes} min
                  </span>
                </div>
                <input
                  id="hack-fog-delay"
                  type="range"
                  min={0}
                  max={90}
                  step={5}
                  value={hackathonInput.fogTrainDelayMinutes}
                  onChange={(e) =>
                    setHackathonInput((prev) => ({
                      ...prev,
                      fogTrainDelayMinutes: Number(e.target.value),
                      applyRecommendedRecovery: false,
                      approveOverBudget: false,
                      selectedRecoveryOptionId: undefined,
                    }))
                  }
                  className="w-full accent-brand-royal"
                />
              </div>

              {/* Travel Budget, Weather Conditions & Required Arrival Time */}
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <label htmlFor="hack-budget" className="font-semibold">
                    Travel Budget
                  </label>
                  <span className="font-mono font-semibold text-primary tabular-nums">
                    {formatINR(hackathonInput.budgetLimitINR)}
                  </span>
                </div>
                <input
                  id="hack-budget"
                  type="range"
                  min={900}
                  max={2600}
                  step={50}
                  value={hackathonInput.budgetLimitINR}
                  onChange={(e) =>
                    setHackathonInput((prev) => ({
                      ...prev,
                      budgetLimitINR: Number(e.target.value),
                      approveOverBudget: false,
                    }))
                  }
                  className="w-full accent-brand-royal"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="hack-weather-scen"
                    className="block text-xs font-semibold mb-1"
                  >
                    Weather Conditions
                  </label>
                  <select
                    id="hack-weather-scen"
                    value={hackathonInput.weatherScenario ?? "clear"}
                    onChange={(e) =>
                      setHackathonInput((prev) => ({
                        ...prev,
                        weatherScenario: e.target.value as WeatherCondition,
                      }))
                    }
                    className="h-9 w-full rounded-xl border border-input bg-background px-2.5 text-xs"
                  >
                    <option value="clear">Clear night</option>
                    <option value="light_mist">Light ghat mist</option>
                    <option value="moderate_fog">Moderate winter fog</option>
                    <option value="dense_fog">Dense winter fog</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="sim-required-arrival"
                    className="block text-xs font-semibold mb-1"
                  >
                    Required Arrival Time
                  </label>
                  <select
                    id="sim-required-arrival"
                    value={
                      hackathonInput.requiredArrivalMinutesFromMidnight ?? 525
                    }
                    onChange={(e) =>
                      setHackathonInput((prev) => ({
                        ...prev,
                        requiredArrivalMinutesFromMidnight: Number(
                          e.target.value
                        ),
                        applyRecommendedRecovery: false,
                        approveOverBudget: false,
                        selectedRecoveryOptionId: undefined,
                      }))
                    }
                    className="h-9 w-full rounded-xl border border-input bg-background px-2.5 text-xs"
                  >
                    <option value={495}>08:15 AM</option>
                    <option value={510}>08:30 AM</option>
                    <option value={525}>08:45 AM (Default)</option>
                    <option value={540}>09:00 AM</option>
                    <option value={570}>09:30 AM</option>
                  </select>
                </div>
              </div>

              {/* Disruption Toggles */}
              <div className="space-y-2 text-xs">
                <label className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background p-2.5 cursor-pointer">
                  <span className="inline-flex items-center gap-2 font-medium">
                    <AlertTriangle className="h-4 w-4 text-amber-500" />
                    <span>Missed Connection (11:20 PM Thane Express)</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={hackathonResult.missedThaneExpress}
                    onChange={(e) =>
                      setHackathonInput((prev) => ({
                        ...prev,
                        forceMissedConnection: e.target.checked,
                        edmLateMinutes: e.target.checked
                          ? Math.max(prev.edmLateMinutes, 45)
                          : 0,
                        applyRecommendedRecovery: false,
                        approveOverBudget: false,
                        selectedRecoveryOptionId: undefined,
                      }))
                    }
                    className="h-4 w-4 rounded border-input text-primary"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background p-2.5 cursor-pointer">
                  <span className="inline-flex items-center gap-2 font-medium">
                    <AlarmClockOff className="h-4 w-4 text-amber-500" />
                    <span>Morning Alarm Delay (+30m wake-up slip)</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={hackathonInput.missedAlarm}
                    onChange={(e) =>
                      setHackathonInput((prev) => ({
                        ...prev,
                        missedAlarm: e.target.checked,
                        applyRecommendedRecovery: false,
                        approveOverBudget: false,
                        selectedRecoveryOptionId: undefined,
                      }))
                    }
                    className="h-4 w-4 rounded border-input text-primary"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background p-2.5 cursor-pointer">
                  <span className="inline-flex items-center gap-2 font-medium">
                    <TrainFront className="h-4 w-4 text-rose-500" />
                    <span>Metro Service Disruption (Pune Metro)</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={hackathonInput.metroDisruption}
                    onChange={(e) =>
                      setHackathonInput((prev) => ({
                        ...prev,
                        metroDisruption: e.target.checked,
                        applyRecommendedRecovery: false,
                        approveOverBudget: false,
                        selectedRecoveryOptionId: undefined,
                      }))
                    }
                    className="h-4 w-4 rounded border-input text-primary"
                  />
                </label>
              </div>

              {/* Pre-Selection Budget & Outcome Validation Box */}
              {(hackathonResult.recommendedOption ||
                hackathonResult.overBudgetApprovalOption) &&
                !hackathonResult.appliedRecoveryOptionId && (
                  <div
                    className={cn(
                      "rounded-xl border p-3.5 text-xs space-y-2.5",
                      hackathonResult.overBudgetApprovalOption
                        ? "border-amber-500/45 bg-amber-500/10"
                        : "border-primary/25 bg-primary/5"
                    )}
                  >
                    {(() => {
                      const candidate =
                        hackathonResult.recommendedOption ??
                        hackathonResult.overBudgetApprovalOption!;
                      return (
                        <>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold">
                              {candidate.exceedsBudget
                                ? "Over-Budget Recovery — Explicit Approval Required"
                                : "Pre-Selection Recovery Validation"}
                            </span>
                            <span className="rounded bg-card px-2 py-0.5 text-[10px] font-medium">
                              {candidate.category === "fixed_schedule"
                                ? "Fixed-Schedule"
                                : "On-Demand Vehicle"}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2 rounded-lg bg-card/85 p-2.5">
                            <div>
                              <span className="block text-[10px] text-muted-foreground">
                                Current → Alternative
                              </span>
                              <strong className="font-mono tabular-nums">
                                {formatINR(candidate.currentJourneyCostINR)} →{" "}
                                {formatINR(candidate.alternativeJourneyCostINR)}
                              </strong>
                            </div>
                            <div>
                              <span className="block text-[10px] text-muted-foreground">
                                Extra expense
                              </span>
                              <strong className="font-mono tabular-nums">
                                {candidate.additionalExpenseINR >= 0
                                  ? `+${formatINR(candidate.additionalExpenseINR)}`
                                  : `-${formatINR(Math.abs(candidate.additionalExpenseINR))}`}
                              </strong>
                            </div>
                            <div>
                              <span className="block text-[10px] text-muted-foreground">
                                {candidate.exceedsBudget
                                  ? "Budget shortfall"
                                  : "Remaining budget"}
                              </span>
                              <strong
                                className={cn(
                                  "font-mono tabular-nums",
                                  candidate.exceedsBudget
                                    ? "text-rose-600 dark:text-rose-400"
                                    : "text-emerald-600 dark:text-emerald-400"
                                )}
                              >
                                {candidate.exceedsBudget
                                  ? `${formatINR(candidate.budgetShortfallINR)} over cap`
                                  : `${formatINR(candidate.remainingBudgetINR)} left`}
                              </strong>
                            </div>
                            <div>
                              <span className="block text-[10px] text-muted-foreground">
                                Time saved &amp; sleep delta
                              </span>
                              <strong className="font-mono tabular-nums">
                                {candidate.timeSavedMinutes}m saved •{" "}
                                {candidate.additionalSleepMinutes >= 0
                                  ? `+${candidate.additionalSleepMinutes}m`
                                  : `${candidate.additionalSleepMinutes}m`}{" "}
                                sleep
                              </strong>
                            </div>
                          </div>
                        </>
                      );
                    })()}
                  </div>
                )}

              {/* Primary Recovery / Approval & Reset Actions */}
              <div className="space-y-2">
                {hackathonResult.appliedRecoveryOptionId ? (
                  <Button
                    type="button"
                    variant="midnight"
                    className="w-full"
                    onClick={() =>
                      setHackathonInput((prev) => ({
                        ...prev,
                        applyRecommendedRecovery: false,
                        approveOverBudget: false,
                        selectedRecoveryOptionId: undefined,
                      }))
                    }
                  >
                    <Sparkles className="h-4 w-4" />
                    Recovery Applied (Click to Revert)
                  </Button>
                ) : hackathonResult.canRecover ? (
                  <Button
                    type="button"
                    variant="default"
                    className="w-full"
                    onClick={() =>
                      setHackathonInput((prev) => ({
                        ...prev,
                        applyRecommendedRecovery: true,
                        approveOverBudget: false,
                      }))
                    }
                  >
                    <Sparkles className="h-4 w-4" />
                    Apply Recommended Recovery ({hackathonResult.recoveryLabel.replace(/^Apply:\s*/, "")})
                  </Button>
                ) : hackathonResult.canRecoverWithBudgetApproval &&
                  hackathonResult.overBudgetApprovalOption ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full border-amber-500/60 text-amber-700 hover:bg-amber-500/10 dark:text-amber-300"
                    onClick={() =>
                      setHackathonInput((prev) => ({
                        ...prev,
                        applyRecommendedRecovery: true,
                        approveOverBudget: true,
                        selectedRecoveryOptionId:
                          hackathonResult.overBudgetApprovalOption?.id,
                      }))
                    }
                  >
                    <AlertTriangle className="h-4 w-4" />
                    Approve +{formatINR(
                      hackathonResult.overBudgetApprovalOption.budgetShortfallINR
                    )}{" "}
                    Extra Spend &amp; Apply
                  </Button>
                ) : null}

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleReset}
                  className="w-full"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Simulation
                </Button>
              </div>
            </div>

            {/* Map, Metrics, Original vs Reconstructed Timeline & Alternatives */}
            <div className="lg:col-span-7 space-y-5">
              {/* Dynamic Geographical Map Redraw */}
              <JourneyGeoMap
                title="Mumbai → Pune Overnight Journey Dynamic Map"
                subtitle="Event Venue, Powai → Thane → Pune Junction → Home → Office, Pune (approximate non-residential demo pins)"
                markers={founderMap.markers}
                segments={founderMap.segments}
                heightClassName="h-[300px]"
              />

              {/* 6-Metric Journey Summary Strip */}
              <div className="rounded-2xl border border-border bg-card p-5 shadow-subtle space-y-4">
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6 text-xs">
                  <div className="rounded-xl border border-border bg-background p-2.5">
                    <span className="block text-[10px] text-muted-foreground">
                      Destination Arrival
                    </span>
                    <strong
                      className={cn(
                        "font-mono tabular-nums",
                        hackathonResult.meetsReportingDeadline
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-rose-600 dark:text-rose-400"
                      )}
                    >
                      {hackathonResult.coditasArrivalClockLabel}
                    </strong>
                  </div>

                  <div className="rounded-xl border border-border bg-background p-2.5">
                    <span className="block text-[10px] text-muted-foreground inline-flex items-center gap-1">
                      <Home className="h-3 w-3" /> Home arrival
                    </span>
                    <strong className="font-mono tabular-nums">
                      {hackathonResult.homeArrivalClockLabel}
                    </strong>
                  </div>

                  <div className="rounded-xl border border-border bg-background p-2.5">
                    <span className="block text-[10px] text-muted-foreground inline-flex items-center gap-1">
                      <Moon className="h-3 w-3" /> Available Rest Duration
                    </span>
                    <strong className="font-mono tabular-nums">
                      {Math.floor(hackathonResult.homeSleepMinutes / 60)}h{" "}
                      {hackathonResult.homeSleepMinutes % 60}m
                    </strong>
                  </div>

                  <div className="rounded-xl border border-border bg-background p-2.5">
                    <span className="block text-[10px] text-muted-foreground inline-flex items-center gap-1">
                      <BellRing className="h-3 w-3" /> Wake-up rec
                    </span>
                    <strong className="font-mono tabular-nums">
                      {hackathonResult.wakeUpRecommendationLabel}
                    </strong>
                  </div>

                  <div className="rounded-xl border border-border bg-background p-2.5">
                    <span className="block text-[10px] text-muted-foreground inline-flex items-center gap-1">
                      <Wallet className="h-3 w-3" /> Total cost
                    </span>
                    <strong
                      className={cn(
                        "font-mono tabular-nums",
                        !hackathonResult.withinBudget &&
                          "text-rose-600 dark:text-rose-400"
                      )}
                    >
                      {formatINR(hackathonResult.totalCostINR)}
                    </strong>
                  </div>

                  <div className="rounded-xl border border-border bg-background p-2.5">
                    <span className="block text-[10px] text-muted-foreground">
                      Decision cutoff
                    </span>
                    <strong className="font-mono tabular-nums">
                      {hackathonResult.decisionDeadlineLabel}
                    </strong>
                  </div>
                </div>

                <div className="rounded-xl border border-border bg-secondary/40 p-3.5 space-y-1">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    {hackathonResult.meetsReportingDeadline ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-rose-500 shrink-0" />
                    )}
                    <span>{hackathonResult.headline}</span>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {hackathonResult.recommendation}
                  </p>
                </div>

                {/* Reasons for Changed Segments */}
                {hackathonResult.segmentChangeReasons.length > 0 && (
                  <div className="rounded-xl border border-brand-teal/40 bg-brand-teal/10 p-3.5 text-xs space-y-1.5">
                    <p className="font-semibold">
                      Why TripReflow Reconstructed These Segments:
                    </p>
                    <ul className="space-y-1 list-disc list-inside text-muted-foreground">
                      {hackathonResult.segmentChangeReasons.map((chg) => (
                        <li key={chg.segment}>
                          <strong className="text-foreground">
                            {chg.segment}:
                          </strong>{" "}
                          {chg.reason}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Itinerary View Switcher: Active vs Original-vs-Reconstructed */}
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold">
                    Connected Door-to-Door Itinerary
                  </h4>
                  <button
                    type="button"
                    onClick={() =>
                      setItineraryViewMode((m) =>
                        m === "active" ? "original_vs_reconstructed" : "active"
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1 text-xs font-medium hover:bg-secondary"
                  >
                    <GitCompare className="h-3.5 w-3.5 text-primary" />
                    {itineraryViewMode === "active"
                      ? "Compare Original vs Current"
                      : "Single Timeline View"}
                  </button>
                </div>

                {itineraryViewMode === "original_vs_reconstructed" ? (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 text-xs">
                    <div className="rounded-xl border border-border bg-secondary/35 p-3 space-y-2">
                      <p className="font-semibold uppercase text-[10px] text-muted-foreground">
                        Original Planned Itinerary (₹1,125)
                      </p>
                      <ol className="space-y-1.5">
                        {hackathonResult.originalBaselineSteps.map((s) => (
                          <li
                            key={s.id}
                            className="flex justify-between gap-2 border-b border-border/60 pb-1"
                          >
                            <span className="truncate">
                              {s.from} → {s.to}
                            </span>
                            <span className="font-mono shrink-0 tabular-nums">
                              {s.departureClockLabel}
                            </span>
                          </li>
                        ))}
                      </ol>
                    </div>

                    <div className="rounded-xl border border-primary/35 bg-primary/5 p-3 space-y-2">
                      <p className="font-semibold uppercase text-[10px] text-primary">
                        Current / Reconstructed ({formatINR(hackathonResult.totalCostINR)})
                      </p>
                      <ol className="space-y-1.5">
                        {hackathonResult.steps.map((s) => (
                          <li
                            key={s.id}
                            className="flex justify-between gap-2 border-b border-border/60 pb-1"
                          >
                            <span className="truncate font-medium">
                              {s.from} → {s.to}
                            </span>
                            <span className="font-mono shrink-0 tabular-nums">
                              {s.departureClockLabel}
                            </span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  </div>
                ) : (
                  <ol className="space-y-2">
                    {hackathonResult.steps.map((step) => (
                      <li
                        key={step.id}
                        className={cn(
                          "flex flex-col gap-1 rounded-xl border p-3 sm:flex-row sm:items-center sm:justify-between",
                          step.status === "missed"
                            ? "border-rose-500/35 bg-rose-500/5"
                            : step.status === "recovered"
                              ? "border-brand-teal/45 bg-brand-teal/10"
                              : step.status === "delayed"
                                ? "border-amber-500/30 bg-amber-500/5"
                                : "border-border bg-background"
                        )}
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-mono text-[11px] text-muted-foreground">
                              0{step.sequence}
                            </span>
                            <span className="font-semibold">
                              {step.from} → {step.to}
                            </span>
                            <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground">
                              {step.scheduleCategory === "fixed_schedule"
                                ? "Fixed Schedule"
                                : step.scheduleCategory === "on_demand"
                                  ? "On-Demand"
                                  : "Rest"}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {step.changeReason ?? step.note}
                          </p>
                        </div>

                        <div className="flex items-center gap-3 sm:flex-col sm:items-end shrink-0 text-xs">
                          <span className="font-mono font-semibold tabular-nums">
                            {step.departureClockLabel} – {step.arrivalClockLabel}
                          </span>
                          <span className="text-muted-foreground tabular-nums">
                            {step.costINR > 0
                              ? formatINR(step.costINR)
                              : "Rest stop"}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </div>

              {/* Separated Fixed-Schedule vs On-Demand Candidate Comparison */}
              {hackathonResult.allEvaluatedAlternatives.length > 0 && (
                <div className="rounded-2xl border border-border bg-card p-5 shadow-subtle space-y-3">
                  <h4 className="text-sm font-semibold">
                    Alternative Transportation (Fixed-Schedule vs. On-Demand Vehicles)
                  </h4>

                  <div className="space-y-2 text-xs">
                    {hackathonResult.allEvaluatedAlternatives.map((opt) => (
                      <div
                        key={opt.id}
                        className={cn(
                          "rounded-xl border p-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between",
                          hackathonResult.appliedRecoveryOptionId === opt.id
                            ? "border-brand-teal bg-brand-teal/10"
                            : opt.isReachable
                              ? "border-border bg-background"
                              : "border-rose-500/25 bg-rose-500/5 opacity-80"
                        )}
                      >
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold">{opt.title}</span>
                            <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px]">
                              {opt.category === "fixed_schedule"
                                ? `Immutable Dep: ${opt.boardingBreakdown.immutableScheduledDepartureLabel}`
                                : "On-Demand Vehicle"}
                            </span>
                          </div>
                          <p className="text-muted-foreground">
                            {opt.isReachable
                              ? `Earliest boarding ${opt.boardingBreakdown.earliestReachableBoardingLabel} • Destination ${opt.coditasArrivalLabel} • Total ${formatINR(opt.alternativeJourneyCostINR)}`
                              : opt.rejectionReason}
                          </p>
                        </div>

                        {opt.isReachable && opt.meetsReportingDeadline && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setHackathonInput((prev) => ({
                                ...prev,
                                applyRecommendedRecovery: true,
                                selectedRecoveryOptionId: opt.id,
                                approveOverBudget: opt.exceedsBudget,
                              }))
                            }
                          >
                            {opt.exceedsBudget
                              ? `Approve +${formatINR(opt.budgetShortfallINR)} & Select`
                              : "Select Option"}
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
