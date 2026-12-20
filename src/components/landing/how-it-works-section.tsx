import * as React from "react";
import { SectionHeader } from "@/components/shared/section-header";
import { HOW_IT_WORKS_STEPS } from "@/data/demo/content";

export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      className="py-16 sm:py-24 border-b border-slate-200/80 bg-brand-ice"
    >
      <div className="container space-y-12">
        <SectionHeader
          eyebrow="Workflow"
          title="From fragmented tickets to continuous travel."
          description="Four clear steps that keep multi-leg journeys calm and predictable from departure to arrival."
        />

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {HOW_IT_WORKS_STEPS.map((item, idx) => (
            <div
              key={item.step}
              className="relative flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-subtle"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-brand-midnight font-mono text-xs font-bold text-white">
                    {item.step}
                  </span>
                  {idx < HOW_IT_WORKS_STEPS.length - 1 && (
                    <span
                      className="hidden lg:inline-block h-px w-12 bg-slate-200"
                      aria-hidden="true"
                    />
                  )}
                </div>

                <h3 className="text-lg font-semibold text-brand-midnight">
                  {item.title}
                </h3>

                <p className="text-sm leading-relaxed text-brand-slate">
                  {item.description}
                </p>
              </div>

              <div className="mt-6 border-t border-slate-100 pt-3">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-brand-tealAccessible">
                  {item.detailBadge}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
