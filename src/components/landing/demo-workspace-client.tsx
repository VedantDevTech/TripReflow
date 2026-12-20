"use client";

import * as React from "react";
import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  CloudFog,
  Compass,
  GitCompare,
  LayoutDashboard,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FogSimulatorSection } from "@/components/landing/fog-simulator-section";
import { JourneySearchSection } from "@/components/landing/journey-search-section";
import { MultimodalComparisonSection } from "@/components/landing/multimodal-comparison-section";
import { MissionPlannerSection } from "@/components/landing/mission-planner-section";
import { DigitalTwinSection } from "@/components/landing/digital-twin-section";
import { DashboardPreviewSection } from "@/components/landing/dashboard-preview-section";
import { PLATFORM_ROUTE_REGISTRY } from "@/config/navigation";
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
  { id: "fog", label: "Fog Mode Simulator", icon: CloudFog },
  { id: "search", label: "Connected Search", icon: Compass },
  { id: "comparison", label: "Multimodal Matrix", icon: GitCompare },
  { id: "mission", label: "AI Mission Preview", icon: Sparkles },
  { id: "twin", label: "Journey Digital Twin", icon: Activity },
  { id: "dashboard", label: "Command Dashboard", icon: LayoutDashboard },
];

export function DemoWorkspaceClient() {
  const [activeTab, setActiveTab] = React.useState<DemoTabId>("fog");

  const plannedRoutes = PLATFORM_ROUTE_REGISTRY.filter(
    (r) => r.phase !== "phase_1_active"
  );

  return (
    <div className="min-h-screen bg-brand-ice">
      {/* Guest Sandbox Top Banner */}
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
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-semibold sm:text-base">
                  TripReflow Interactive Guest Sandbox
                </h1>
                <Badge variant="teal">No Sign-In Required</Badge>
              </div>
              <p className="text-xs text-slate-300">
                Explore deterministic connection risk calculations and curated multimodal demonstrations.
              </p>
            </div>
          </div>

          <Button
            size="sm"
            asChild
            className="bg-brand-royal text-white hover:bg-brand-royalDark"
          >
            <Link href="/login">Account Sign In</Link>
          </Button>
        </div>

        {/* Interactive Module Switcher */}
        <div className="border-t border-white/10 bg-[#0B2240]">
          <div className="container flex gap-1.5 overflow-x-auto py-2.5">
            {DEMO_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal",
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

      {/* Selected Module Viewport */}
      <div>
        {activeTab === "fog" && <FogSimulatorSection />}
        {activeTab === "search" && <JourneySearchSection />}
        {activeTab === "comparison" && <MultimodalComparisonSection />}
        {activeTab === "mission" && <MissionPlannerSection />}
        {activeTab === "twin" && <DigitalTwinSection />}
        {activeTab === "dashboard" && <DashboardPreviewSection />}
      </div>

      {/* Architectural Route Registry Overview (Non-Link Planned Routes) */}
      <section className="py-12 border-t border-slate-200 bg-white">
        <div className="container space-y-5">
          <div className="max-w-2xl space-y-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-brand-tealAccessible">
              Scalable Application Architecture
            </span>
            <h2 className="text-xl font-semibold text-brand-midnight">
              Prepared Phase 2 & Phase 3 Workspace Modules
            </h2>
            <p className="text-xs leading-relaxed text-brand-slate">
              These authenticated workspace routes are preserved in TripReflow&apos;s domain and routing registry for upcoming AWS Cognito, DynamoDB, Open-Meteo, and Bedrock releases.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {plannedRoutes.map((route) => (
              <div
                key={route.path}
                className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-brand-ice/60 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-brand-midnight">
                    {route.title}
                  </p>
                  <p className="font-mono text-[11px] text-brand-slate">
                    {route.path}
                  </p>
                </div>
                <Badge variant="outline" className="shrink-0 text-[10px]">
                  {route.phase === "phase_2_planned" ? "Phase 2" : "Phase 3"}
                </Badge>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
