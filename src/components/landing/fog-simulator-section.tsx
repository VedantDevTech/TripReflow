"use client";

import * as React from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CloudFog,
  HelpCircle,
  Radio,
  RotateCcw,
  TrainFront,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { SectionHeader } from "@/components/shared/section-header";
import { TransportModeIcon } from "@/components/shared/transport-mode-icon";
import {
  FOG_MODE_RECOVERY_ALTERNATIVES,
  OFFICIAL_FOG_MODE_JOURNEY,
  SIMULATOR_QUICK_SCENARIOS,
} from "@/data/demo/fog-simulator";
import { evaluateTransferConnection } from "@/features/simulation/transfer-engine";
import type {
  ConnectionRiskStatus,
  DataFreshness,
  WeatherCondition,
} from "@/types/journey";
import { cn, formatINR } from "@/lib/utils";

const WEATHER_OPTIONS: { id: WeatherCondition; label: string }[] = [
  { id: "clear", label: "Clear Sky" },
  { id: "light_mist", label: "Light Mist" },
  { id: "moderate_fog", label: "Winter Fog" },
  { id: "dense_fog", label: "Dense Fog" },
];

const FRESHNESS_OPTIONS: { id: DataFreshness; label: string }[] = [
  { id: "live", label: "Live (<2m)" },
  { id: "recent", label: "Recent (8m)" },
  { id: "stale", label: "Stale (25m+)" },
  { id: "insufficient", label: "Insufficient" },
];

const STATUS_BADGE_MAP: Record<
  ConnectionRiskStatus,
  "safe" | "tight" | "high_risk" | "missed" | "insufficient_data"
> = {
  safe: "safe",
  tight: "tight",
  high_risk: "high_risk",
  missed: "missed",
  insufficient_data: "insufficient_data",
};

