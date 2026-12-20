"use client";

import * as React from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  GitBranch,
  MapPin,
  PlayCircle,
  ShieldCheck,
  TrainFront,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  HERO_CORRIDOR_DEMO,
  HERO_STATION_SPOTS,
  type HeroStationSpot,
} from "@/data/demo/digital-twin";
import { SITE_CONFIG } from "@/config/site";
import { cn } from "@/lib/utils";

export function HeroSection() {
  const [mode, setMode] = React.useState<"normal" | "disrupted">("disrupted");
  const [focusedSpotId, setFocusedSpotId] = React.useState<
    HeroStationSpot["id"] | null
  >(null);
  const prefersReducedMotion = useReducedMotion();

  const isDisrupted = mode === "disrupted";
  const currentState = isDisrupted
    ? HERO_CORRIDOR_DEMO.disruptedState
    : HERO_CORRIDOR_DEMO.normalState;

  const activeSpot = React.useMemo(() => {
    if (!focusedSpotId || focusedSpotId === "fog") return null;
    return HERO_STATION_SPOTS.find((s) => s.id === focusedSpotId) ?? null;
  }, [focusedSpotId]);

  const isFogSelected = focusedSpotId === "fog";

  return (
    <section
      id="home"
      className="relative overflow-hidden border-b border-slate-200/80 bg-gradient-to-b from-brand-ice via-white to-white pt-7 pb-12 sm:pt-10 sm:pb-16 lg:pt-10 lg:pb-14 xl:pt-12 xl:pb-18"
    >
      {/* Subtle geographical grid wash */}
      <div
        className="pointer-events-none absolute inset-0 bg-subtle-grid [mask-image:radial-gradient(ellipse_at_top,black_45%,transparent_85%)]"
        aria-hidden="true"
      />

      <div className="container relative">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-9 xl:gap-12">
          {/* Left Column: Product Identity & Core Value Proposition */}
          <div className="lg:col-span-5 xl:col-span-5 space-y-5 sm:space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 shadow-subtle">
              <span
                className="h-2 w-2 rounded-full bg-brand-teal"
                aria-hidden="true"
              />
              <span className="text-xs font-semibold tracking-wide text-brand-midnight">
                {SITE_CONFIG.identityLabel}
              </span>
            </div>

            <div className="space-y-3.5">
              <h1 className="text-[2.25rem] font-semibold tracking-tight text-brand-midnight leading-[1.08] sm:text-5xl lg:text-[3.05rem] xl:text-[3.45rem]">
                <span className="block">Plans Change.</span>
                <span className="mt-1 block text-brand-royal">
                  Journeys Continue.
                </span>
              </h1>

              <p className="max-w-lg text-base leading-relaxed text-brand-slate sm:text-[1.0625rem]">
                {SITE_CONFIG.description}
              </p>
            </div>

            {/* Primary & Secondary CTAs */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center pt-0.5">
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

            {/* Secondary Tagline & Human-Friendly Capabilities Strip */}
            <div className="border-t border-slate-200/90 pt-5 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-[0.11em] text-brand-tealAccessible">
                {SITE_CONFIG.secondaryTagline}
              </p>
              <div className="grid grid-cols-1 gap-2 text-xs font-medium text-brand-slate sm:grid-cols-3">
                <div className="flex items-center gap-2">
                  <GitBranch className="h-4 w-4 text-brand-royal shrink-0" />
                  <span>Connected travel routes</span>
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-brand-royal shrink-0" />
                  <span>Winter delay alerts</span>
                </div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-brand-royal shrink-0" />
                  <span>Alternative connections</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Interactive Transportation Visualization */}
          <div className="lg:col-span-7 xl:col-span-7">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-elevated sm:p-5">
              {/* Top Control Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-brand-midnight sm:text-sm">
                      {HERO_CORRIDOR_DEMO.routeLabel}
                    </span>
                    <Badge variant="demo">{HERO_CORRIDOR_DEMO.badge}</Badge>
                  </div>
                  <p className="text-xs text-brand-slate">
                    Hover or tap any station • Switch between on-time and winter fog delay
                  </p>
                </div>

                {/* Interactive Scenario Switcher */}
                <div
                  role="group"
                  aria-label="Journey Status Preview"
                  className="inline-flex rounded-xl border border-slate-200 bg-brand-ice p-1"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setMode("normal");
                      if (focusedSpotId === "fog") setFocusedSpotId(null);
                    }}
                    aria-pressed={!isDisrupted}
                    className={cn(
                      "rounded-lg px-3 py-1.5 text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-royal",
                      !isDisrupted
                        ? "bg-white text-brand-midnight shadow-subtle"
                        : "text-brand-slate hover:text-brand-ink"
                    )}
                  >
                    On time
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("disrupted")}
                    aria-pressed={isDisrupted}
                    className={cn(
                      "rounded-lg px-3 py-1.5 text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-royal",
                      isDisrupted
                        ? "bg-brand-midnight text-white shadow-subtle"
                        : "text-brand-slate hover:text-brand-ink"
                    )}
                  >
                    Fog delay (+55m)
                  </button>
                </div>
              </div>

              {/* Stylized SVG Geographical & Connected Transit Map */}
              <div className="mt-3.5 rounded-xl border border-slate-200/80 bg-[#081B33] p-3.5 text-white sm:p-4">
                {/* Map Header & Route Legend */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
                    <span className="inline-flex items-center gap-1.5 font-medium text-white">
                      <TrainFront className="h-3.5 w-3.5 text-brand-teal" />
                      <span>Sample Trains 12124 → 12951</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className={cn(
                          "h-0.5 w-3.5 rounded-full",
                          isDisrupted ? "bg-slate-400" : "bg-[#3B82F6]"
                        )}
                      />
                      <span>Original route</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-0.5 w-3.5 rounded-full bg-[#00B8A9]" />
                      <span>Alternative connection</span>
                    </span>
                  </div>

                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium tabular-nums transition-colors",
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
                  viewBox="0 0 540 228"
                  fill="none"
                  role="img"
                  aria-label="Interactive journey map from Pune through Kalyan and Mumbai to New Delhi showing train movement and alternative connecting cab route"
                  className="block w-full h-auto select-none"
                >
                  <defs>
                    <linearGradient
                      id="seaCoastGrad"
                      x1="0"
                      y1="0"
                      x2="1"
                      y2="0"
                    >
                      <stop offset="0%" stopColor="#0D2B4E" stopOpacity="0.65" />
                      <stop offset="100%" stopColor="#081B33" stopOpacity="0" />
                    </linearGradient>
                    <radialGradient id="fogZoneGlow" cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.24" />
                      <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
                    </radialGradient>
                  </defs>

                  {/* Subtle Geographical Coastline (Western India / Arabian Sea) & Topographic Contours */}
                  <path
                    d="M 0 95 C 48 105, 88 128, 128 162 C 155 184, 198 205, 225 228 L 0 228 Z"
                    fill="url(#seaCoastGrad)"
                  />
                  <path
                    d="M 0 95 C 48 105, 88 128, 128 162 C 155 184, 198 205, 225 228"
                    stroke="#17375E"
                    strokeWidth="1.2"
                    strokeDasharray="3 4"
                  />
                  {/* Sahyadri / Western Ghats topographic elevation arcs */}
                  <path
                    d="M 96 142 Q 124 128, 148 148"
                    stroke="#163256"
                    strokeWidth="1.2"
                    strokeLinecap="round"
                  />
                  <path
                    d="M 104 152 Q 128 139, 152 156"
                    stroke="#163256"
                    strokeWidth="1.2"
                    strokeLinecap="round"
                  />
                  {/* Northern plains river & coordinate grid lines */}
                  <path
                    d="M 385 26 Q 438 48, 512 36"
                    stroke="#132D4D"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                  />
                  <line
                    x1="18"
                    y1="56"
                    x2="522"
                    y2="56"
                    stroke="#132D4D"
                    strokeDasharray="3 6"
                  />
                  <line
                    x1="18"
                    y1="148"
                    x2="522"
                    y2="148"
                    stroke="#132D4D"
                    strokeDasharray="3 6"
                  />
                  <text
                    x="22"
                    y="216"
                    fill="#47678E"
                    fontSize="8.5"
                    fontWeight="600"
                    letterSpacing="0.08em"
                  >
                    WESTERN CORRIDOR • ILLUSTRATIVE MAP
                  </text>

                  {/* Winter Fog Zone Highlight along Ghat Section */}
                  {isDisrupted && (
                    <ellipse
                      cx="124"
                      cy="166"
                      rx="46"
                      ry="26"
                      fill="url(#fogZoneGlow)"
                    />
                  )}

                  {/* Leg 1 Base Rail Path: Pune (56,174) -> Kalyan (186,158) */}
                  <path
                    d="M 56 174 Q 122 172, 186 158"
                    stroke="#3B82F6"
                    strokeWidth="3.6"
                    strokeLinecap="round"
                  />

                  {/* Original Planned Mumbai Terminal Route: Kalyan (186,158) -> Mumbai (264,192) -> Vasai (336,124) */}
                  <motion.path
                    d="M 186 158 Q 225 192, 264 192 Q 304 192, 336 124"
                    stroke={isDisrupted ? "#64748B" : "#3B82F6"}
                    strokeWidth={isDisrupted ? "2.2" : "3.6"}
                    strokeDasharray={isDisrupted ? "5 5" : "0 0"}
                    strokeLinecap="round"
                    initial={false}
                    animate={{ opacity: isDisrupted ? 0.65 : 1 }}
                    transition={{ duration: prefersReducedMotion ? 0 : 0.35 }}
                  />

                  {/* Alternative Connecting Cab Route: Kalyan (186,158) -> Vasai Road (336,124) */}
                  <motion.path
                    d="M 186 158 C 216 92, 286 90, 336 124"
                    stroke="#00B8A9"
                    strokeWidth={isDisrupted ? "4" : "1.6"}
                    strokeDasharray={isDisrupted ? undefined : "4 5"}
                    strokeLinecap="round"
                    initial={false}
                    animate={{
                      opacity: isDisrupted ? 1 : 0.28,
                      pathLength: isDisrupted ? 1 : 0.85,
                    }}
                    transition={{
                      duration: prefersReducedMotion ? 0 : 0.5,
                      ease: "easeOut",
                    }}
                  />

                  {/* Onward Trunk Rail Line: Vasai Road (336,124) -> New Delhi (484,48) */}
                  <motion.path
                    d="M 336 124 C 386 94, 434 68, 484 48"
                    stroke={isDisrupted ? "#00B8A9" : "#3B82F6"}
                    strokeWidth="3.6"
                    strokeLinecap="round"
                    initial={false}
                    animate={{ stroke: isDisrupted ? "#00B8A9" : "#3B82F6" }}
                    transition={{ duration: prefersReducedMotion ? 0 : 0.35 }}
                  />

                  {/* Interactive Fog Disruption Indicator on Lonavala/Ghat Section */}
                  {isDisrupted && (
                    <g
                      role="button"
                      tabIndex={0}
                      aria-label="Winter fog slowdown: 55 minute delay between Pune and Kalyan"
                      onMouseEnter={() => setFocusedSpotId("fog")}
                      onFocus={() => setFocusedSpotId("fog")}
                      onClick={() => setFocusedSpotId("fog")}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setFocusedSpotId("fog");
                        }
                      }}
                      className="cursor-pointer focus:outline-none"
                    >
                      <circle
                        cx="122"
                        cy="167"
                        r="13"
                        fill="#F59E0B"
                        fillOpacity="0.22"
                      />
                      <circle
                        cx="122"
                        cy="167"
                        r="7.5"
                        fill="#F59E0B"
                        stroke="#081B33"
                        strokeWidth="1.8"
                      />
                      <path
                        d="M122 163.5V167.5M122 170H122.01"
                        stroke="#081B33"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                      />
                    </g>
                  )}

                  {/* Missed Transfer Callout near Mumbai Central when Disrupted */}
                  {isDisrupted && (
                    <g
                      onMouseEnter={() => setFocusedSpotId("mumbai")}
                      onClick={() => setFocusedSpotId("mumbai")}
                      className="cursor-pointer"
                    >
                      <rect
                        x="194"
                        y="202"
                        width="148"
                        height="21"
                        rx="5.5"
                        fill="#2A1526"
                        stroke="#FB7185"
                        strokeOpacity="0.65"
                      />
                      <text
                        x="268"
                        y="215.5"
                        textAnchor="middle"
                        fill="#FECDD3"
                        fontSize="9.5"
                        fontWeight="600"
                      >
                        Mumbai transfer missed by 15m
                      </text>
                    </g>
                  )}

                  {/* Connecting Cab Badge on Bypass Arc when Disrupted */}
                  {isDisrupted && (
                    <g
                      onMouseEnter={() => setFocusedSpotId("kalyan")}
                      onClick={() => setFocusedSpotId("kalyan")}
                      className="cursor-pointer"
                    >
                      <rect
                        x="184"
                        y="64"
                        width="154"
                        height="24"
                        rx="6"
                        fill="#063B3A"
                        stroke="#00B8A9"
                        strokeWidth="1.1"
                      />
                      {/* Mini Cab Icon */}
                      <rect
                        x="192"
                        y="72"
                        width="11"
                        height="7"
                        rx="2"
                        fill="#5CE6DA"
                      />
                      <circle cx="194.5" cy="80.5" r="1.4" fill="#FFFFFF" />
                      <circle cx="200.5" cy="80.5" r="1.4" fill="#FFFFFF" />
                      <text
                        x="268"
                        y="79.5"
                        textAnchor="middle"
                        fill="#5CE6DA"
                        fontSize="9.8"
                        fontWeight="600"
                      >
                        Connecting cab • 36 km • ₹640
                      </text>
                    </g>
                  )}

                  {/* Animated Train Icon Badge Moving Along Active Journey */}
                  {prefersReducedMotion ? (
                    <g transform="translate(388, 92)">
                      <rect
                        x="-11"
                        y="-9"
                        width="22"
                        height="18"
                        rx="5"
                        fill="#FFFFFF"
                        stroke={isDisrupted ? "#00B8A9" : "#3B82F6"}
                        strokeWidth="2"
                      />
                      <rect
                        x="-6"
                        y="-5"
                        width="12"
                        height="7"
                        rx="1.5"
                        fill="#081B33"
                      />
                      <circle cx="-3.5" cy="4.5" r="1.3" fill="#081B33" />
                      <circle cx="3.5" cy="4.5" r="1.3" fill="#081B33" />
                    </g>
                  ) : (
                    <motion.g
                      key={mode}
                      initial={{ x: 56, y: 174 }}
                      animate={
                        isDisrupted
                          ? {
                              x: [56, 186, 260, 336, 484],
                              y: [174, 158, 102, 124, 48],
                            }
                          : {
                              x: [56, 186, 264, 336, 484],
                              y: [174, 158, 192, 124, 48],
                            }
                      }
                      transition={{
                        duration: 6.4,
                        repeat: Infinity,
                        ease: "easeInOut",
                      }}
                    >
                      <rect
                        x="-10"
                        y="-8.5"
                        width="20"
                        height="17"
                        rx="4.5"
                        fill="#FFFFFF"
                        stroke={isDisrupted ? "#00B8A9" : "#3B82F6"}
                        strokeWidth="2.2"
                      />
                      <rect
                        x="-5.5"
                        y="-4.5"
                        width="11"
                        height="6.5"
                        rx="1.5"
                        fill="#081B33"
                      />
                      <circle cx="-3.2" cy="4.2" r="1.2" fill="#081B33" />
                      <circle cx="3.2" cy="4.2" r="1.2" fill="#081B33" />
                    </motion.g>
                  )}

                  {/* Interactive Station Nodes */}
                  {HERO_STATION_SPOTS.map((spot) => {
                    const isSelected = focusedSpotId === spot.id;
                    const isBypassedMumbai =
                      isDisrupted && spot.id === "mumbai";
                    const isSwitchHub =
                      isDisrupted &&
                      (spot.id === "kalyan" || spot.id === "vasai");

                    const labelY =
                      spot.id === "delhi"
                        ? spot.y - 16
                        : spot.id === "kalyan"
                        ? spot.y - 14
                        : spot.id === "vasai"
                        ? spot.y + 20
                        : spot.y + 19;

                    return (
                      <g
                        key={spot.id}
                        role="button"
                        tabIndex={0}
                        aria-label={`${spot.name} (${spot.code}): ${
                          isDisrupted ? spot.disruptedTime : spot.normalTime
                        }`}
                        onMouseEnter={() => setFocusedSpotId(spot.id)}
                        onFocus={() => setFocusedSpotId(spot.id)}
                        onClick={() => setFocusedSpotId(spot.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setFocusedSpotId(spot.id);
                          }
                        }}
                        opacity={isBypassedMumbai ? 0.62 : 1}
                        className="cursor-pointer focus:outline-none"
                      >
                        {/* Hit Target & Hover Halo */}
                        <circle
                          cx={spot.x}
                          cy={spot.y}
                          r={isSelected ? 13 : 11}
                          fill={isSelected ? "#00B8A9" : "transparent"}
                          fillOpacity={isSelected ? 0.25 : 0}
                        />
                        <circle
                          cx={spot.x}
                          cy={spot.y}
                          r={spot.id === "delhi" ? 6.8 : 5.8}
                          fill={
                            spot.id === "delhi" || isSwitchHub
                              ? "#00B8A9"
                              : spot.id === "pune"
                              ? "#FFFFFF"
                              : "#081B33"
                          }
                          stroke={
                            isSelected
                              ? "#5CE6DA"
                              : isBypassedMumbai
                              ? "#94A3B8"
                              : "#FFFFFF"
                          }
                          strokeWidth="2.3"
                        />

                        {!(isDisrupted && spot.id === "mumbai") && (
                          <text
                            x={spot.x}
                            y={labelY}
                            textAnchor="middle"
                            fill="#F8FAFC"
                            fontSize="10.5"
                            fontWeight="600"
                          >
                            {spot.id === "pune"
                              ? "Pune"
                              : spot.id === "kalyan"
                              ? "Kalyan Jn"
                              : spot.id === "mumbai"
                              ? "Mumbai (20m walk)"
                              : spot.id === "vasai"
                              ? "Vasai Rd"
                              : "New Delhi"}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>

                {/* Live Station / Disruption Hover Inspector Bar */}
                <div className="mt-2.5 rounded-lg border border-white/10 bg-white/[0.05] px-3 py-2 text-xs">
                  <AnimatePresence mode="wait" initial={false}>
                    {isFogSelected ? (
                      <motion.div
                        key="fog-detail"
                        initial={prefersReducedMotion ? false : { opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.15 }}
                        className="flex flex-wrap items-center justify-between gap-2"
                      >
                        <span className="font-semibold text-amber-300">
                          Lonavala Ghat Fog Slowdown (+55 mins)
                        </span>
                        <span className="text-slate-300">
                          Low morning visibility reduces train speed, cutting your 40m Mumbai cushion short by 15 mins.
                        </span>
                      </motion.div>
                    ) : activeSpot ? (
                      <motion.div
                        key={`${activeSpot.id}-${mode}`}
                        initial={prefersReducedMotion ? false : { opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.15 }}
                        className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                      >
                        <span className="inline-flex items-center gap-1.5 font-semibold text-white shrink-0">
                          <MapPin className="h-3.5 w-3.5 text-[#5CE6DA]" />
                          {activeSpot.name} ({activeSpot.code}) •{" "}
                          <span className="text-[#5CE6DA] tabular-nums">
                            {isDisrupted
                              ? activeSpot.disruptedTime
                              : activeSpot.normalTime}
                          </span>
                        </span>
                        <span className="text-slate-300">
                          {isDisrupted
                            ? activeSpot.disruptedDetail
                            : activeSpot.normalDetail}
                        </span>
                      </motion.div>
                    ) : (
                      <motion.div
                        key={`default-${mode}`}
                        initial={prefersReducedMotion ? false : { opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.15 }}
                        className="flex flex-wrap items-center justify-between gap-2 text-slate-300"
                      >
                        <span>
                          <strong className="text-white">Transfer summary:</strong>{" "}
                          {isDisrupted
                            ? "48m connecting cab from Kalyan reaches Vasai Road 32m before departure."
                            : "20m platform walk in Mumbai with 40m extra breathing room."}
                        </span>
                        <span className="text-[11px] text-[#5CE6DA]">
                          Select any station dot for details
                        </span>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              {/* Arrival & Recommended Next Step Readout Footer */}
              <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200/80 bg-brand-ice p-3.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-brand-slate">
                    Expected Arrival in New Delhi
                  </span>
                  <p className="mt-0.5 text-base font-semibold text-brand-midnight tabular-nums">
                    {currentState.etaLabel}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-brand-slate">
                    {currentState.activeSummary}
                  </p>
                </div>

                <div
                  className={cn(
                    "rounded-xl border p-3.5 transition-colors",
                    isDisrupted
                      ? "border-brand-tealAccessible/30 bg-[#F0FDFB]"
                      : "border-slate-200/80 bg-brand-ice"
                  )}
                >
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-brand-tealAccessible">
                    Recommended Next Step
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
