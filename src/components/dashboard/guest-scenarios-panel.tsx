"use client";

import * as React from "react";
import {
  AlertTriangle,
  AlarmClockOff,
  Check,
  CheckCircle2,
  Moon,
  RotateCcw,
  Sparkles,
  TrainFront,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { OFFICIAL_FOG_MODE_JOURNEY } from "@/data/demo/fog-simulator";
import { evaluateTransferConnection } from "@/features/simulation/transfer-engine";
import {
  DEFAULT_HACKATHON_SIM_INPUT,
  simulateHackathonMission,
  type HackathonSimulationInput,
} from "@/features/simulation/hackathon-mission-sim";
import type { DataFreshness, WeatherCondition } from "@/types/journey";
import { formatINR } from "@/lib/utils";
import { cn } from "@/lib/utils";

export interface GuestScenariosPanelProps {
  defaultScenario?: "scenario-a" | "scenario-b";
  onRecoverySelected?: (title: string, extraCostINR: number) => void;
  onResetAll?: () => void;
}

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

  // Scenario B State (IIT Bombay -> Home -> Google Hackathon, Pune)
  const [hackathonInput, setHackathonInput] =
    React.useState<HackathonSimulationInput>(DEFAULT_HACKATHON_SIM_INPUT);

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

  const hackathonResult = React.useMemo(
    () => simulateHackathonMission(hackathonInput),
    [hackathonInput]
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
    onResetAll?.();
  };

  return (
    <div className="space-y-6">
      {/* Top Scenario Header & Reset */}
      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-subtle lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
              Interactive Judge Scenarios
            </span>
            <span className="rounded-md bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground">
              Deterministic TypeScript Math • Sample Timetables
            </span>
          </div>
          <h2 className="text-xl font-semibold tracking-tight">
            Test Disruption Recovery Without Registration
          </h2>
          <p className="text-xs text-muted-foreground max-w-2xl">
            Switch between the official Winter Fog two-train connection challenge and the 9-step IIT Bombay → Google Hackathon Pune founder journey.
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
          Reset Guest Demo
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
          <span className="text-[11px] font-semibold uppercase tracking-wider text-primary">
            Scenario A — Official Fog Mode
          </span>
          <span className="mt-1 text-base font-semibold">
            Pune → Mumbai → New Delhi
          </span>
          <span className="mt-0.5 text-xs text-muted-foreground">
            Two-train monitoring, dynamic transfer buffer, Last Safe Decision Window &amp; early-switch recovery.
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
          <span className="text-[11px] font-semibold uppercase tracking-wider text-brand-tealAccessible dark:text-brand-teal">
            Scenario B — Multi-Commitment Journey
          </span>
          <span className="mt-1 text-base font-semibold">
            IIT Bombay (10 PM) → Home → Google Hackathon, Pune
          </span>
          <span className="mt-0.5 text-xs text-muted-foreground">
            Simulate late EDM finish, fog delay, missed connection, sleep impact, missed alarm, metro outage &amp; budget cap.
          </span>
        </button>
      </div>

      {/* ============================================================
          SCENARIO A — OFFICIAL FOG MODE
          ============================================================ */}
      {activeScenario === "scenario-a" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Controls Column */}
          <div className="lg:col-span-5 rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-subtle space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">
                Train &amp; Weather Controls
              </h3>
              <span className="rounded bg-secondary px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                Sample Schedule
              </span>
            </div>

            {/* Quick Presets */}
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
                  }}
                  className="rounded-lg border border-border bg-background px-2.5 py-1 text-xs font-medium hover:border-primary hover:text-primary"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* Train 1 Delay */}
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

            {/* Train 2 Delay */}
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

            {/* Platform Transfer */}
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

            {/* Current Train Position & Weather */}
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

          {/* Scenario A Output & Recovery Selection */}
          <div className="lg:col-span-7 space-y-5">
            <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-subtle space-y-4">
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
                    {fogResult.decisionWindow.decisionDeadlineFormatted}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-border bg-secondary/40 p-4 space-y-1.5">
                <p className="text-sm font-semibold">
                  {fogResult.recoveryRecommendation.headline}
                </p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {fogResult.recoveryRecommendation.explanation}
                </p>
                <p className="text-xs font-medium text-primary pt-0.5">
                  {fogResult.decisionWindow.summaryNote}
                </p>
              </div>
            </div>

            {/* Alternative Route Comparison & Selection */}
            <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-subtle space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold">
                  Alternative Connections (Sample Options)
                </h3>
                {selectedAlternativeId && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Recovery selected
                  </span>
                )}
              </div>

              <div className="space-y-3">
                {fogResult.evaluatedAlternatives.map((evaluated) => {
                  const alt = evaluated.alternative;
                  const isSelected = selectedAlternativeId === alt.id;
                  return (
                    <div
                      key={alt.id}
                      className={cn(
                        "rounded-xl border p-4 transition-all space-y-2.5",
                        isSelected
                          ? "border-brand-teal bg-brand-teal/10"
                          : evaluated.isFeasible
                            ? "border-border bg-background"
                            : "border-border bg-secondary/40 opacity-75"
                      )}
                    >
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <p className="text-sm font-semibold">{alt.title}</p>
                          <p className="text-xs text-muted-foreground">
                            Switch at {alt.switchingPoint} • Leaves{" "}
                            {evaluated.effectiveAlternativeDepartureFormatted} •
                            Reaches Delhi {evaluated.effectiveDestinationArrivalFormatted}
                          </p>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          <span className="font-mono text-xs font-semibold tabular-nums">
                            +{formatINR(evaluated.totalAdditionalCostINR)}
                          </span>
                          {evaluated.isFeasible ? (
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
                          ) : (
                            <span className="rounded-md bg-rose-500/10 px-2 py-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                              Unavailable
                            </span>
                          )}
                        </div>
                      </div>

                      {!evaluated.isFeasible &&
                        evaluated.infeasibilityNotes[0] && (
                          <p className="text-xs text-rose-600 dark:text-rose-400">
                            {evaluated.infeasibilityNotes[0]}
                          </p>
                        )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          SCENARIO B — IIT BOMBAY TO GOOGLE HACKATHON, PUNE
          ============================================================ */}
      {activeScenario === "scenario-b" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Controls Column */}
          <div className="lg:col-span-5 rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-subtle space-y-5">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold">
                  Founder Journey Stress-Test Controls
                </h3>
                <span className="rounded bg-secondary px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                  08:45 AM Cutoff
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Natural-language prompt parsing is a scripted preview until Amazon Bedrock is connected; schedule, sleep, and fare calculations below run live in TypeScript.
              </p>
            </div>

            {/* EDM Late Slider */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <label htmlFor="hack-edm-late" className="font-semibold">
                  EDM night ending late (past 10:00 PM)
                </label>
                <span className="font-mono font-semibold text-primary tabular-nums">
                  +{hackathonInput.edmLateMinutes} min
                </span>
              </div>
              <input
                id="hack-edm-late"
                type="range"
                min={0}
                max={90}
                step={5}
                value={hackathonInput.edmLateMinutes}
                onChange={(e) =>
                  setHackathonInput((prev) => ({
                    ...prev,
                    edmLateMinutes: Number(e.target.value),
                    applyRecommendedRecovery: false,
                    approveOverBudget: false,
                    selectedRecoveryOptionId: undefined,
                  }))
                }
                className="w-full accent-brand-royal"
              />
            </div>

            {/* Train Fog Delay Slider */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <label htmlFor="hack-fog-delay" className="font-semibold">
                  Overnight train delayed by winter fog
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

            {/* Budget Limit Slider */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <label htmlFor="hack-budget" className="font-semibold">
                  Traveller budget ceiling
                </label>
                <span className="font-mono font-semibold text-primary tabular-nums">
                  {formatINR(hackathonInput.budgetLimitINR)}
                </span>
              </div>
              <input
                id="hack-budget"
                type="range"
                min={900}
                max={2500}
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

            {/* Disruption Toggles */}
            <div className="space-y-2.5 pt-1 text-xs">
              <label className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background p-3 cursor-pointer">
                <span className="inline-flex items-center gap-2 font-medium">
                  <AlarmClockOff className="h-4 w-4 text-amber-500" />
                  <span>Missed morning alarm (+30m wake-up slip)</span>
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

              <label className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background p-3 cursor-pointer">
                <span className="inline-flex items-center gap-2 font-medium">
                  <TrainFront className="h-4 w-4 text-rose-500" />
                  <span>Pune Metro morning service disruption</span>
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

            {/* Pre-Selection Budget & Trade-off Validation Card */}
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
                              ? "Over-Budget Recovery Requires Explicit Approval"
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
                              Current / Alternative
                            </span>
                            <strong className="font-mono tabular-nums">
                              {formatINR(candidate.currentJourneyCostINR)} →{" "}
                              {formatINR(candidate.alternativeJourneyCostINR)}
                            </strong>
                          </div>
                          <div>
                            <span className="block text-[10px] text-muted-foreground">
                              Extra spend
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
                              Time saved / Sleep delta
                            </span>
                            <strong className="font-mono tabular-nums">
                              {candidate.timeSavedMinutes}m faster •{" "}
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
                {hackathonResult.recoveryLabel}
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
          </div>

          {/* Scenario B Output Timeline */}
          <div className="lg:col-span-7 space-y-5">
            <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-subtle space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-border bg-background p-3">
                  <p className="text-[11px] text-muted-foreground">
                    Coditas check-in
                  </p>
                  <p
                    className={cn(
                      "mt-0.5 font-mono text-sm font-semibold tabular-nums",
                      hackathonResult.meetsReportingDeadline
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400"
                    )}
                  >
                    {hackathonResult.coditasArrivalClockLabel}
                  </p>
                </div>

                <div className="rounded-xl border border-border bg-background p-3">
                  <p className="text-[11px] text-muted-foreground inline-flex items-center gap-1">
                    <Moon className="h-3 w-3" /> Home sleep
                  </p>
                  <p
                    className={cn(
                      "mt-0.5 font-mono text-sm font-semibold tabular-nums",
                      hackathonResult.reducedSleepWarning &&
                        "text-amber-600 dark:text-amber-400"
                    )}
                  >
                    {Math.floor(hackathonResult.homeSleepMinutes / 60)}h{" "}
                    {hackathonResult.homeSleepMinutes % 60}m
                  </p>
                </div>

                <div className="rounded-xl border border-border bg-background p-3">
                  <p className="text-[11px] text-muted-foreground inline-flex items-center gap-1">
                    <Wallet className="h-3 w-3" /> Door-to-door
                  </p>
                  <p
                    className={cn(
                      "mt-0.5 font-mono text-sm font-semibold tabular-nums",
                      !hackathonResult.withinBudget &&
                        "text-rose-600 dark:text-rose-400"
                    )}
                  >
                    {formatINR(hackathonResult.totalCostINR)}
                  </p>
                </div>

                <div className="rounded-xl border border-border bg-background p-3">
                  <p className="text-[11px] text-muted-foreground">
                    Thane Express
                  </p>
                  <p
                    className={cn(
                      "mt-0.5 text-sm font-semibold",
                      hackathonResult.missedThaneExpress
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-emerald-600 dark:text-emerald-400"
                    )}
                  >
                    {hackathonResult.missedThaneExpress
                      ? "Missed 11:20 PM"
                      : `${hackathonResult.thaneTransferMarginMinutes}m cushion`}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-border bg-secondary/40 p-4 space-y-1">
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

              {/* Connected 8-Step Itinerary */}
              <ol className="space-y-2.5">
                {hackathonResult.steps.map((step) => (
                  <li
                    key={step.id}
                    className={cn(
                      "flex flex-col gap-1.5 rounded-xl border p-3 sm:flex-row sm:items-center sm:justify-between",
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
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {step.note}
                      </p>
                    </div>

                    <div className="flex items-center gap-3 sm:flex-col sm:items-end shrink-0 text-xs">
                      <span className="font-mono font-semibold tabular-nums">
                        {step.departureClockLabel} – {step.arrivalClockLabel}
                      </span>
                      <span className="text-muted-foreground tabular-nums">
                        {step.costINR > 0 ? formatINR(step.costINR) : "Rest stop"}
                      </span>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
