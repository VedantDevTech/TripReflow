"use client";

import * as React from "react";
import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  Bell,
  CloudFog,
  Compass,
  FileText,
  GitCompare,
  LayoutDashboard,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FogSimulatorSection } from "@/components/landing/fog-simulator-section";
import { JourneySearchSection } from "@/components/landing/journey-search-section";
import { MultimodalComparisonSection } from "@/components/landing/multimodal-comparison-section";
import { MissionPlannerSection } from "@/components/landing/mission-planner-section";
import { DigitalTwinSection } from "@/components/landing/digital-twin-section";
import { DashboardPreviewSection } from "@/components/landing/dashboard-preview-section";
import { cn } from "@/lib/utils";

type DemoTabId =
  | "fog"
  | "search"
  | "comparison"
  | "mission"
  | "twin"
  | "dashboard";

const DEMO_TABS: {
  id: DemoTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "fog", label: "Delay Simulator", icon: CloudFog },
  { id: "search", label: "Route Finder", icon: Compass },
  { id: "comparison", label: "Compare Modes", icon: GitCompare },
  { id: "mission", label: "Smart Trip Plan", icon: Sparkles },
  { id: "twin", label: "Journey Tracker", icon: Activity },
  { id: "dashboard", label: "Traveller View", icon: LayoutDashboard },
];

const UPCOMING_TRAVELLER_TOOLS = [
  {
    title: "Saved Trips & Offline Access",
    description:
      "Keep connected itineraries and backup station instructions handy even in low-network rail stretches.",
    icon: Compass,
  },
  {
    title: "Ticket & PNR Organiser",
    description:
      "Keep train, flight, and bus bookings together in one place for effortless transfer tracking.",
    icon: FileText,
  },
  {
    title: "Family & Group Coordination",
    description:
      "Adjust platform walking times for seniors, children, or luggage and share live trip status links.",
    icon: Users,
  },
  {
    title: "Trip Budget & Refund Helper",
    description:
      "Track total door-to-door spending and get timely reminders when train delays qualify for refunds.",
    icon: Wallet,
  },
  {
    title: "Timely Delay Alerts",
    description:
      "Receive calm, low-noise alerts only when a delay puts your upcoming transfer at risk.",
    icon: Bell,
  },
  {
    title: "Winter Fog Outlook",
    description:
      "Check morning visibility along northern and ghat rail routes before you leave home.",
    icon: CloudFog,
  },
] as const;

export function DemoWorkspaceClient() {
  const [activeTab, setActiveTab] = React.useState<DemoTabId>("fog");

  return (
    <div className="min-h-screen bg-brand-ice">
      {/* Guest Demo Top Banner */}
      <div className="border-b border-slate-200 bg-brand-midnight text-white">
        <div className="container flex flex-wrap items-center justify-between gap-3 py-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              asChild
              className="border-white/20 bg-white/5 text-white hover:bg-white/10 hover:text-white"
            >
              <Link href="/">
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Homepage
              </Link>
            </Button>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-sm font-semibold sm:text-base">
                  TripReflow Interactive Guest Demo
                </h1>
                <Badge variant="teal">No Sign-In Needed</Badge>
              </div>
              <p className="text-xs text-slate-300">
                Try our delay simulator, connected route finder, and sample trip previews right away.
              </p>
            </div>
          </div>

          <Button
            size="sm"
            asChild
            className="bg-brand-royal text-white hover:bg-brand-royalDark"
          >
            <Link href="/login">Sign In</Link>
          </Button>
        </div>

        {/* Interactive Feature Tabs */}
        <div className="border-t border-white/10 bg-[#0B2240]">
          <div
            role="tablist"
            aria-label="Interactive Demo Tools"
            className="container flex gap-1.5 overflow-x-auto py-2.5"
          >
            {DEMO_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal",
                    active
                      ? "bg-brand-royal text-white shadow-subtle"
                      : "text-slate-300 hover:bg-white/5 hover:text-white"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Selected Tool Viewport */}
      <div>
        {activeTab === "fog" && <FogSimulatorSection />}
        {activeTab === "search" && <JourneySearchSection />}
        {activeTab === "comparison" && <MultimodalComparisonSection />}
        {activeTab === "mission" && <MissionPlannerSection />}
        {activeTab === "twin" && <DigitalTwinSection />}
        {activeTab === "dashboard" && <DashboardPreviewSection />}
      </div>

      {/* Traveller-Friendly Upcoming Capabilities Section */}
      <section className="py-14 sm:py-16 border-t border-slate-200 bg-white">
        <div className="container space-y-6">
          <div className="max-w-2xl space-y-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-brand-tealAccessible">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-teal" />
              Coming Next
            </span>
            <h2 className="text-xl font-semibold text-brand-midnight sm:text-2xl">
              More traveller tools arriving with personal accounts
            </h2>
            <p className="text-sm leading-relaxed text-brand-slate">
              When account sign-in and live operator feeds launch, you&apos;ll be able to save journeys, track live tickets, and share real-time updates with family.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {UPCOMING_TRAVELLER_TOOLS.map((tool) => {
              const Icon = tool.icon;
              return (
                <div
                  key={tool.title}
                  className="rounded-2xl border border-slate-200/90 bg-brand-ice/60 p-5 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-brand-royal">
                      <Icon className="h-4 w-4" />
                    </div>
                    <Badge variant="outline">Coming Soon</Badge>
                  </div>
                  <h3 className="text-sm font-semibold text-brand-midnight">
                    {tool.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-brand-slate">
                    {tool.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
