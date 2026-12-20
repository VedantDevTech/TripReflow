"use client";

import * as React from "react";
import {
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  Filter,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SectionHeader } from "@/components/shared/section-header";
import { TransportModeIcon } from "@/components/shared/transport-mode-icon";
import {
  MULTIMODAL_COMPARISON_OPTIONS,
  type MultimodalComparisonOption,
} from "@/data/demo/multimodal";
import { cn, formatDurationMinutes, formatINR } from "@/lib/utils";

type SortCriteria =
  | "recommended"
  | "cost_asc"
  | "duration_asc"
  | "buffer_desc"
  | "changes_asc";

type QuickFilter = "all" | "under_3000" | "high_reliability" | "single_change";

export function MultimodalComparisonSection() {
  const [sortBy, setSortBy] = React.useState<SortCriteria>("recommended");
  const [quickFilter, setQuickFilter] = React.useState<QuickFilter>("all");
  const [expandedId, setExpandedId] = React.useState<string | null>(
    "mm-train-train"
  );

  const displayedOptions = React.useMemo(() => {
    let filtered: MultimodalComparisonOption[] = [...MULTIMODAL_COMPARISON_OPTIONS];

    if (quickFilter === "under_3000") {
      filtered = filtered.filter((item) => item.doorToDoorCostINR <= 3000);
    } else if (quickFilter === "high_reliability") {
      filtered = filtered.filter((item) => item.reliability === "high");
    } else if (quickFilter === "single_change") {
      filtered = filtered.filter((item) => item.changesCount <= 1);
    }

    switch (sortBy) {
      case "cost_asc":
        filtered.sort((a, b) => a.doorToDoorCostINR - b.doorToDoorCostINR);
        break;
      case "duration_asc":
        filtered.sort((a, b) => a.totalDurationMinutes - b.totalDurationMinutes);
        break;
      case "buffer_desc":
        filtered.sort(
          (a, b) => b.transferMarginMinutes - a.transferMarginMinutes
        );
        break;
      case "changes_asc":
        filtered.sort(
          (a, b) =>
            a.changesCount - b.changesCount ||
            a.doorToDoorCostINR - b.doorToDoorCostINR
        );
        break;
      case "recommended":
      default:
        break;
    }

    return filtered;
  }, [sortBy, quickFilter]);

  return (
    <section
      id="multimodal-comparison"
      className="py-16 sm:py-24 border-b border-slate-200/80 bg-brand-ice"
    >
      <div className="container space-y-10">
        <SectionHeader
          eyebrow="Door-to-Door Multimodal Matrix"
          title="Compare complete combinations—not isolated tickets."
          description="Evaluate total elapsed time, true first-to-last-mile INR spend, vehicle changes, and transfer cushions side by side across six mode combinations."
          demoNotice="Illustrative Pune → Delhi Corridor Fares"
        />

        {/* Filter & Sort Toolbar */}
        <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-subtle sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-midnight mr-1">
              <Filter className="h-3.5 w-3.5 text-brand-royal" />
              Filter:
            </span>
            {(
              [
                { id: "all", label: "All 6 Combinations" },
                { id: "under_3000", label: "Under ₹3,000" },
                { id: "high_reliability", label: "High Reliability" },
                { id: "single_change", label: "Max 1 Change" },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setQuickFilter(f.id)}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-royal",
                  quickFilter === f.id
                    ? "bg-brand-midnight text-white"
                    : "bg-brand-ice text-brand-slate hover:bg-slate-100 hover:text-brand-ink"
                )}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label
              htmlFor="mm-sort-select"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-midnight shrink-0"
            >
              <ArrowUpDown className="h-3.5 w-3.5 text-brand-tealAccessible" />
              Sort by:
            </label>
            <select
              id="mm-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortCriteria)}
              className="h-9 rounded-lg border border-slate-200 bg-brand-ice px-3 text-xs font-medium text-brand-ink focus:border-brand-royal focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-royal/20"
            >
              <option value="recommended">Recommended Balance</option>
              <option value="cost_asc">Lowest Door-to-Door Cost</option>
              <option value="duration_asc">Shortest Total Duration</option>
              <option value="buffer_desc">Largest Transfer Margin</option>
              <option value="changes_asc">Fewest Vehicle Changes</option>
            </select>
          </div>
        </div>

        {/* Comparison Cards / Rows */}
        <div className="space-y-3.5">
          {displayedOptions.map((option) => {
            const isExpanded = expandedId === option.id;

            return (
              <div
                key={option.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-subtle transition-all hover:border-slate-300 sm:p-6"
              >
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-center">
                  {/* Combination & Corridor */}
                  <div className="lg:col-span-4 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="teal">{option.recommendedCategory}</Badge>
                      <Badge variant="demo">Illustrative</Badge>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-1 text-brand-royal">
                        {option.modes.map((m, idx) => (
                          <TransportModeIcon
                            key={`${option.id}-${m}-${idx}`}
                            mode={m}
                          />
                        ))}
                      </div>
                      <h3 className="text-base font-semibold text-brand-midnight sm:text-lg">
                        {option.combinationLabel}
                      </h3>
                    </div>
                    <p className="text-xs text-brand-slate">
                      {option.corridorSubtitle}
                    </p>
                  </div>

                  {/* Comparative Metrics Grid */}
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-5 lg:col-span-6">
                    <div>
                      <span className="block text-[11px] font-medium text-brand-slate">
                        Total Duration
                      </span>
                      <span className="text-sm font-semibold text-brand-midnight tabular-nums sm:text-base">
                        {formatDurationMinutes(option.totalDurationMinutes)}
                      </span>
                    </div>

                    <div>
                      <span className="block text-[11px] font-medium text-brand-slate">
                        Door-to-Door
                      </span>
                      <span className="text-sm font-bold text-brand-midnight tabular-nums sm:text-base">
                        {formatINR(option.doorToDoorCostINR)}
                      </span>
                    </div>

                    <div>
                      <span className="block text-[11px] font-medium text-brand-slate">
                        Distance
                      </span>
                      <span className="text-sm font-semibold text-brand-ink tabular-nums">
                        {option.distanceKm} km
                      </span>
                    </div>

                    <div>
                      <span className="block text-[11px] font-medium text-brand-slate">
                        Changes / Buffer
                      </span>
                      <span className="text-sm font-semibold text-brand-ink tabular-nums">
                        {option.changesCount} • +{option.transferMarginMinutes}m
                      </span>
                    </div>

                    <div>
                      <span className="block text-[11px] font-medium text-brand-slate">
                        Reliability
                      </span>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 text-xs font-semibold capitalize",
                          option.reliability === "high"
                            ? "text-emerald-700"
                            : option.reliability === "moderate"
                            ? "text-amber-700"
                            : "text-slate-600"
                        )}
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        {option.reliability}
                      </span>
                    </div>
                  </div>

                  {/* Expand Button */}
                  <div className="flex justify-end lg:col-span-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setExpandedId(isExpanded ? null : option.id)
                      }
                      aria-expanded={isExpanded}
                      className="w-full sm:w-auto"
                    >
                      {isExpanded ? (
                        <>
                          Close Details <ChevronUp className="h-4 w-4" />
                        </>
                      ) : (
                        <>
                          Journey Details <ChevronDown className="h-4 w-4" />
                        </>
                      )}
                    </Button>
                  </div>
                </div>

                {/* Expanded Leg Breakdown */}
                {isExpanded && (
                  <div className="mt-5 border-t border-slate-100 pt-4 space-y-3">
                    <p className="text-xs text-brand-slate">
                      <strong className="text-brand-midnight">
                        Corridor Note:
                      </strong>{" "}
                      {option.reliabilityNote} (Sample fares & schedules are
                      illustrative.)
                    </p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {option.legSummary.map((seg) => (
                        <div
                          key={seg.segment}
                          className="flex items-center justify-between gap-4 rounded-xl border border-slate-200/80 bg-brand-ice/70 p-3.5"
                        >
                          <div>
                            <p className="text-xs font-semibold text-brand-midnight">
                              {seg.segment}
                            </p>
                            <p className="text-[11px] text-brand-slate">
                              {seg.detail}
                            </p>
                          </div>
                          <div className="text-right shrink-0 tabular-nums">
                            <span className="block text-xs font-bold text-brand-midnight">
                              {formatINR(seg.costINR)}
                            </span>
                            <span className="text-[11px] text-brand-slate">
                              {seg.durationLabel}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
