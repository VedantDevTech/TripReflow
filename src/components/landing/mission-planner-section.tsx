"use client";

import * as React from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  CheckCircle2,
  Clock,
  Moon,
  RotateCcw,
  Sparkles,
  Wallet,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SectionHeader } from "@/components/shared/section-header";
import { TransportModeIcon } from "@/components/shared/transport-mode-icon";
import {
  FOUNDER_MISSION_ITINERARY,
  FOUNDER_MISSION_PROMPT,
  MISSION_CONSTRAINTS_SUMMARY,
  MISSION_OPTIMIZATION_METRICS,
} from "@/data/demo/mission-planner";
import { cn, formatDurationMinutes, formatINR } from "@/lib/utils";

export function MissionPlannerSection() {
  const [selectedStepId, setSelectedStepId] = React.useState<string>("m-step-6");
  const [replaySeed, setReplaySeed] = React.useState<number>(0);
  const prefersReducedMotion = useReducedMotion();

  return (
    <section
      id="mission-planner"
      className="py-16 sm:py-24 border-b border-slate-200/80 bg-white"
    >
      <div className="container space-y-10">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <SectionHeader
            eyebrow="AI Mission Planner — Scripted Preview"
            title="Plan around events, home stops, sleep, and strict deadlines."
            description="Inspired by a real late-night IIT Bombay to morning Pune hackathon commute—balancing nine connected legs, personal rest, and a student budget."
            demoNotice="Scripted Preview • Bedrock Integration Planned"
          />

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setReplaySeed((s) => s + 1)}
            className="self-start lg:self-auto"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Replay Itinerary Sequence
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
          {/* Left Column: Natural Language Prompt & Optimization Summary */}
          <div className="lg:col-span-5 space-y-5">
            {/* Conversational Prompt Card */}
            <div className="rounded-2xl border border-slate-200 bg-brand-midnight p-5 text-white shadow-card sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5CE6DA]">
                  <Sparkles className="h-3.5 w-3.5" />
                  Traveller Mission Brief
                </span>
                <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[10px] font-medium text-slate-200">
                  Scripted Demo Scenario
                </span>
              </div>

              <blockquote className="rounded-xl border border-white/10 bg-white/[0.06] p-4 text-sm leading-relaxed text-slate-100">
                &ldquo;{FOUNDER_MISSION_PROMPT}&rdquo;
              </blockquote>

              <div className="space-y-2 pt-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Extracted Constraints
                </span>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {MISSION_CONSTRAINTS_SUMMARY.map((item) => (
                    <div
                      key={item.label}
                      className="rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2"
                    >
                      <span className="block text-[10px] text-slate-400">
                        {item.label}
                      </span>
                      <span className="text-xs font-medium text-white">
                        {item.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Optimization Scorecard */}
            <div className="rounded-2xl border border-slate-200 bg-brand-ice p-5 sm:p-6 space-y-4">
              <h3 className="text-sm font-semibold text-brand-midnight">
                Schedule & Budget Optimization Summary
              </h3>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-1">
                <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white p-3.5">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E6F8F6] text-brand-tealDeep">
                      <Moon className="h-4 w-4" />
                    </div>
                    <div>
                      <span className="block text-xs font-semibold text-brand-midnight">
                        Rest Opportunity
                      </span>
                      <span className="text-[11px] text-brand-slate">
                        Home sleep + reserved coach rest
                      </span>
                    </div>
                  </div>
                  <div className="text-right tabular-nums">
                    <span className="block text-sm font-bold text-brand-midnight">
                      {formatDurationMinutes(
                        MISSION_OPTIMIZATION_METRICS.homeSleepMinutes
                      )}{" "}
                      home
                    </span>
                    <span className="text-[11px] text-brand-tealAccessible font-medium">
                      +
                      {formatDurationMinutes(
                        MISSION_OPTIMIZATION_METRICS.transitRestMinutes
                      )}{" "}
                      train
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white p-3.5">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-royal/10 text-brand-royal">
                      <Wallet className="h-4 w-4" />
                    </div>
                    <div>
                      <span className="block text-xs font-semibold text-brand-midnight">
                        Door-to-Door Budget
                      </span>
                      <span className="text-[11px] text-brand-slate">
                        Ceiling: {formatINR(MISSION_OPTIMIZATION_METRICS.budgetCeilingINR)}
                      </span>
                    </div>
                  </div>
                  <div className="text-right tabular-nums">
                    <span className="block text-sm font-bold text-brand-midnight">
                      {formatINR(MISSION_OPTIMIZATION_METRICS.totalEstimatedCostINR)}
                    </span>
                    <span className="text-[11px] text-emerald-700 font-medium">
                      Saves {formatINR(MISSION_OPTIMIZATION_METRICS.budgetRemainingINR)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white p-3.5">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                      <Clock className="h-4 w-4" />
                    </div>
                    <div>
                      <span className="block text-xs font-semibold text-brand-midnight">
                        Reporting Deadline Lock
                      </span>
                      <span className="text-[11px] text-brand-slate">
                        Required by {MISSION_OPTIMIZATION_METRICS.reportingDeadlineLabel}
                      </span>
                    </div>
                  </div>
                  <div className="text-right tabular-nums">
                    <span className="block text-sm font-bold text-brand-midnight">
                      {MISSION_OPTIMIZATION_METRICS.arrivalTimeLabel}
                    </span>
                    <span className="text-[11px] text-emerald-700 font-medium">
                      +{MISSION_OPTIMIZATION_METRICS.deadlineMarginMinutes}m early
                    </span>
                  </div>
                </div>
              </div>

              <p className="text-[11px] leading-relaxed text-brand-slate">
                Note: This preview demonstrates the structured output contract planned for our Amazon Bedrock Mission Planner in Phase 3 using illustrative fares.
              </p>
            </div>
          </div>

          {/* Right Column: Structured 9-Step Animated Itinerary */}
          <div
            key={replaySeed}
            className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4 mb-4">
              <div>
                <h3 className="text-base font-semibold text-brand-midnight">
                  Synthesized 9-Stage Door-to-Door Schedule
                </h3>
                <p className="text-xs text-brand-slate">
                  Select any leg to highlight schedule slack and mode handoffs
                </p>
              </div>
              <Badge variant="safe">
                <CheckCircle2 className="h-3 w-3" />
                All Constraints Satisfied
              </Badge>
            </div>

            <ol className="relative space-y-2.5">
              {FOUNDER_MISSION_ITINERARY.map((step, index) => {
                const isSelected = selectedStepId === step.id;
                const isRest = step.category === "rest";

                return (
                  <motion.li
                    key={step.id}
                    initial={
                      prefersReducedMotion ? false : { opacity: 0, y: 8 }
                    }
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.25,
                      delay: prefersReducedMotion ? 0 : index * 0.045,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedStepId(step.id)}
                      className={cn(
                        "w-full rounded-xl border p-3.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-royal",
                        isRest
                          ? "border-brand-tealAccessible/35 bg-[#F2FCFA]"
                          : isSelected
                          ? "border-brand-royal/45 bg-brand-ice/90 shadow-subtle"
                          : "border-slate-200/80 bg-white hover:bg-slate-50/80"
                      )}
                    >
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-start gap-3">
                          <span
                            className={cn(
                              "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-semibold tabular-nums",
                              isRest
                                ? "bg-brand-tealAccessible text-white"
                                : "bg-brand-midnight text-white"
                            )}
                          >
                            {step.stepNumber}
                          </span>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <TransportModeIcon
                                mode={step.mode}
                                className={
                                  isRest
                                    ? "text-brand-tealDeep"
                                    : "text-brand-royal"
                                }
                              />
                              <span className="text-sm font-semibold text-brand-midnight">
                                {step.nodeTitle}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-brand-slate">
                              {step.subtitle}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 pl-10 sm:pl-0 sm:text-right shrink-0 tabular-nums">
                          <div>
                            <span className="block text-xs font-semibold text-brand-midnight">
                              {step.startTimeLabel} → {step.endTimeLabel}
                            </span>
                            <span className="text-[11px] text-brand-tealAccessible font-medium">
                              {step.bufferNote}
                            </span>
                          </div>
                          <span className="min-w-[3.25rem] text-right text-xs font-bold text-brand-midnight">
                            {step.costINR === 0 ? "—" : formatINR(step.costINR)}
                          </span>
                        </div>
                      </div>
                    </button>
                  </motion.li>
                );
              })}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}
