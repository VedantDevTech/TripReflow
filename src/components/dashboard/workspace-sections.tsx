"use client";

import * as React from "react";
import {
  Activity,
  Bell,
  Check,
  FileText,
  Info,
  MessageSquareWarning,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ExpensesWorkspace } from "@/components/dashboard/expenses-workspace";
import { GuestScenariosPanel } from "@/components/dashboard/guest-scenarios-panel";
import { LiveJourneyView } from "@/components/dashboard/live-journey-view";
import { MyJourneysWorkspace } from "@/components/dashboard/my-journeys-workspace";
import { PlanJourneyWorkspace } from "@/components/dashboard/plan-journey-workspace";
import { RecoveryCenterView } from "@/components/dashboard/recovery-center-view";
import { WeatherIntelligenceView } from "@/components/dashboard/weather-intelligence-view";
import { JourneyGeoMap } from "@/components/maps/journey-geo-map";
import type {
  MapRouteSegment,
  MapStationMarker,
} from "@/components/maps/map-types";
import { findStationWithCoordinates } from "@/data/demo/stations";
import { MULTIMODAL_COMPARISON_OPTIONS } from "@/data/demo/multimodal";
import { accountApiFetch } from "@/lib/account/client";
import type { WorkspaceSectionId } from "@/config/dashboard-nav";
import type {
  FavouriteDestinationRecord,
  RecentSearchRecord,
  SavedJourneyRecord,
  TravelExpenseRecord,
  TravellerNotificationRecord,
} from "@/types/account";
import { cn, formatDurationMinutes, formatINR } from "@/lib/utils";

export interface WorkspaceSectionRendererProps {
  section: Exclude<WorkspaceSectionId, "dashboard" | "settings">;
  mode: "authenticated" | "guest";
  journeys: SavedJourneyRecord[];
  expenses: TravelExpenseRecord[];
  notifications: TravellerNotificationRecord[];
  favourites?: FavouriteDestinationRecord[];
  recentSearches?: RecentSearchRecord[];
  defaultBudgetINR?: number;
  onMarkAllNotificationsRead?: () => void;
  onNavigateSection?: (section: WorkspaceSectionId) => void;
}

export function WorkspaceSectionRenderer({
  section,
  mode,
  journeys,
  expenses,
  notifications,
  favourites = [],
  recentSearches = [],
  defaultBudgetINR,
  onMarkAllNotificationsRead,
  onNavigateSection,
}: WorkspaceSectionRendererProps) {
  switch (section) {
    case "plan":
      return (
        <PlanJourneyWorkspace
          mode={mode}
          initialFavourites={favourites}
          initialRecentSearches={recentSearches}
          defaultBudgetINR={defaultBudgetINR}
        />
      );
    case "mission-planner":
      return <GuestScenariosPanel defaultScenario="scenario-b" />;
    case "routes":
      return <RouteExplorerWorkspace />;
    case "live-journey":
      return (
        <LiveJourneyView
          mode={mode}
          journeys={journeys}
          onNavigateSection={onNavigateSection}
        />
      );
    case "weather":
      return <WeatherIntelligenceView />;
    case "recovery":
      return <RecoveryCenterView />;
    case "simulator":
      return <GuestScenariosPanel defaultScenario="scenario-a" />;
    case "assistant":
      return <AiCopilotWorkspace />;
    case "journeys":
      return (
        <MyJourneysWorkspace
          mode={mode}
          initialJourneys={journeys}
          onNavigateSection={onNavigateSection}
        />
      );
    case "documents":
      return <DocumentsPreviewWorkspace />;
    case "expenses":
      return (
        <ExpensesWorkspace
          mode={mode}
          initialExpenses={expenses}
          journeys={journeys}
          defaultBudgetINR={defaultBudgetINR}
        />
      );
    case "groups":
      return <GroupsWorkspace />;
    case "community":
      return <CommunityReportsWorkspace />;
    case "notifications":
      return (
        <NotificationsWorkspace
          mode={mode}
          initialNotifications={notifications}
          onMarkAllReadGuest={onMarkAllNotificationsRead}
        />
      );
    case "help":
      return <HelpSupportWorkspace />;
  }
}

/* ============================================================
   ROUTE EXPLORER WORKSPACE
   ============================================================ */
