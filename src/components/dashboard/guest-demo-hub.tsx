"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  LayoutDashboard,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { DashboardHome } from "@/components/dashboard/dashboard-home";
import { GuestScenariosPanel } from "@/components/dashboard/guest-scenarios-panel";
import { SettingsView } from "@/components/dashboard/settings-view";
import { WorkspaceSectionRenderer } from "@/components/dashboard/workspace-sections";
import type { WorkspaceSectionId } from "@/config/dashboard-nav";
import {
  GUEST_DEMO_SUB,
  getGuestDemoSnapshot,
} from "@/lib/db/demo-provider";
import { cn } from "@/lib/utils";

type DemoTopTab = "scenarios" | "dashboard-workspace";

export function GuestDemoHub() {
  const initialSnapshot = React.useMemo(
    () => getGuestDemoSnapshot(GUEST_DEMO_SUB),
    []
  );

  const [topTab, setTopTab] = React.useState<DemoTopTab>("scenarios");
  const [activeSection, setActiveSection] =
    React.useState<WorkspaceSectionId>("dashboard");
  const [profile, setProfile] = React.useState(initialSnapshot.profile);
  const [preferences, setPreferences] = React.useState(
    initialSnapshot.preferences
  );
  const [journeys, setJourneys] = React.useState(initialSnapshot.journeys);
  const [notifications, setNotifications] = React.useState(
    initialSnapshot.notifications
  );
  const [expenses, setExpenses] = React.useState(initialSnapshot.expenses);
  const [history, setHistory] = React.useState(initialSnapshot.history);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const handleSelectSidebarSection = (section: WorkspaceSectionId) => {
    setActiveSection(section);
    if (section === "simulator" || section === "mission-planner") {
      setTopTab("scenarios");
    } else {
      setTopTab("dashboard-workspace");
    }
  };

  const handleResetDemo = () => {
    const fresh = getGuestDemoSnapshot(GUEST_DEMO_SUB);
    setProfile(fresh.profile);
    setPreferences(fresh.preferences);
    setJourneys(fresh.journeys);
    setNotifications(fresh.notifications);
    setExpenses(fresh.expenses);
    setHistory(fresh.history);
  };

  const handleRecoverySelected = (title: string, extraCostINR: number) => {
    setJourneys((prev) =>
      prev.map((j) =>
        j.journeyId === "demo-fog-pune-delhi"
          ? {
              ...j,
              riskStatus: "safe",
              remainingTransferBufferMinutes: 32,
              estimatedTotalExpenseINR: 3035 + extraCostINR,
            }
          : j
      )
    );
    setHistory((prev) => [
      {
        ownerSub: GUEST_DEMO_SUB,
        eventId: `hist-live-${Date.now()}`,
        journeyId: "demo-fog-pune-delhi",
        eventType: "alternative_selected",
        title: `Selected recovery: ${title}`,
        detail: `Added +₹${extraCostINR} backup switch in Guest Demo.`,
        occurredAtISO: new Date().toISOString(),
      },
      ...prev,
    ]);
  };

  const handleMarkAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  return (
    <DashboardShell
      mode="guest"
      userDisplayName={profile.preferredName}
      userEmail={profile.email}
      homeCity={profile.homeCity}
      unreadNotificationsCount={unreadCount}
      activeGuestSection={
        topTab === "scenarios" ? "simulator" : activeSection
      }
      onSelectGuestSection={handleSelectSidebarSection}
      headerBanner={
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-teal/15 px-2.5 py-0.5 font-semibold text-brand-tealAccessible dark:text-brand-teal">
              <Sparkles className="h-3 w-3" />
              Interactive Guest Demo (No Registration Needed)
            </span>
            <span className="text-muted-foreground">
              Sample journeys isolated from real user accounts.
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-border bg-card p-0.5">
              <button
                type="button"
                onClick={() => setTopTab("scenarios")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors",
                  topTab === "scenarios"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Demo Scenarios (A &amp; B)
              </button>
              <button
                type="button"
                onClick={() => {
                  setTopTab("dashboard-workspace");
                  setActiveSection("dashboard");
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors",
                  topTab === "dashboard-workspace"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <LayoutDashboard className="h-3.5 w-3.5" />
                Full SaaS Dashboard
              </button>
            </div>

            <button
              type="button"
              onClick={handleResetDemo}
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1 font-medium text-muted-foreground hover:text-foreground"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>

            <Link
              href="/"
              className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
            >
              <ArrowLeft className="h-3 w-3" />
              Home
            </Link>
          </div>
        </div>
      }
    >
      {topTab === "scenarios" ? (
        <GuestScenariosPanel
          defaultScenario={
            activeSection === "mission-planner" ? "scenario-b" : "scenario-a"
          }
          onRecoverySelected={handleRecoverySelected}
          onResetAll={handleResetDemo}
        />
      ) : activeSection === "dashboard" ? (
        <DashboardHome
          mode="guest"
          profile={profile}
          journeys={journeys}
          notifications={notifications}
          expenses={expenses}
          history={history}
          onNavigateSection={handleSelectSidebarSection}
        />
      ) : activeSection === "settings" ? (
        <SettingsView
          isGuestMode
          dynamoConfigured={false}
          initialProfile={profile}
          initialPreferences={preferences}
          onGuestUpdateProfile={setProfile}
          onGuestUpdatePreferences={setPreferences}
        />
      ) : (
        <WorkspaceSectionRenderer
          section={activeSection}
          mode="guest"
          journeys={journeys}
          expenses={expenses}
          notifications={notifications}
          onMarkAllNotificationsRead={handleMarkAllRead}
          onNavigateSection={handleSelectSidebarSection}
        />
      )}
    </DashboardShell>
  );
}