export function FogSimulatorSection() {
  const [firstTrainDelay, setFirstTrainDelay] = React.useState<number>(0);
  const [secondTrainDelay, setSecondTrainDelay] = React.useState<number>(0);
  const [requiredTransfer, setRequiredTransfer] = React.useState<number>(
    OFFICIAL_FOG_MODE_JOURNEY.defaultPlatformTransferMinutes
  );
  const [weather, setWeather] = React.useState<WeatherCondition>("clear");
  const [freshness, setFreshness] = React.useState<DataFreshness>("live");

  const simulation = React.useMemo(
    () =>
      evaluateTransferConnection({
        scheduledArrival24: OFFICIAL_FOG_MODE_JOURNEY.leg1.scheduledArrival24,
        scheduledArrivalDayOffset:
          OFFICIAL_FOG_MODE_JOURNEY.leg1.scheduledArrivalDayOffset,
        scheduledDeparture24:
          OFFICIAL_FOG_MODE_JOURNEY.leg2.scheduledDeparture24,
        scheduledDepartureDayOffset:
          OFFICIAL_FOG_MODE_JOURNEY.leg2.scheduledDepartureDayOffset,
        firstTrainDelayMinutes: firstTrainDelay,
        secondTrainDelayMinutes: secondTrainDelay,
        requiredTransferMinutes: requiredTransfer,
        weatherCondition: weather,
        dataFreshness: freshness,
      }),
    [firstTrainDelay, secondTrainDelay, requiredTransfer, weather, freshness]
  );

  const resetSimulation = () => {
    setFirstTrainDelay(0);
    setSecondTrainDelay(0);
    setRequiredTransfer(OFFICIAL_FOG_MODE_JOURNEY.defaultPlatformTransferMinutes);
    setWeather("clear");
    setFreshness("live");
  };

  return (
    <section
      id="fog-simulator"
      className="py-16 sm:py-24 border-b border-slate-200/80 bg-white"
    >
      <div className="container space-y-10">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <SectionHeader
            eyebrow="Official Fog Mode What-If Simulator"
            title="Test winter connection delays with real transfer arithmetic."
            description="Adjust upstream and onward train delays, platform transfer time, fog conditions, and telemetry freshness to inspect how TripReflow evaluates connection safety."
            demoNotice="Deterministic TypeScript Engine"
          />

          <Button
            type="button"
            variant="outline"
            onClick={resetSimulation}
            className="self-start lg:self-auto"
          >
            <RotateCcw className="h-4 w-4" />
            Reset Simulation
          </Button>
        </div>

        {/* Quick Acceptance Preset Bar */}
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-brand-ice p-3">
          <span className="px-2 text-xs font-semibold text-brand-midnight">
            Quick Test Scenarios:
          </span>
          {SIMULATOR_QUICK_SCENARIOS.map((preset) => {
            const isSelected =
              firstTrainDelay === preset.firstTrainDelayMinutes &&
              secondTrainDelay === preset.secondTrainDelayMinutes &&
              requiredTransfer === preset.requiredTransferMinutes &&
              weather === preset.weatherCondition &&
              freshness === preset.dataFreshness;

            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setFirstTrainDelay(preset.firstTrainDelayMinutes);
                  setSecondTrainDelay(preset.secondTrainDelayMinutes);
                  setRequiredTransfer(preset.requiredTransferMinutes);
                  setWeather(preset.weatherCondition);
                  setFreshness(preset.dataFreshness);
                }}
                className={cn(
                  "inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-royal",
                  isSelected
                    ? "border-brand-midnight bg-brand-midnight text-white shadow-subtle"
                    : "border-slate-200 bg-white text-brand-ink hover:border-brand-royal/40"
                )}
              >
                <span>{preset.label}</span>
                <span
                  className={cn(
                    "rounded px-1.5 py-0.5 text-[10px] font-semibold tabular-nums",
                    isSelected
                      ? "bg-white/15 text-white"
                      : "bg-slate-100 text-brand-slate"
                  )}
                >
                  {preset.badge}
                </span>
              </button>
            );
          })}
        </div>

        {/* Main Split Simulator Grid */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
          {/* Left Panel: Interactive Controls */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-brand-ice/70 p-5 shadow-subtle sm:p-6 space-y-6">
            <div className="border-b border-slate-200/90 pb-4">
              <span className="text-xs font-semibold uppercase tracking-wider text-brand-royal">
                Sample Journey Baseline
              </span>
              <h3 className="mt-1 text-base font-semibold text-brand-midnight">
                {OFFICIAL_FOG_MODE_JOURNEY.corridorTitle}
              </h3>
              <div className="mt-3 grid grid-cols-1 gap-2 text-xs text-brand-slate sm:grid-cols-2">
                <div className="rounded-lg border border-slate-200/80 bg-white p-2.5">
                  <div className="flex items-center gap-1.5 font-semibold text-brand-midnight">
                    <TrainFront className="h-3.5 w-3.5 text-brand-royal" />
                    <span>Train 1: Pune → Mumbai</span>
                  </div>
                  <p className="mt-0.5 tabular-nums">
                    Scheduled arrival: <strong>09:30 AM</strong> (
                    {OFFICIAL_FOG_MODE_JOURNEY.leg1.platform})
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200/80 bg-white p-2.5">
                  <div className="flex items-center gap-1.5 font-semibold text-brand-midnight">
                    <TrainFront className="h-3.5 w-3.5 text-brand-tealAccessible" />
                    <span>Train 2: Mumbai → Delhi</span>
                  </div>
                  <p className="mt-0.5 tabular-nums">
                    Scheduled departure: <strong>10:30 AM</strong> (
                    {OFFICIAL_FOG_MODE_JOURNEY.leg2.platform})
                  </p>
                </div>
              </div>
            </div>

            {/* Control 1: First Train Delay */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="sim-delay-1"
                  className="text-sm font-semibold text-brand-midnight"
                >
                  First Train Delay (Pune → Mumbai)
                </label>
                <span className="rounded-md bg-white border border-slate-200 px-2.5 py-0.5 font-mono text-xs font-semibold text-brand-midnight tabular-nums">
                  +{firstTrainDelay} min
                </span>
              </div>
              <Slider
                id="sim-delay-1"
                aria-label="First train delay in minutes"
                min={0}
                max={180}
                step={5}
                value={[firstTrainDelay]}
                onValueChange={(vals) => setFirstTrainDelay(vals[0] ?? 0)}
              />
              <div className="flex justify-between text-[11px] text-brand-slate tabular-nums">
                <span>0 min (On time)</span>
                <span>90 min</span>
                <span>180 min</span>
              </div>
            </div>

            {/* Control 2: Second Train Delay */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="sim-delay-2"
                  className="text-sm font-semibold text-brand-midnight"
                >
                  Second Train Delay (Mumbai → Delhi)
                </label>
                <span className="rounded-md bg-white border border-slate-200 px-2.5 py-0.5 font-mono text-xs font-semibold text-brand-midnight tabular-nums">
                  +{secondTrainDelay} min
                </span>
              </div>
              <Slider
                id="sim-delay-2"
                aria-label="Second train delay in minutes"
                min={0}
                max={180}
                step={5}
                value={[secondTrainDelay]}
                onValueChange={(vals) => setSecondTrainDelay(vals[0] ?? 0)}
              />
              <div className="flex justify-between text-[11px] text-brand-slate tabular-nums">
                <span>0 min (On time)</span>
                <span>90 min</span>
                <span>180 min</span>
              </div>
            </div>

            {/* Control 3: Platform Transfer Duration */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="sim-transfer-duration"
                  className="text-sm font-semibold text-brand-midnight"
                >
                  Required Platform Transfer Duration
                </label>
                <span className="rounded-md bg-white border border-slate-200 px-2.5 py-0.5 font-mono text-xs font-semibold text-brand-midnight tabular-nums">
                  {requiredTransfer} min
                </span>
              </div>
              <Slider
                id="sim-transfer-duration"
                aria-label="Required platform transfer duration in minutes"
                min={10}
                max={60}
                step={5}
                value={[requiredTransfer]}
                onValueChange={(vals) => setRequiredTransfer(vals[0] ?? 20)}
              />
              <div className="flex justify-between text-[11px] text-brand-slate tabular-nums">
                <span>10m (Light bag)</span>
                <span>20m (Standard)</span>
                <span>60m (Cross-station)</span>
              </div>
            </div>

            {/* Control 4: Weather Condition */}
            <div className="space-y-2">
              <span className="flex items-center gap-1.5 text-sm font-semibold text-brand-midnight">
                <CloudFog className="h-4 w-4 text-brand-royal" />
                Corridor Weather Condition
              </span>
              <div className="grid grid-cols-2 gap-2">
                {WEATHER_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={weather === opt.id}
                    onClick={() => setWeather(opt.id)}
                    className={cn(
                      "rounded-lg border px-3 py-2 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-royal",
                      weather === opt.id
                        ? "border-brand-royal bg-brand-royal text-white shadow-subtle"
                        : "border-slate-200 bg-white text-brand-ink hover:bg-slate-50"
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Control 5: Data Freshness */}
            <div className="space-y-2">
              <span className="flex items-center gap-1.5 text-sm font-semibold text-brand-midnight">
                <Radio className="h-4 w-4 text-brand-tealAccessible" />
                Train Telemetry Freshness
              </span>
              <div className="grid grid-cols-2 gap-2">
                {FRESHNESS_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={freshness === opt.id}
                    onClick={() => setFreshness(opt.id)}
                    className={cn(
                      "rounded-lg border px-3 py-2 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-royal",
                      freshness === opt.id
                        ? "border-brand-midnight bg-brand-midnight text-white shadow-subtle"
                        : "border-slate-200 bg-white text-brand-ink hover:bg-slate-50"
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right Panel: Deterministic Calculation Output & Recovery Options */}
          <div className="lg:col-span-7 space-y-6">
            {/* Primary Status & Arithmetic Readout Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-7 space-y-6">
              {/* Status Banner */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-5">
                <div className="space-y-1">
                  <span className="text-xs font-semibold uppercase tracking-wider text-brand-slate">
                    Connection Risk Evaluation
                  </span>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Badge
                      variant={STATUS_BADGE_MAP[simulation.riskStatus]}
                      className="px-3 py-1 text-xs font-semibold"
                    >
                      {simulation.riskStatus === "safe" && (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      {(simulation.riskStatus === "tight" ||
                        simulation.riskStatus === "high_risk") && (
                        <AlertTriangle className="h-3.5 w-3.5" />
                      )}
                      {simulation.riskStatus === "missed" && (
                        <AlertCircle className="h-3.5 w-3.5" />
                      )}
                      {simulation.riskStatus === "insufficient_data" && (
                        <HelpCircle className="h-3.5 w-3.5" />
                      )}
                      {simulation.riskLabel}
                    </Badge>
                    <span
                      className={cn(
                        "text-lg font-bold tabular-nums",
                        simulation.isShortfall
                          ? "text-rose-700"
                          : simulation.riskStatus === "safe"
                          ? "text-emerald-700"
                          : "text-amber-700"
                      )}
                    >
                      {simulation.bufferSummaryLabel}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-brand-ice px-3.5 py-2 text-right">
                  <span className="block text-[11px] font-medium text-brand-slate">
                    Data Confidence
                  </span>
                  <span className="text-xs font-semibold text-brand-midnight">
                    {simulation.dataConfidenceLabel}
                  </span>
                </div>
              </div>

              {/* 4-Metric Mathematical Breakdown */}
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-200/80 bg-brand-ice/70 p-3.5">
                  <span className="block text-[11px] font-medium text-brand-slate">
                    Effective Arrival
                  </span>
                  <span className="mt-1 block text-base font-bold text-brand-midnight tabular-nums">
                    {simulation.effectiveArrivalFormatted}
                  </span>
                  <span className="text-[11px] text-brand-slate tabular-nums">
                    {simulation.effectiveArrivalDayBadge ??
                      `09:30 AM + ${firstTrainDelay}m`}
                  </span>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-brand-ice/70 p-3.5">
                  <span className="block text-[11px] font-medium text-brand-slate">
                    Effective Departure
                  </span>
                  <span className="mt-1 block text-base font-bold text-brand-midnight tabular-nums">
                    {simulation.effectiveDepartureFormatted}
                  </span>
                  <span className="text-[11px] text-brand-slate tabular-nums">
                    {simulation.effectiveDepartureDayBadge ??
                      `10:30 AM + ${secondTrainDelay}m`}
                  </span>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-brand-ice/70 p-3.5">
                  <span className="block text-[11px] font-medium text-brand-slate">
                    Available Transfer
                  </span>
                  <span className="mt-1 block text-base font-bold text-brand-midnight tabular-nums">
                    {simulation.availableTransferMinutes} min
                  </span>
                  <span className="text-[11px] text-brand-slate tabular-nums">
                    Required: {simulation.requiredTransferMinutes} min
                  </span>
                </div>

                <div
                  className={cn(
                    "rounded-xl border p-3.5",
                    simulation.isShortfall
                      ? "border-rose-200 bg-rose-50/70"
                      : "border-emerald-200 bg-emerald-50/60"
                  )}
                >
                  <span className="block text-[11px] font-medium text-brand-slate">
                    {simulation.isShortfall ? "Net Shortfall" : "Remaining Buffer"}
                  </span>
                  <span
                    className={cn(
                      "mt-1 block text-base font-bold tabular-nums",
                      simulation.isShortfall ? "text-rose-800" : "text-emerald-800"
                    )}
                  >
                    {simulation.isShortfall
                      ? `-${simulation.shortfallMinutes} min`
                      : `+${simulation.remainingBufferMinutes} min`}
                  </span>
                  <span className="text-[11px] text-brand-slate tabular-nums">
                    Target cushion: {simulation.recommendedSafetyMarginMinutes}m
                  </span>
                </div>
              </div>

              {/* Weather & Data Confidence Explanation */}
              <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                  <span className="font-semibold text-brand-midnight">
                    Weather Advisory:{" "}
                  </span>
                  <span className="text-brand-slate">
                    {simulation.weatherImpactNote}
                  </span>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                  <span className="font-semibold text-brand-midnight">
                    Telemetry Context:{" "}
                  </span>
                  <span className="text-brand-slate">
                    {simulation.dataConfidenceDescription}
                  </span>
                </div>
              </div>

              {/* Recovery Recommendation Callout */}
              <div className="rounded-xl border border-brand-midnight/15 bg-brand-midnight p-4 text-white sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#5CE6DA]">
                    Intelligent Recovery Guidance
                  </span>
                  <span className="text-[11px] text-slate-300 tabular-nums">
                    {simulation.recoveryRecommendation.lastSafeDecisionNote}
                  </span>
                </div>
                <h4 className="mt-1.5 text-base font-semibold">
                  {simulation.recoveryRecommendation.headline}
                </h4>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                  {simulation.recoveryRecommendation.explanation}
                </p>
              </div>
            </div>

            {/* Alternative Journey Options (Clearly Labeled Demo Data) */}
            <div className="rounded-2xl border border-slate-200 bg-brand-ice/70 p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-base font-semibold text-brand-midnight">
                    Standby Continuation & Intercept Alternatives
                  </h4>
                  <p className="text-xs text-brand-slate">
                    Ranked by schedule preservation and additional expenditure
                  </p>
                </div>
                <Badge variant="demo">Illustrative Demo Alternatives</Badge>
              </div>

              <div className="space-y-3">
                {FOG_MODE_RECOVERY_ALTERNATIVES.map((alt) => {
                  const isHighlighted = alt.applicableWhenStatuses.includes(
                    simulation.riskStatus
                  );

                  return (
                    <div
                      key={alt.id}
                      className={cn(
                        "rounded-xl border bg-white p-4 transition-all",
                        isHighlighted
                          ? "border-brand-royal/35 shadow-subtle"
                          : "border-slate-200/80 opacity-85"
                      )}
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="inline-flex items-center gap-1 text-brand-royal">
                              {alt.modes.map((m, i) => (
                                <React.Fragment key={`${alt.id}-${m}-${i}`}>
                                  <TransportModeIcon mode={m} />
                                  {i < alt.modes.length - 1 && (
                                    <ArrowRight className="h-3 w-3 text-slate-400" />
                                  )}
                                </React.Fragment>
                              ))}
                            </div>
                            <h5 className="text-sm font-semibold text-brand-midnight">
                              {alt.title}
                            </h5>
                          </div>

                          <p className="text-xs leading-relaxed text-brand-slate">
                            {alt.summary}
                          </p>

                          <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-brand-ink tabular-nums pt-0.5">
                            <span>Switch: {alt.switchingPoint}</span>
                            <span>•</span>
                            <span>{alt.departureTimeLabel}</span>
                            <span>•</span>
                            <span>{alt.arrivalTimeLabel}</span>
                          </div>
                        </div>

                        <div className="shrink-0 sm:text-right border-t border-slate-100 pt-2.5 sm:border-t-0 sm:pt-0">
                          <span className="block text-[11px] font-medium text-brand-slate">
                            Est. Extra Cost
                          </span>
                          <span className="text-base font-bold text-brand-midnight tabular-nums">
                            +{formatINR(alt.additionalCostINR)}
                          </span>
                          <span className="block text-[11px] font-medium text-brand-tealAccessible">
                            {alt.timeDeltaLabel}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
