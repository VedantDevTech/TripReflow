"use client";

import * as React from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  AlertTriangle,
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
import { parseMissionPromptConstraints } from "@/features/assistant";
import {
  DEFAULT_HACKATHON_SIM_INPUT,
  simulateHackathonMission,
} from "@/features/simulation/hackathon-mission-sim";
import type { MissionItineraryStep } from "@/types/journey";
import { cn, formatDurationMinutes, formatINR } from "@/lib/utils";

export function MissionPlannerSection() {
  const [selectedStepId, setSelectedStepId] = React.useState<string>("m-step-6");
  const [replaySeed, setReplaySeed] = React.useState<number>(0);
  const [promptDraft, setPromptDraft] = React.useState<string>(
    FOUNDER_MISSION_PROMPT
  );
  const prefersReducedMotion = useReducedMotion();
  const isPromptModified = promptDraft.trim() !== FOUNDER_MISSION_PROMPT;

  const parsedConstraints = React.useMemo(
    () => parseMissionPromptConstraints(promptDraft),
    [promptDraft]
  );

  const dynamicSim = React.useMemo(() => {
    if (!isPromptModified) return null;
    const initial = simulateHackathonMission({
      ...DEFAULT_HACKATHON_SIM_INPUT,
      edmLateMinutes: parsedConstraints.eventDelayMinutes,
      budgetLimitINR: parsedConstraints.budgetLimitINR,
      requiredArrivalMinutesFromMidnight:
        parsedConstraints.requiredArrivalMinutesFromMidnight,
    });
    if (initial.canRecover) {
      return simulateHackathonMission({
        ...DEFAULT_HACKATHON_SIM_INPUT,
        edmLateMinutes: parsedConstraints.eventDelayMinutes,
        budgetLimitINR: parsedConstraints.budgetLimitINR,
        requiredArrivalMinutesFromMidnight:
          parsedConstraints.requiredArrivalMinutesFromMidnight,
        applyRecommendedRecovery: true,
      });
    }
    return initial;
  }, [isPromptModified, parsedConstraints]);

  const displayedConstraints = isPromptModified
    ? [
        {
          label: "Origin Departure",
          value: `After ${parsedConstraints.eventEndClockLabel} (Event Venue, Powai)`,
        },
        {
          label: "Mandatory Stop",
          value: "Home + Rest & Personal Preparation",
        },
        {
          label: "Required Arrival Time",
          value: `${parsedConstraints.requiredArrivalLabel} at Office, Pune`,
        },
        {
          label: "Travel Budget",
          value: `${formatINR(parsedConstraints.budgetLimitINR)} maximum`,
        },
      ]
    : MISSION_CONSTRAINTS_SUMMARY;

  const displayedSteps: MissionItineraryStep[] = React.useMemo(() => {
    if (!dynamicSim) return FOUNDER_MISSION_ITINERARY;
    return dynamicSim.steps.map((s, idx) => ({
      id: s.id,
      stepNumber: idx + 1,
      nodeTitle: `${s.from} → ${s.to}`,
      subtitle: s.changeReason ?? s.note,
      startTimeLabel: s.departureClockLabel,
      endTimeLabel: s.arrivalClockLabel,
      durationMinutes: s.durationMinutes,
      mode: s.mode,
      costINR: s.costINR,
      bufferNote:
        s.status === "recovered"
          ? "Reconstructed backup leg"
          : s.status === "missed"
            ? "Constraint conflict"
            : `${s.durationMinutes}m segment`,
      category:
        s.mode === "rest_window"
          ? "rest"
          : idx === 0 || idx === dynamicSim.steps.length - 1
            ? "milestone"
            : "transit",
    }));
  }, [dynamicSim]);

  const activeHomeSleep = dynamicSim
    ? dynamicSim.homeSleepMinutes
    : MISSION_OPTIMIZATION_METRICS.homeSleepMinutes;
  const activeTotalCost = dynamicSim
    ? dynamicSim.totalCostINR
    : MISSION_OPTIMIZATION_METRICS.totalEstimatedCostINR;
  const activeBudgetCap = dynamicSim
    ? parsedConstraints.budgetLimitINR
    : MISSION_OPTIMIZATION_METRICS.budgetCeilingINR;
  const activeBudgetDelta = activeBudgetCap - activeTotalCost;
  const activeArrivalLabel = dynamicSim
    ? dynamicSim.coditasArrivalClockLabel
    : MISSION_OPTIMIZATION_METRICS.arrivalTimeLabel;
  const activeRequiredLabel = dynamicSim
    ? parsedConstraints.requiredArrivalLabel
    : MISSION_OPTIMIZATION_METRICS.reportingDeadlineLabel;
  const activeDeadlineMargin = dynamicSim
    ? dynamicSim.reportingMarginMinutes
    : MISSION_OPTIMIZATION_METRICS.deadlineMarginMinutes;
  const isScheduleFeasible = dynamicSim
    ? dynamicSim.meetsReportingDeadline && dynamicSim.withinBudget
    : true;

  return (
    <section
      id="mission-planner"
      className="py-16 sm:py-24 border-b border-slate-200/80 bg-white"
    >
      <div className="container space-y-10">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <SectionHeader
            eyebrow="AI Mission Planner — Multi-Event Journey Planning"
            title="Plan around evening events, a stop at home, rest, and morning commitments."
            description="Coordinate a Mumbai to Pune overnight journey across public transport and local rides while protecting available rest and staying within a ₹1,500 travel budget."
            demoNotice="Sample Itinerary Preview"
          />

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setReplaySeed((s) => s + 1)}
            className="self-start lg:self-auto"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Replay Step-by-Step Plan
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
                  Local Constraint Parser • Demo Schedules
                </span>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="mission-planner-example-prompt"
                    className="text-[11px] font-medium text-slate-300"
                  >
                    Editable Traveller Example
                  </label>
                  {isPromptModified && (
                    <button
                      type="button"
                      onClick={() => setPromptDraft(FOUNDER_MISSION_PROMPT)}
                      className="text-[11px] font-semibold text-[#5CE6DA] hover:underline"
                    >
                      Reset example
                    </button>
                  )}
                </div>
                <textarea
                  id="mission-planner-example-prompt"
                  rows={5}
                  value={promptDraft}
                  onChange={(e) => setPromptDraft(e.target.value)}
                  className="w-full resize-y rounded-xl border border-white/15 bg-white/[0.06] p-3.5 text-sm leading-relaxed text-slate-100 placeholder:text-slate-400 focus:border-[#5CE6DA] focus:outline-none focus:ring-1 focus:ring-[#5CE6DA]"
                />
              </div>

              <div className="space-y-2 pt-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Extracted Constraints
                </span>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {displayedConstraints.map((item) => (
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
                      {formatDurationMinutes(activeHomeSleep)} home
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
                        Ceiling: {formatINR(activeBudgetCap)}
                      </span>
                    </div>
                  </div>
                  <div className="text-right tabular-nums">
                    <span className="block text-sm font-bold text-brand-midnight">
                      {formatINR(activeTotalCost)}
                    </span>
                    <span
                      className={cn(
                        "text-[11px] font-medium",
                        activeBudgetDelta >= 0
                          ? "text-emerald-700"
                          : "text-rose-700"
                      )}
                    >
                      {activeBudgetDelta >= 0
                        ? `Saves ${formatINR(activeBudgetDelta)}`
                        : `Exceeds by ${formatINR(Math.abs(activeBudgetDelta))}`}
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
                        Required Arrival Time
                      </span>
                      <span className="text-[11px] text-brand-slate">
                        Required by {activeRequiredLabel}
                      </span>
                    </div>
                  </div>
                  <div className="text-right tabular-nums">
                    <span className="block text-sm font-bold text-brand-midnight">
                      {activeArrivalLabel}
                    </span>
                    <span
                      className={cn(
                        "text-[11px] font-medium",
                        activeDeadlineMargin >= 0
                          ? "text-emerald-700"
                          : "text-rose-700"
                      )}
                    >
                      {activeDeadlineMargin >= 0
                        ? `+${activeDeadlineMargin}m early`
                        : `${Math.abs(activeDeadlineMargin)}m late`}
                    </span>
                  </div>
                </div>
              </div>

              <p className="text-[11px] leading-relaxed text-brand-slate">
                Try editing the event end time (e.g. 11:30 PM), arrival time (e.g. 8:15 AM), or budget (e.g. ₹1,200) above—constraints recalculate locally on sample timetables. Live LLM parsing via Amazon Bedrock is planned next.
              </p>
            </div>
          </div>

          {/* Right Column: Structured Connected Itinerary */}
          <div
            key={replaySeed}
            className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4 mb-4">
              <div>
                <h3 className="text-base font-semibold text-brand-midnight">
                  {displayedSteps.length}-Step Connected Door-to-Door Plan
                </h3>
                <p className="text-xs text-brand-slate">
                  Tap any step to inspect transfer times and estimated fares (Demonstration Data)
                </p>
              </div>
              {isScheduleFeasible ? (
                <Badge variant="safe">
                  <CheckCircle2 className="h-3 w-3" />
                  On Time &amp; Within Budget
                </Badge>
              ) : (
                <Badge variant="missed">
                  <AlertTriangle className="h-3 w-3" />
                  Constraint Trade-off Detected
                </Badge>
              )}
            </div>

            <ol className="relative space-y-2.5">
              {displayedSteps.map((step, index) => {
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
