import * as React from "react";
import { ArrowRight, Check, X } from "lucide-react";
import { SectionHeader } from "@/components/shared/section-header";
import { PROBLEM_SOLUTION_STORIES } from "@/data/demo/content";

export function ProblemSolutionSection() {
  return (
    <section className="py-16 sm:py-24 border-b border-slate-200/80 bg-brand-ice">
      <div className="container space-y-12">
        <SectionHeader
          eyebrow="Why Traditional Search Breaks"
          title="Real journeys rarely fit inside a single direct ticket."
          description="Booking apps optimize isolated legs. TripReflow is built for the handoffs, weather delays, and human commitments in between."
        />

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {PROBLEM_SOLUTION_STORIES.map((story) => (
            <article
              key={story.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-subtle transition-shadow hover:shadow-card sm:p-7"
            >
              <div className="space-y-5">
                {/* Header & Scenario Illustration */}
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold tracking-wider text-brand-royal">
                    CHALLENGE {story.number}
                  </span>
                  <span className="rounded-md bg-brand-ice px-2.5 py-1 text-[11px] font-medium text-brand-slate">
                    {story.exampleCorridor}
                  </span>
                </div>

                {/* Custom Mini Architectural Diagram */}
                <div className="rounded-xl border border-slate-200/80 bg-brand-ice p-3.5">
                  {story.id === "no-direct-route" && (
                    <svg
                      viewBox="0 0 280 56"
                      fill="none"
                      aria-hidden="true"
                      className="w-full h-12"
                    >
                      <line
                        x1="28"
                        y1="18"
                        x2="252"
                        y2="18"
                        stroke="#CBD5E1"
                        strokeWidth="2"
                        strokeDasharray="4 4"
                      />
                      <circle cx="140" cy="18" r="7" fill="#FEE2E2" stroke="#EF4444" strokeWidth="1.5" />
                      <path
                        d="M 28 38 Q 84 48, 140 38 Q 196 28, 252 38"
                        stroke="#00B8A9"
                        strokeWidth="2.8"
                        strokeLinecap="round"
                      />
                      <circle cx="28" cy="38" r="4.5" fill="#081B33" />
                      <circle cx="140" cy="38" r="4.5" fill="#2563EB" />
                      <circle cx="252" cy="38" r="4.5" fill="#00B8A9" />
                    </svg>
                  )}

                  {story.id === "winter-fog-connection" && (
                    <svg
                      viewBox="0 0 280 56"
                      fill="none"
                      aria-hidden="true"
                      className="w-full h-12"
                    >
                      <path
                        d="M 24 38 L 125 38"
                        stroke="#F59E0B"
                        strokeWidth="3"
                        strokeLinecap="round"
                      />
                      <path
                        d="M 125 38 C 155 16, 195 16, 256 22"
                        stroke="#00B8A9"
                        strokeWidth="3"
                        strokeLinecap="round"
                      />
                      <line
                        x1="125"
                        y1="38"
                        x2="185"
                        y2="44"
                        stroke="#94A3B8"
                        strokeWidth="2"
                        strokeDasharray="3 4"
                      />
                      <circle cx="24" cy="38" r="4.5" fill="#081B33" />
                      <circle cx="125" cy="38" r="5" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="1.5" />
                      <circle cx="256" cy="22" r="4.5" fill="#00B8A9" />
                    </svg>
                  )}

                  {story.id === "multi-city-commitments" && (
                    <svg
                      viewBox="0 0 280 56"
                      fill="none"
                      aria-hidden="true"
                      className="w-full h-12"
                    >
                      <line x1="20" y1="28" x2="260" y2="28" stroke="#2563EB" strokeWidth="2.5" />
                      <rect
                        x="114"
                        y="16"
                        width="56"
                        height="24"
                        rx="6"
                        fill="#E6F8F6"
                        stroke="#007F75"
                        strokeWidth="1.5"
                      />
                      <text
                        x="142"
                        y="31"
                        textAnchor="middle"
                        fill="#00665E"
                        fontSize="9"
                        fontWeight="700"
                      >
                        SLEEP 3.7h
                      </text>
                      <circle cx="24" cy="28" r="4.5" fill="#081B33" />
                      <circle cx="72" cy="28" r="3.5" fill="#2563EB" />
                      <circle cx="206" cy="28" r="3.5" fill="#2563EB" />
                      <circle cx="256" cy="28" r="4.5" fill="#00B8A9" />
                    </svg>
                  )}
                </div>

                <h3 className="text-xl font-semibold text-brand-midnight leading-snug">
                  {story.challengeTitle}
                </h3>

                {/* Contrast Blocks */}
                <div className="space-y-3">
                  <div className="rounded-xl border border-rose-100 bg-rose-50/45 p-3.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-800">
                      <X className="h-3.5 w-3.5 shrink-0" />
                      <span>Conventional Experience</span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-700">
                      {story.traditionalFailure}
                    </p>
                  </div>

                  <div className="rounded-xl border border-brand-tealAccessible/25 bg-[#F2FCFA] p-3.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-brand-tealDeep">
                      <Check className="h-3.5 w-3.5 shrink-0" />
                      <span>How TripReflow Solves It</span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-brand-ink">
                      {story.tripReflowSolution}
                    </p>
                  </div>
                </div>
              </div>

              {/* Outcome Footer */}
              <div className="mt-6 flex items-center justify-between gap-2 border-t border-slate-100 pt-4 text-xs">
                <span className="text-slate-500 line-through">
                  {story.beforeMetric}
                </span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-brand-royal" />
                <span className="font-semibold text-brand-midnight text-right">
                  {story.afterMetric}
                </span>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
