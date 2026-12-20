"use client";

import * as React from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  GitBranch,
  PlayCircle,
  ShieldCheck,
  TrainFront,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { HERO_CORRIDOR_DEMO } from "@/data/demo/digital-twin";
import { SITE_CONFIG } from "@/config/site";
import { cn } from "@/lib/utils";

export function HeroSection() {
  const [mode, setMode] = React.useState<"normal" | "disrupted">("disrupted");
  const prefersReducedMotion = useReducedMotion();

  const isDisrupted = mode === "disrupted";
  const currentState = isDisrupted
    ? HERO_CORRIDOR_DEMO.disruptedState
    : HERO_CORRIDOR_DEMO.normalState;

  return (
    <section
      id="home"
      className="relative overflow-hidden border-b border-slate-200/80 bg-gradient-to-b from-brand-ice via-white to-white pt-10 pb-16 sm:pt-14 sm:pb-24 lg:pt-16 lg:pb-28"
    >
      {/* Subtle architectural coordinate grid */}
      <div
        className="pointer-events-none absolute inset-0 bg-subtle-grid [mask-image:radial-gradient(ellipse_at_top,black_45%,transparent_85%)]"
        aria-hidden="true"
      />

      <div className="container relative">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-10 xl:gap-14">
          {/* Left Column: Product Identity & Core Value Proposition */}
          <div className="lg:col-span-6 space-y-6 sm:space-y-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 shadow-subtle">
              <span
                className="h-2 w-2 rounded-full bg-brand-teal"
                aria-hidden="true"
              />
              <span className="text-xs font-semibold tracking-wide text-brand-midnight">
                {SITE_CONFIG.identityLabel}
              </span>
            </div>

            <div className="space-y-4">
              <h1 className="text-[2.35rem] font-semibold tracking-tight text-brand-midnight leading-[1.08] sm:text-5xl lg:text-[3.35rem] xl:text-[3.65rem]">
                <span className="block">Plans Change.</span>
                <span className="mt-1 block text-brand-royal">
                  Journeys Continue.
                </span>
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-brand-slate sm:text-lg sm:leading-relaxed">
                {SITE_CONFIG.description}
              </p>
            </div>

            {/* Primary & Secondary CTAs */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center pt-1">
              <Button size="lg" asChild className="w-full sm:w-auto">
                <Link href="#journey-search">
                  Plan My Journey
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button
                variant="outline"
                size="lg"
                asChild
                className="w-full sm:w-auto"
              >
                <Link href="#fog-simulator">
                  <PlayCircle className="h-4 w-4 text-brand-tealAccessible" />
                  Explore Live Demo
                </Link>
              </Button>
            </div>

            {/* Secondary Tagline & Architectural Capabilities Strip */}
            <div className="border-t border-slate-200/90 pt-6 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-tealAccessible">
                {SITE_CONFIG.secondaryTagline}
              </p>
              <div className="grid grid-cols-1 gap-2.5 text-xs text-brand-slate sm:grid-cols-3">
                <div className="flex items-center gap-2">
                  <GitBranch className="h-4 w-4 text-brand-royal shrink-0" />
                  <span>Multi-hop route synthesis</span>
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-brand-royal shrink-0" />
                  <span>Winter fog buffer engine</span>
                </div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-brand-royal shrink-0" />
                  <span>Intermediate hub recovery</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Interactive Travel Intelligence Visualization */}
          <div className="lg:col-span-6">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-elevated sm:p-6">
              {/* Top Control Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-brand-midnight">
                      {HERO_CORRIDOR_DEMO.routeLabel}
                    </span>
                    <Badge variant="demo">{HERO_CORRIDOR_DEMO.badge}</Badge>
                  </div>
                  <p className="text-xs text-brand-slate">
                    Toggle corridor state to inspect predictive rerouting
                  </p>
                </div>

                {/* Interactive Scenario Switcher */}
                <div
                  role="group"
                  aria-label="Corridor Simulation State"
                  className="inline-flex rounded-lg border border-slate-200 bg-brand-ice p-1"
                >
                  <button
                    type="button"
                    onClick={() => setMode("normal")}
                    aria-pressed={!isDisrupted}
                    className={cn(
                      "rounded-md px-2.5 py-1 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-royal",
                      !isDisrupted
                        ? "bg-white text-brand-midnight shadow-subtle"
                        : "text-brand-slate hover:text-brand-ink"
                    )}
                  >
                    Nominal
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("disrupted")}
                    aria-pressed={isDisrupted}
                    className={cn(
                      "rounded-md px-2.5 py-1 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-royal",
                      isDisrupted
                        ? "bg-brand-midnight text-white shadow-subtle"
                        : "text-brand-slate hover:text-brand-ink"
                    )}
                  >
                    Fog Delay (+55m)
                  </button>
                </div>
              </div>

              {/* Stylized SVG Connected Transit Diagram */}
              <div className="mt-4 rounded-xl border border-slate-200/80 bg-[#081B33] p-4 text-white sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
                  <div className="flex items-center gap-2 text-xs text-slate-300">
                    <TrainFront className="h-3.5 w-3.5 text-brand-teal" />
                    <span className="font-mono">12124 → 12951</span>
                  </div>
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium tabular-nums",
                      isDisrupted
                        ? "bg-[#00B8A9]/20 text-[#5CE6DA] border border-[#00B8A9]/40"
                        : "bg-emerald-500/20 text-emerald-300 border border-emerald-400/30"
                    )}
                  >
                    {isDisrupted ? (
                      <AlertTriangle className="h-3 w-3" />
                    ) : (
                      <CheckCircle2 className="h-3 w-3" />
                    )}
                    {currentState.riskBadge}
                  </span>
                </div>

                <svg
                  viewBox="0 0 520 225"
                  fill="none"
                  role="img"
                  aria-label="Interactive transit corridor diagram from Pune through Kalyan and Mumbai to New Delhi"
                  className="block w-full h-auto select-none"
                >
                  {/* Subtle lat/lon reference lines */}
                  <line x1="20" y1="60" x2="500" y2="60" stroke="#163256" strokeDasharray="3 5" />
                  <line x1="20" y1="155" x2="500" y2="155" stroke="#163256" strokeDasharray="3 5" />

                  {/* Leg 1 Base Path: Pune (55,165) -> Kalyan (185,155) */}
                  <path
                    d="M 55 165 Q 120 165, 185 155"
                    stroke="#3B82F6"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />

                  {/* Planned Mumbai Terminal Loop: Kalyan (185,155) -> Mumbai (255,182) -> Vasai (325,125) */}
                  <path
                    d="M 185 155 Q 220 182, 255 182 Q 295 182, 325 125"
                    stroke={isDisrupted ? "#475569" : "#3B82F6"}
                    strokeWidth={isDisrupted ? "2.2" : "3.5"}
                    strokeDasharray={isDisrupted ? "5 5" : undefined}
                    strokeLinecap="round"
                  />

                  {/* Intelligent Reflow Bypass Arc: Kalyan (185,155) -> Vasai Road (325,125) */}
                  <motion.path
                    d="M 185 155 C 215 95, 275 92, 325 125"
                    stroke="#00B8A9"
                    strokeWidth={isDisrupted ? "4" : "1.5"}
                    strokeDasharray={isDisrupted ? undefined : "4 4"}
                    strokeLinecap="round"
                    initial={false}
                    animate={{
                      opacity: isDisrupted ? 1 : 0.3,
                      pathLength: isDisrupted ? 1 : 0.7,
                    }}
                    transition={{
                      duration: prefersReducedMotion ? 0 : 0.55,
                      ease: "easeOut",
                    }}
                  />

                  {/* Onward Trunk: Vasai Road (325,125) -> New Delhi (465,48) */}
                  <path
                    d="M 325 125 C 375 95, 420 68, 465 48"
                    stroke={isDisrupted ? "#00B8A9" : "#3B82F6"}
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />

                  {/* Disruption Alert Node on Mumbai Approach */}
                  {isDisrupted && (
                    <g>
                      <circle
                        cx="222"
                        cy="174"
                        r="11"
                        fill="#F43F5E"
                        fillOpacity="0.22"
                      />
                      <circle
                        cx="222"
                        cy="174"
                        r="5"
                        fill="#FB7185"
                        stroke="#081B33"
                        strokeWidth="1.5"
                      />
                      <rect
                        x="182"
                        y="194"
                        width="136"
                        height="22"
                        rx="5"
                        fill="#1E1B2E"
                        stroke="#F43F5E"
                        strokeOpacity="0.5"
                      />
                      <text
                        x="250"
                        y="208"
                        textAnchor="middle"
                        fill="#FDA4AF"
                        fontSize="9.5"
                        fontWeight="600"
                      >
                        MMCT Transfer: -15m Shortfall
                      </text>
                    </g>
                  )}

                  {/* Reflow Callout Pill when Disrupted */}
                  {isDisrupted && (
                    <g>
                      <rect
                        x="186"
                        y="64"
                        width="138"
                        height="24"
                        rx="6"
                        fill="#063B3A"
                        stroke="#00B8A9"
                        strokeWidth="1"
                      />
                      <text
                        x="255"
                        y="79"
                        textAnchor="middle"
                        fill="#5CE6DA"
                        fontSize="10"
                        fontWeight="600"
                      >
                        Cab Bridge • 36 km • ₹640
                      </text>
                    </g>
                  )}

                  {/* Animated Active Train Marker */}
                  {!prefersReducedMotion && (
                    <motion.circle
                      r="5.5"
                      fill="#FFFFFF"
                      stroke={isDisrupted ? "#00B8A9" : "#3B82F6"}
                      strokeWidth="3"
                      animate={
                        isDisrupted
                          ? {
                              cx: [55, 185, 255, 325, 465],
                              cy: [165, 155, 102, 125, 48],
                            }
                          : {
                              cx: [55, 185, 255, 325, 465],
                              cy: [165, 155, 182, 125, 48],
                            }
                      }
                      transition={{
                        duration: 5.5,
                        repeat: Infinity,
                        ease: "easeInOut",
                      }}
                    />
                  )}

                  {/* Station Nodes */}
                  {/* 1. Pune */}
                  <g>
                    <circle cx="55" cy="165" r="6" fill="#FFFFFF" stroke="#3B82F6" strokeWidth="2.5" />
                    <text x="55" y="188" textAnchor="middle" fill="#F8FAFC" fontSize="11" fontWeight="600">
                      Pune
                    </text>
                    <text x="55" y="201" textAnchor="middle" fill="#94A3B8" fontSize="9.5">
                      06:15 AM
                    </text>
                  </g>

                  {/* 2. Kalyan Outer Hub */}
                  <g>
                    <circle
                      cx="185"
                      cy="155"
                      r="6"
                      fill={isDisrupted ? "#00B8A9" : "#081B33"}
                      stroke={isDisrupted ? "#FFFFFF" : "#60A5FA"}
                      strokeWidth="2.5"
                    />
                    <text x="175" y="141" textAnchor="end" fill="#E2E8F0" fontSize="10.5" fontWeight="600">
                      Kalyan Jn
                    </text>
                  </g>

                  {/* 3. Mumbai Terminal */}
                  <g opacity={isDisrupted ? 0.55 : 1}>
                    <circle cx="255" cy="182" r="5.5" fill="#081B33" stroke="#94A3B8" strokeWidth="2" />
                    {!isDisrupted && (
                      <text x="255" y="203" textAnchor="middle" fill="#E2E8F0" fontSize="10.5" fontWeight="600">
                        Mumbai (09:30)
                      </text>
                    )}
                  </g>

                  {/* 4. Vasai Road */}
                  <g>
                    <circle
                      cx="325"
                      cy="125"
                      r="6"
                      fill={isDisrupted ? "#00B8A9" : "#081B33"}
                      stroke="#FFFFFF"
                      strokeWidth="2"
                    />
                    <text x="336" y="138" textAnchor="start" fill="#E2E8F0" fontSize="10.5" fontWeight="600">
                      Vasai Rd
                    </text>
                  </g>

                  {/* 5. New Delhi */}
                  <g>
                    <circle cx="465" cy="48" r="7" fill="#00B8A9" stroke="#FFFFFF" strokeWidth="2.5" />
                    <text x="465" y="31" textAnchor="middle" fill="#FFFFFF" fontSize="11.5" fontWeight="700">
                      New Delhi
                    </text>
                    <text x="465" y="70" textAnchor="middle" fill="#5CE6DA" fontSize="9.5" fontWeight="600">
                      04:15 AM (+1d)
                    </text>
                  </g>
                </svg>
              </div>

              {/* Telemetry & Recovery Readout Footer */}
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200/80 bg-brand-ice p-3.5">
                  <span className="text-[11px] font-medium uppercase tracking-wider text-brand-slate">
                    Estimated Arrival (NDLS)
                  </span>
                  <p className="mt-1 text-base font-semibold text-brand-midnight tabular-nums">
                    {currentState.etaLabel}
                  </p>
                  <p className="mt-1 text-xs text-brand-slate">
                    {currentState.activeSummary}
                  </p>
                </div>

                <div
                  className={cn(
                    "rounded-xl border p-3.5",
                    isDisrupted
                      ? "border-brand-tealAccessible/30 bg-[#F0FDFB]"
                      : "border-slate-200/80 bg-brand-ice"
                  )}
                >
                  <span className="text-[11px] font-medium uppercase tracking-wider text-brand-tealAccessible">
                    Decision Guidance
                  </span>
                  <p className="mt-1 text-xs font-medium leading-relaxed text-brand-midnight">
                    {currentState.recommendation}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