function RouteExplorerWorkspace() {
  const [sortBy, setSortBy] = React.useState<"cost" | "duration" | "buffer">(
    "cost"
  );
  const [selectedId, setSelectedId] = React.useState<string>("mm-train-train");

  const sorted = React.useMemo(() => {
    return [...MULTIMODAL_COMPARISON_OPTIONS].sort((a, b) => {
      if (sortBy === "cost") return a.doorToDoorCostINR - b.doorToDoorCostINR;
      if (sortBy === "duration")
        return a.totalDurationMinutes - b.totalDurationMinutes;
      return b.transferMarginMinutes - a.transferMarginMinutes;
    });
  }, [sortBy]);

  const mapData = React.useMemo(() => {
    const selectedOption =
      MULTIMODAL_COMPARISON_OPTIONS.find((o) => o.id === selectedId) ??
      MULTIMODAL_COMPARISON_OPTIONS[0]!;

    const hubCodesByCombination: Record<string, string[]> = {
      "mm-train-train": ["PUNE", "KYN", "BSR", "NDLS"],
      "mm-bus-train": ["WKD", "MMCT", "ST", "NDLS"],
      "mm-train-flight": ["PUNE", "TNA", "BOM", "DEL"],
      "mm-bus-bus": ["SWGT", "ST", "ADI", "NDLS"],
      "mm-train-train-bus": ["PUNE", "TNA", "BRC", "NDLS"],
      "mm-cab-flight-cab": ["PNQ", "DEL", "NDLS"],
    };

    const codes = hubCodesByCombination[selectedOption.id] ?? [
      "PUNE",
      "MMCT",
      "NDLS",
    ];
    const hubs = codes
      .map((c) => findStationWithCoordinates(c))
      .filter((h): h is NonNullable<typeof h> =>
        Boolean(h && h.latitude !== undefined && h.longitude !== undefined)
      );

    const markers: MapStationMarker[] = hubs.map((h, idx) => ({
      id: `re-mk-${h.id}`,
      name: h.name,
      code: h.code,
      latitude: h.latitude!,
      longitude: h.longitude!,
      role:
        idx === 0
          ? "origin"
          : idx === hubs.length - 1
            ? "destination"
            : "interchange",
      category: h.category,
      primaryMode:
        selectedOption.modes[Math.min(idx, selectedOption.modes.length - 1)],
      subtitle: `${selectedOption.combinationLabel} (${idx === 0 ? "Origin" : idx === hubs.length - 1 ? "Destination" : "Transfer Hub"})`,
    }));

    const segments: MapRouteSegment[] = [];
    for (let i = 0; i < hubs.length - 1; i += 1) {
      const fromHub = hubs[i]!;
      const toHub = hubs[i + 1]!;
      segments.push({
        id: `re-seg-${selectedOption.id}-${i}`,
        label: `${fromHub.name} → ${toHub.name} (Schematic)`,
        fromLat: fromHub.latitude!,
        fromLon: fromHub.longitude!,
        toLat: toHub.latitude!,
        toLon: toHub.longitude!,
        style: "selected_route",
        mode: selectedOption.modes[Math.min(i, selectedOption.modes.length - 1)],
        detail: `${selectedOption.combinationLabel} • Illustrative corridor arc`,
        curveOffset: 0.06,
      });
    }

    return { markers, segments };
  }, [selectedId]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Multimodal Route Explorer
          </h1>
          <p className="text-sm text-muted-foreground">
            Compare 6 connected mode combinations side-by-side with verified corridor hubs (Sample Pune → Delhi NCR fares).
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-border bg-card p-1">
          {(
            [
              ["cost", "Lowest Cost"],
              ["duration", "Fastest"],
              ["buffer", "Widest Buffer"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSortBy(key)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                sortBy === key
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <JourneyGeoMap
        title="Pune → Western Hubs → Delhi NCR Multimodal Network"
        subtitle="Click any combination card below to inspect transfer structure"
        markers={mapData.markers}
        segments={mapData.segments}
        heightClassName="h-[320px]"
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {sorted.map((opt) => (
          <article
            key={opt.id}
            onClick={() => setSelectedId(opt.id)}
            className={cn(
              "cursor-pointer rounded-2xl border bg-card p-5 shadow-subtle space-y-3 transition-all",
              selectedId === opt.id
                ? "border-primary ring-2 ring-primary/20"
                : "border-border hover:border-primary/40"
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                  {opt.recommendedCategory}
                </span>
                <h2 className="mt-1.5 text-base font-semibold">
                  {opt.combinationLabel}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {opt.corridorSubtitle}
                </p>
              </div>
              <p className="font-mono text-lg font-semibold tabular-nums">
                {formatINR(opt.doorToDoorCostINR)}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 rounded-xl bg-secondary/50 p-3 text-xs">
              <div>
                <span className="block text-[11px] text-muted-foreground">
                  Duration
                </span>
                <strong className="tabular-nums">
                  {formatDurationMinutes(opt.totalDurationMinutes)}
                </strong>
              </div>
              <div>
                <span className="block text-[11px] text-muted-foreground">
                  Changes
                </span>
                <strong className="tabular-nums">{opt.changesCount}</strong>
              </div>
              <div>
                <span className="block text-[11px] text-muted-foreground">
                  Buffer
                </span>
                <strong className="tabular-nums">
                  {opt.transferMarginMinutes}m
                </strong>
              </div>
            </div>

            <p className="text-xs text-muted-foreground leading-relaxed">
              {opt.reliabilityNote}
            </p>
          </article>
        ))}
      </div>
    </div>
  );
}

/* ============================================================
   AI TRAVEL COPILOT PREVIEW WORKSPACE
   ============================================================ */
function AiCopilotWorkspace() {
  const [lang, setLang] = React.useState<"en" | "hi" | "mr">("en");

  const responses = {
    en: {
      prompt:
        "My Pune–Mumbai train is delayed by 55 minutes in Lonavala fog. Should I stay aboard till Mumbai Central?",
      reply:
        "No—staying until Mumbai Central reaches at 10:25 AM, missing the 20-minute transfer for your 10:30 AM New Delhi train by 15 minutes. Step off early at Kalyan Junction (09:37 AM) and take a 48-minute connecting cab (+₹640) to Vasai Road to catch the same New Delhi train at 11:20 AM.",
    },
    hi: {
      prompt:
        "मेरी पुणे–मुंबई ट्रेन लोनावला कोहरे में 55 मिनट लेट है। क्या मुझे मुंबई सेंट्रल तक ट्रेन में रहना चाहिए?",
      reply:
        "नहीं — मुंबई सेंट्रल तक जाने पर आप सुबह 10:25 बजे पहुँचेंगे और 10:30 बजे की नई दिल्ली ट्रेन का 20-मिनट ट्रांसफर चूक जाएंगे। इसके बजाय कल्याण जंक्शन (09:37 AM) पर उतरें और वसई रोड तक 48-मिनट की कनेक्टिंग कैब (+₹640) लेकर 11:20 AM पर अपनी वही दिल्ली ट्रेन पकड़ें।",
    },
    mr: {
      prompt:
        "माझी पुणे–मुंबई एक्सप्रेस लोणावळ्याच्या धुक्यामुळे ५५ मिनिटे उशिराने धावत आहे. मी मुंबई सेंट्रलपर्यंतच राहू का?",
      reply:
        "नाही — मुंबई सेंट्रलला १०:२५ वाजता पोहोचल्यास १०:३० च्या नवी दिल्ली ट्रेनसाठी लागणारा २० मिनिटांचा प्लॅटफॉर्म बदल १५ मिनिटांनी हुकेल. त्याऐवजी कल्याण जंक्शनला (सकाळी ०९:३७) उतरा आणि वसई रोडपर्यंत कनेक्टिंग कॅबने (+₹६४०) जाऊन ११:२० वाजता तीच दिल्ली ट्रेन पकडा.",
    },
  }[lang];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">
              Travel Copilot
            </h1>
            <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
              Scripted Preview • Live AI Pending
            </span>
          </div>
          <p className="text-sm text-muted-foreground">
            Multilingual guidance in English, Hindi, and Marathi grounded in TripReflow&apos;s deterministic transfer engine.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-border bg-card p-1">
          {(
            [
              ["en", "English"],
              ["hi", "हिन्दी"],
              ["mr", "मराठी"],
            ] as const
          ).map(([code, label]) => (
            <button
              key={code}
              type="button"
              onClick={() => setLang(code)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-semibold",
                lang === code
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground"
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-6 shadow-subtle space-y-4">
        <div className="rounded-xl bg-secondary/70 p-4 text-sm">
          <p className="text-[11px] font-semibold uppercase text-muted-foreground mb-1">
            Traveller Question (Sample)
          </p>
          <p>{responses.prompt}</p>
        </div>

        <div className="rounded-xl border border-primary/25 bg-primary/5 p-4 text-sm leading-relaxed">
          <p className="text-[11px] font-semibold uppercase text-primary mb-1">
            TripReflow Copilot Preview
          </p>
          <p>{responses.reply}</p>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   TRAVEL DOCUMENTS WORKSPACE (HONEST PREVIEW)
   ============================================================ */
function DocumentsPreviewWorkspace() {
  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">
            Travel Documents
          </h1>
          <span className="rounded-md bg-secondary px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
            Planned — S3 Import Coming Soon
          </span>
        </div>
        <p className="text-sm text-muted-foreground">
          Upload rail, flight, and bus PDFs to automatically populate multi-leg schedules and refund rules.
        </p>
      </div>

      <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center space-y-3">
        <FileText className="h-8 w-8 text-primary mx-auto" />
        <h2 className="text-base font-semibold">
          Encrypted Document Import Coming Next
        </h2>
        <p className="text-xs text-muted-foreground max-w-lg mx-auto leading-relaxed">
          Automatic PDF/SMS ticket parsing requires encrypted cloud document storage (Amazon S3) and extraction permissions. Until enabled, enter departure stations and times directly in Plan Journey or the What-If Simulator.
        </p>
      </div>
    </div>
  );
}

/* ============================================================
   FAMILY & GROUPS WORKSPACE
   ============================================================ */
function GroupsWorkspace() {
  const [groupSize, setGroupSize] = React.useState(4);
  const cabsNeeded = Math.ceil(groupSize / 3);
  const sampleRailPerPerson = 685;
  const sampleCabPerVehicle = 640;
  const totalGroup =
    groupSize * sampleRailPerPerson + cabsNeeded * sampleCabPerVehicle;

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">
            Family &amp; Groups
          </h1>
          <span className="rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            Group Fare Calculator Active
          </span>
        </div>
        <p className="text-sm text-muted-foreground">
          TripReflow prices per-seat tickets separately from shared 3-passenger autos and 4-passenger cabs.
        </p>
      </div>

      <div className="rounded-2xl border border-border bg-card p-6 shadow-subtle space-y-4">
        <div className="flex items-center justify-between text-xs">
          <label htmlFor="grp-size" className="font-semibold">
            Travellers in group
          </label>
          <span className="font-mono font-semibold text-primary">
            {groupSize} travellers ({cabsNeeded} connecting cab{cabsNeeded > 1 ? "s" : ""})
          </span>
        </div>
        <input
          id="grp-size"
          type="range"
          min={1}
          max={9}
          value={groupSize}
          onChange={(e) => setGroupSize(Number(e.target.value))}
          className="w-full accent-brand-royal"
        />

        <div className="rounded-xl bg-secondary/50 p-4 text-xs flex items-center justify-between">
          <span>
            Sample group recovery cost ({groupSize} rail seats + {cabsNeeded} shared cab bridge)
          </span>
          <strong className="font-mono text-base tabular-nums">
            {formatINR(totalGroup)}
          </strong>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   COMMUNITY REPORTS WORKSPACE
   ============================================================ */
function CommunityReportsWorkspace() {
  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">
            Community Reports
          </h1>
          <span className="rounded-md bg-secondary px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
            Preview — Verified Feed Planned
          </span>
        </div>
        <p className="text-sm text-muted-foreground">
          Station platform congestion, escalator outages, and fog observations from fellow travellers.
        </p>
      </div>

      <div className="rounded-2xl border border-border bg-card p-6 shadow-subtle space-y-3 text-xs">
        <div className="flex items-center gap-2 text-muted-foreground">
          <MessageSquareWarning className="h-4 w-4 text-primary" />
          <span>
            Live crowd submission activates after moderation feeds are configured. Sample format:
          </span>
        </div>
        <div className="rounded-xl border border-border bg-background p-4 space-y-1">
          <p className="font-semibold">
            Kalyan Junction — East Foot-Overbridge Busy (Sample Preview)
          </p>
          <p className="text-muted-foreground">
            Allow +6 extra minutes when walking from Platform 4 to prepaid cab stand with check-in luggage.
          </p>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   NOTIFICATIONS WORKSPACE (DYNAMODB-BACKED MARK READ)
   ============================================================ */
function NotificationsWorkspace({
  mode,
  initialNotifications,
  onMarkAllReadGuest,
}: {
  mode: "authenticated" | "guest";
  initialNotifications: TravellerNotificationRecord[];
  onMarkAllReadGuest?: () => void;
}) {
  const [notifications, setNotifications] =
    React.useState<TravellerNotificationRecord[]>(initialNotifications);
  const [isBusy, setIsBusy] = React.useState(false);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const handleMarkSingleRead = async (n: TravellerNotificationRecord) => {
    if (n.isRead) return;
    if (mode === "authenticated") {
      await accountApiFetch("/api/account/notifications", {
        method: "PATCH",
        body: {
          action: "mark_read",
          notificationId: n.notificationId,
          createdAtISO: n.createdAtISO,
        },
      });
    }
    setNotifications((prev) =>
      prev.map((item) =>
        item.notificationId === n.notificationId
          ? { ...item, isRead: true }
          : item
      )
    );
  };

  const handleMarkAllRead = async () => {
    if (mode === "guest") {
      onMarkAllReadGuest?.();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      return;
    }
    setIsBusy(true);
    try {
      const res = await accountApiFetch("/api/account/notifications", {
        method: "PATCH",
        body: { action: "mark_all_read" },
      });
      if (res.ok) {
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      }
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Notifications
          </h1>
          <p className="text-sm text-muted-foreground">
            {mode === "guest"
              ? "Sample disruption, fog, and departure alerts in Guest Demo mode."
              : "Alerts for your upcoming connections, weather changes, and departure reminders."}
          </p>
        </div>
        {unreadCount > 0 && (
          <Button
            variant="outline"
            size="sm"
            disabled={isBusy}
            onClick={handleMarkAllRead}
          >
            <Check className="h-3.5 w-3.5" />
            Mark all read ({unreadCount})
          </Button>
        )}
      </div>

      {notifications.length > 0 ? (
        <ul className="space-y-3">
          {notifications.map((n) => (
            <li
              key={n.notificationId}
              className={cn(
                "rounded-2xl border p-4 text-xs space-y-1.5",
                !n.isRead
                  ? "border-primary/35 bg-card shadow-subtle"
                  : "border-border bg-card/70 opacity-80"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-sm">{n.title}</p>
                <div className="flex items-center gap-2">
                  {!n.isRead && (
                    <>
                      <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold text-primary">
                        New
                      </span>
                      <button
                        type="button"
                        onClick={() => handleMarkSingleRead(n)}
                        className="text-[11px] font-medium text-primary hover:underline"
                      >
                        Mark read
                      </button>
                    </>
                  )}
                </div>
              </div>
              <p className="text-muted-foreground leading-relaxed">
                {n.message}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center space-y-2">
          <Bell className="h-8 w-8 text-primary mx-auto" />
          <h2 className="text-base font-semibold">No notifications yet</h2>
          <p className="text-xs text-muted-foreground max-w-md mx-auto">
            Alerts appear here when an active journey&apos;s transfer window tightens or winter weather affects your route.
          </p>
        </div>
      )}
    </div>
  );
}

/* ============================================================
   HELP & SUPPORT WORKSPACE
   ============================================================ */
function HelpSupportWorkspace() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Help &amp; Support
        </h1>
        <p className="text-sm text-muted-foreground">
          How TripReflow calculates connection safety, what data is live vs. simulated, and privacy guarantees.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-5 space-y-2 text-xs leading-relaxed">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <Activity className="h-4 w-4 text-primary" />
            <span>How transfer risk &amp; decision cutoffs work</span>
          </div>
          <p className="text-muted-foreground">
            Remaining buffer equals your second train&apos;s updated departure minus your first train&apos;s updated arrival and required platform walking time. Each backup route calculates its own Last Safe Decision Window from departure time, connecting ride duration, booking cutoff, and weather caution.
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 space-y-2 text-xs leading-relaxed">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <Info className="h-4 w-4 text-brand-teal" />
            <span>Data privacy &amp; honest boundaries</span>
          </div>
          <p className="text-muted-foreground">
            Your private account data is isolated per verified Cognito identity in Amazon DynamoDB and never mixed with Guest Demo sample data. Live weather uses Open-Meteo; sample train/bus/flight timetables are clearly labelled until operator feeds are connected.
          </p>
        </div>
      </div>
    </div>
  );
}
