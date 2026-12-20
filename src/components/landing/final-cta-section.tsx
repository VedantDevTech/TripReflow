import * as React from "react";
import Link from "next/link";
import { ArrowRight, PlayCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

export function FinalCtaSection() {
  return (
    <section className="py-16 sm:py-24 bg-white">
      <div className="container">
        <div className="relative overflow-hidden rounded-3xl bg-brand-midnight px-6 py-14 text-white shadow-elevated sm:px-12 sm:py-16 lg:px-16">
          {/* Subtle architectural accent lines */}
          <svg
            viewBox="0 0 600 240"
            fill="none"
            aria-hidden="true"
            className="pointer-events-none absolute right-0 top-0 h-full w-auto opacity-20"
          >
            <path
              d="M120 220C210 220 230 80 340 80H560"
              stroke="#00B8A9"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <path
              d="M80 170C180 170 220 130 330 130H580"
              stroke="#3B82F6"
              strokeWidth="2.5"
              strokeDasharray="6 6"
            />
          </svg>

          <div className="relative max-w-2xl space-y-6">
            <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#5CE6DA]">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-teal" />
              Plans Change. Journeys Continue.
            </span>

            <h2 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl lg:text-[2.65rem] lg:leading-[1.12]">
              Your next journey deserves a better plan.
            </h2>

            <p className="text-base leading-relaxed text-slate-300 sm:text-lg">
              Explore connected multimodal routes, stress-test winter rail transfers in Fog Mode, or jump straight into the zero-login interactive workspace.
            </p>

            <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center">
              <Button
                size="lg"
                asChild
                className="w-full bg-brand-royal text-white hover:bg-brand-royalDark sm:w-auto"
              >
                <Link href="/#journey-search">
                  Start Planning
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button
                size="lg"
                variant="outline"
                asChild
                className="w-full border-white/20 bg-white/5 text-white hover:bg-white/10 hover:text-white sm:w-auto"
              >
                <Link href="/demo">
                  <PlayCircle className="h-4 w-4 text-[#5CE6DA]" />
                  Try Interactive Demo
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
