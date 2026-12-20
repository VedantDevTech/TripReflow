"use client";

import * as React from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  History,
  Shield,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { SectionHeader } from "@/components/shared/section-header";
import { TransportModeIcon } from "@/components/shared/transport-mode-icon";
import { DIGITAL_TWIN_SCENARIOS } from "@/data/demo/digital-twin";
import { cn, formatINR } from "@/lib/utils";

export function DigitalTwinSection() {
  const [scenarioKey, setScenarioKey] = React.useState<"normal" | "disrupted">(
    "disrupted"
  );

  const scenario = DIGITAL_TWIN_SCENARIOS[scenarioKey];
  const isDisrupted = scenarioKey === "disrupted";

  return (
    <section
      id="digital-twin"
      className="py-16 sm:py-24 border-b border-slate-200/80 bg-brand-ice"
    >
      <div className="container space-y-10">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <SectionHeader
            eyebrow="Stateful Journey Digital Twin"
            title="Monitor every leg as one connected living timeline."
            description="See how upstream delays propagate across transfers, how resilience shifts, and when to act before your Last Safe Decision Window closes."
            demoNotice="Interactive Scenario Preview"
          />

          {/* Normal vs Disrupted Switch */}
          <div
            role="group"
            aria-label="Digital Twin Scenario"
            className="inline-flex flex-wrap self-start rounded-xl border border-slate-200 bg-white p-1 shadow-subtle lg:self-auto"
          >
            <button
              type="button"
              aria-pressed={!isDisrupted}
              onClick={() => setScenarioKey("normal")}
              className={cn(
                "rounded-lg px-3 py-2 text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-royal sm:px-4 sm:text-sm",
                !isDisrupted
                  ? "bg-brand-midnight text-white shadow-subtle"
                  : "text-brand-slate hover:text-brand-ink"
              )}
            >
              Normal Scenario
            </button>
            <button
              type="button"
              aria-pressed={isDisrupted}
              onClick={() => setScenarioKey("disrupted")}
              className={cn(
                "rounded-lg px-3 py-2 text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-royal sm:px-4 sm:text-sm",
                isDisrupted
                  ? "bg-brand-royal text-white shadow-subtle"
                  : "text-brand-slate hover:text-brand-ink"
              )}
            >
              Disrupted (+55m Fog)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Connected Timeline & Delay Propagation */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-7 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-brand-royal">
                  Active Corridor Twin
                </span>
                <h3 className="text-lg font-semibold text-brand-midnight">
                  {scenario.corridorName}
                </h3>
              </div>
              <Badge variant={isDisrupted ? "tight" : "safe"}>
                {isDisrupted ? (
                  <AlertTriangle className="h-3.5 w-3.5" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
                {scenario.label}
              </Badge>
            </div>

            {/* Connected Nodes */}
            <div className="space-y-4">
              {scenario.nodes.map((node, index) => {
                const isLast = index === scenario.nodes.length - 1;

                return (
                  <div key={node.id} className="relative flex gap-4">
                    {/* Vertical Connector Line */}
                    {!isLast && (
                      <span
                        aria-hidden="true"
                        className={cn(
                          "absolute left-4 top-9 bottom-[-18px] w-0.5",
                          node.status === "at_risk"
                            ? "bg-rose-300"
                            : node.status === "propagated_delay"
                            ? "bg-amber-300"
                            : "bg-brand-royal/30"
                        )}
                      />
                    )}

                    {/* Node Indicator */}
                    <div
                      className={cn(
                        "relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 bg-white",
                        node.status === "completed" &&
                          "border-emerald-600 text-emerald-700",
                        node.status === "active" &&
                          "border-brand-royal text-brand-royal",
                        node.status === "propagated_delay" &&
                          "border-amber-500 bg-amber-50 text-amber-800",
                        node.status === "at_risk" &&
                          "border-rose-500 bg-rose-50 text-rose-700",
                        node.status === "recovered" &&
                          "border-brand-tealAccessible bg-[#E6F8F6] text-brand-tealDeep"
                      )}
                    >
                      <TransportModeIcon mode={node.mode} className="h-3.5 w-3.5" />
                    </div>

                    {/* Node Card */}
                    <div
                      className={cn(
                        "flex-1 rounded-xl border p-4",
                        node.status === "at_risk"
                          ? "border-rose-200 bg-rose-50/40"
                          : node.status === "recovered"
                          ? "border-brand-tealAccessible/35 bg-[#F2FCFA]"
                          : "border-slate-200/80 bg-brand-ice/50"
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="text-sm font-semibold text-brand-midnight">
                            {node.station}{" "}
                            <span className="font-mono text-xs text-slate-500">
                              ({node.code})
                            </span>
                          </span>
                          <p className="text-xs font-medium text-brand-slate">
                            {node.legLabel}
                          </p>
                        </div>

                        <div className="text-right tabular-nums">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="text-slate-400 line-through">
                              {node.delayMinutes > 0 ? node.scheduledTime : ""}
                            </span>
                            <span className="font-bold text-brand-midnight">
                              {node.predictedTime}
                            </span>
                            <Badge
                              variant={
                                node.status === "at_risk"
                                  ? "missed"
                                  : node.delayMinutes > 10
                                  ? "tight"
                                  : node.status === "recovered"
                                  ? "teal"
                                  : "safe"
                              }
                            >
                              {node.delayMinutes > 0
                                ? `+${node.delayMinutes}m`
                                : "On time"}
                            </Badge>
                          </div>
                        </div>
                      </div>

                      <p className="mt-2 text-xs text-brand-ink">{node.note}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Resilience, Decision Countdown, Schedule Adjustment & Recovery */}
          <div className="lg:col-span-5 space-y-4">
            {/* Resilience & Decision Countdown */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-subtle space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-brand-slate">
                    <Shield className="h-4 w-4 text-brand-royal" />
                    Journey Resilience Index
                  </span>
                  <span className="font-mono text-lg font-bold text-brand-midnight tabular-nums">
                    {scenario.resilienceScore}/100
                  </span>
                </div>

                {/* Deterministic Resilience Bar */}
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all duration-300",
                      isDisrupted ? "bg-amber-500" : "bg-brand-teal"
                    )}
                    style={{ width: `${scenario.resilienceScore}%` }}
                  />
                </div>

                <p className="text-xs font-semibold text-brand-midnight">
                  {scenario.resilienceBand}
                </p>
                <p className="text-xs leading-relaxed text-brand-slate">
                  {scenario.resilienceExplanation}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-brand-midnight p-5 text-white shadow-subtle space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#5CE6DA]">
                    <Clock className="h-4 w-4" />
                    Last Safe Decision Window
                  </span>
                  <span className="rounded-md bg-white/10 px-2.5 py-0.5 font-mono text-xs font-bold tabular-nums text-white">
                    {scenario.decisionWindowCountdown}
                  </span>
                </div>
                <p className="text-sm font-semibold">{scenario.decisionStation}</p>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Committing before this checkpoint preserves outer-corridor cab and rail intercept options.
                </p>
              </div>
            </div>

            {/* Recovery Alternative Card (When Disrupted) */}
            {scenario.recoveryOption && (
              <div className="rounded-2xl border border-brand-tealAccessible/40 bg-[#F0FDFB] p-5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-brand-tealDeep">
                    <Activity className="h-4 w-4" />
                    Active Reflow Alternative
                  </span>
                  <span className="text-xs font-bold text-brand-midnight tabular-nums">
                    +{formatINR(scenario.recoveryOption.extraCostINR)}
                  </span>
                </div>
                <h4 className="text-sm font-semibold text-brand-midnight">
                  {scenario.recoveryOption.title}
                </h4>
                <p className="text-xs text-brand-slate">
                  {scenario.recoveryOption.via}
                </p>
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-tealDeep">
                  <ArrowRight className="h-3.5 w-3.5" />
                  <span>{scenario.recoveryOption.arrivalImpact}</span>
                </div>
              </div>
            )}

            {/* Personal Schedule Adjustment & Change History */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-subtle space-y-4">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-midnight">
                  <CalendarClock className="h-4 w-4 text-brand-royal" />
                  Personal Schedule Impact
                </span>
                <p className="text-xs leading-relaxed text-brand-slate">
                  {scenario.personalScheduleAdjustment}
                </p>
              </div>

              <div className="border-t border-slate-100 pt-3.5 space-y-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-midnight">
                  <History className="h-4 w-4 text-brand-tealAccessible" />
                  Explainable Change Log
                </span>
                <p className="text-xs leading-relaxed text-brand-slate font-mono">
                  {scenario.changeHistoryNote}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
