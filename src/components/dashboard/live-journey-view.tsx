"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  History,
  Radio,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { buildPuneMumbaiDelhiCorridorMap } from "@/components/maps/corridor-presets";
import { JourneyGeoMap } from "@/components/maps/journey-geo-map";
import { FlightTrackerPanel } from "@/components/dashboard/flight-tracker-panel";
import { DIGITAL_TWIN_SCENARIOS } from "@/data/demo/digital-twin";
import type { WorkspaceSectionId } from "@/config/dashboard-nav";
import type { SavedJourneyRecord } from "@/types/account";
import { cn, formatINR } from "@/lib/utils";

const NODE_TO_MARKER_ID: Record<string, string> = {
  "dt-n1": "mk-pune",
  "dt-n2": "mk-kalyan",
  "dt-n3": "mk-mmct",
  "dt-n4": "mk-ndls",
  "dt-d1": "mk-pune",
  "dt-d2": "mk-kalyan",
  "dt-d3": "mk-mmct",
  "dt-d4": "mk-vasai",
};

const MARKER_TO_NODE_MATCH: Record<string, string[]> = {
  "mk-pune": ["dt-n1", "dt-d1"],
  "mk-kalyan": ["dt-n2", "dt-d2"],
  "mk-mmct": ["dt-n3", "dt-d3"],
  "mk-vasai": ["dt-d4"],
  "mk-ndls": ["dt-n4", "dt-d4"],
};

export function LiveJourneyView({
  mode,
  journeys,
  onNavigateSection,
}: {
  mode: "authenticated" | "guest";
  journeys: SavedJourneyRecord[];
  onNavigateSection?: (section: WorkspaceSectionId) => void;
}) {
  const [scenarioState, setScenarioState] = React.useState<
    "normal" | "disrupted" | "recovered"
  >("disrupted");
  const [positionType, setPositionType] = React.useState<
    "scheduled" | "estimated" | "simulated_vehicle"
  >("estimated");
  const [selectedMarkerId, setSelectedMarkerId] = React.useState<string | null>(
    "mk-kalyan"
  );
  const [liveKalyanWeather, setLiveKalyanWeather] = React.useState<string>(
    "Fetching Open-Meteo interchange snapshot..."
  );

  React.useEffect(() => {
    const controller = new AbortController();
    fetch("/api/weather?lat=19.2354&lon=73.1305&name=Kalyan+Junction", {
      signal: controller.signal,
    })
      .then((r) => r.json())
      .then(
        (json: {
          ok?: boolean;
          forecast?: { current?: { temperatureC?: number | null; visibilityMeters?: number | null } };
          advisory?: { advisoryCategory?: string };
        }) => {
          const cur = json.forecast?.current;
          if (json.ok && cur) {
            const vis =
              cur.visibilityMeters !== null && cur.visibilityMeters !== undefined
                ? `${(cur.visibilityMeters / 1000).toFixed(1)} km vis`
                : "Vis N/A";
            setLiveKalyanWeather(
              `Live Kalyan Open-Meteo: ${cur.temperatureC ?? "--"}°C • ${vis} (${
                json.advisory?.advisoryCategory ?? "Low"
              } exposure)`
            );
          } else {
            setLiveKalyanWeather(
              "Live Open-Meteo snapshot unavailable — showing simulated winter fog scenario."
            );
          }
        }
      )
      .catch(() => {
        setLiveKalyanWeather(
          "Live Open-Meteo snapshot unavailable — showing simulated winter fog scenario."
        );
      });
    return () => controller.abort();
  }, []);

  const isDisrupted = scenarioState !== "normal";
  const isRecovered = scenarioState === "recovered";
  const twinData =
    DIGITAL_TWIN_SCENARIOS[scenarioState === "normal" ? "normal" : "disrupted"];

  const { markers, segments } = React.useMemo(
    () =>
      buildPuneMumbaiDelhiCorridorMap({
        isDisrupted,
        isRecoveredEarlySwitch: isRecovered,
        positionMode: positionType,
      }),
    [isDisrupted, isRecovered, positionType]
  );

  const changeLog = React.useMemo(() => {
    const base = [
      {
        id: "chg-1",
        time: "06:15 AM IST",
        title: "Journey monitoring initialized (Simulated schedule)",
        detail: "Pune Jn → Mumbai Central → New Delhi two-train itinerary.",
      },
    ];
    if (isDisrupted) {
      base.unshift({
        id: "chg-2",
        time: "08:52 AM IST",
        title: "Simulated +55m ghat delay propagated to Mumbai transfer",
        detail:
          "Original 09:30 AM arrival shifted to 10:25 AM, leaving 5m for a 20m transfer (misses by 15m).",
      });
    }
    if (isRecovered) {
      base.unshift({
        id: "chg-3",
        time: "09:04 AM IST",
        title: "Early switch at Kalyan → Vasai Road confirmed",
        detail:
          "Bypass cab (+₹640) selected before Kalyan cutoff to intercept Train 12951 at 11:20 AM.",
      });
    }
    return base;
  }, [isDisrupted, isRecovered]);

  return (
    <div className="space-y-6">
      {/* Header & Scenario Switcher */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">
              Live Journey Workspace
            </h1>
            <span className="rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
              Synchronized Map &amp; Timeline • Sample Schedule
            </span>
          </div>
          <p className="text-sm text-muted-foreground">
            {mode === "authenticated" && journeys.length === 0
              ? "Interactive Pune → Mumbai → New Delhi corridor preview shown below; add a trip in Plan Journey to monitor your own bookings."
              : "Click any station on the map or timeline to inspect scheduled vs. updated arrivals, transfer margins, and recovery cutoffs."}
          </p>
        </div>

        <div className="inline-flex flex-wrap rounded-xl border border-border bg-card p-1 gap-1">
          {(
            [
              ["normal", "On Time"],
              ["disrupted", "Fog Delay (+55m)"],
              ["recovered", "Recovered via Kalyan"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setScenarioState(key)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                scenarioState === key
                  ? key === "disrupted"
                    ? "bg-amber-500 text-white"
                    : key === "recovered"
                      ? "bg-brand-teal text-brand-midnight"
                      : "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Explicit Tracking Source Transparency Strip */}
      <div className="rounded-2xl border border-border bg-card p-4 shadow-subtle space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-semibold">
            <Radio className="h-4 w-4 text-primary" />
            <span>Position &amp; Telemetry Source Distinction</span>
          </div>
          <span className="text-muted-foreground">{liveKalyanWeather}</span>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-5 text-[11px]">
          <button
            type="button"
            onClick={() => setPositionType("scheduled")}
            className={cn(
              "rounded-xl border p-2.5 text-left transition-colors",
              positionType === "scheduled"
                ? "border-primary bg-primary/10 font-semibold"
                : "border-border bg-background"
            )}
          >
            <span className="block text-foreground">1. Scheduled Position</span>
            <span className="text-muted-foreground">Timetable clock</span>
          </button>

          <button
            type="button"
            onClick={() => setPositionType("estimated")}
            className={cn(
              "rounded-xl border p-2.5 text-left transition-colors",
              positionType === "estimated"
                ? "border-primary bg-primary/10 font-semibold"
                : "border-border bg-background"
            )}
          >
            <span className="block text-foreground">2. Estimated Position</span>
            <span className="text-muted-foreground">Delay-propagated</span>
          </button>

          <button
            type="button"
            onClick={() => setPositionType("simulated_vehicle")}
            className={cn(
              "rounded-xl border p-2.5 text-left transition-colors",
              positionType === "simulated_vehicle"
                ? "border-primary bg-primary/10 font-semibold"
                : "border-border bg-background"
            )}
          >
            <span className="block text-foreground">3. Simulated Vehicle</span>
            <span className="text-muted-foreground">Demo preview only</span>
          </button>

          <div className="rounded-xl border border-border bg-secondary/40 p-2.5">
            <span className="block font-medium text-foreground">
              4. Actual Device GPS
            </span>
            <span className="text-muted-foreground">
              Click &quot;My Location&quot; on map
            </span>
          </div>

          <div className="rounded-xl border border-dashed border-border bg-secondary/30 p-2.5">
            <span className="block font-medium text-muted-foreground">
              5. Live Provider GPS
            </span>
            <span className="text-muted-foreground">
              Pending authorized rail API
            </span>
          </div>
        </div>
      </div>

      {/* Key Metrics Bar */}
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <div className="rounded-2xl border border-border bg-card p-4 shadow-subtle">
          <p className="text-xs text-muted-foreground">Current segment</p>
          <p className="mt-1 text-sm font-semibold">
            {isRecovered
              ? "Kalyan → Vasai Connecting Cab"
              : "Lonavala → Kalyan Rail Section"}
          </p>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            {isDisrupted ? "+55m simulated ghat delay" : "Running on schedule"}
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-subtle">
          <p className="text-xs text-muted-foreground">Connection margin</p>
          <p
            className={cn(
              "mt-1 font-mono text-sm font-semibold tabular-nums",
              scenarioState === "disrupted"
                ? "text-rose-600 dark:text-rose-400"
                : "text-emerald-600 dark:text-emerald-400"
            )}
          >
            {scenarioState === "disrupted"
              ? "Misses MMCT by 15 min"
              : scenarioState === "recovered"
                ? "32 min spare at Vasai Rd"
                : "40 min spare at MMCT"}
          </p>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            20m required platform transfer
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-subtle">
          <p className="text-xs text-muted-foreground">Last decision window</p>
          <p className="mt-1 font-mono text-sm font-semibold tabular-nums">
            {twinData.decisionWindowCountdown}
          </p>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            {twinData.decisionStation}
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-subtle">
          <p className="text-xs text-muted-foreground">
            New Delhi arrival estimate
          </p>
          <p className="mt-1 font-mono text-sm font-semibold tabular-nums">
            04:15 AM (+1 day)
          </p>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            {scenarioState === "disrupted"
              ? "At risk unless switched early"
              : "Protected"}
          </p>
        </div>
      </div>

      {/* Real-Time Flight Status & Connection Impact (FlightAPI — manual refresh, 30-credit trial) */}
      <FlightTrackerPanel mode={mode} compact />

      {/* Synchronized Map + Timeline */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <JourneyGeoMap
            title="Pune → Mumbai → New Delhi Interactive Corridor"
            subtitle="Simulated vehicle/service positions are never labelled as live GPS"
            markers={markers}
            segments={segments}
            selectedMarkerId={selectedMarkerId}
            onSelectMarker={(id) => setSelectedMarkerId(id)}
            heightClassName="h-[440px]"
          />
        </div>

        <div className="xl:col-span-5 rounded-2xl border border-border bg-card p-5 shadow-subtle space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">
              Synchronized Journey Timeline
            </h2>
            <span className="text-xs text-muted-foreground">
              Click stop to focus map
            </span>
          </div>

          <ol className="space-y-3">
            {twinData.nodes.map((node) => {
              const mappedMarker = NODE_TO_MARKER_ID[node.id] ?? "mk-pune";
              const isHighlighted =
                selectedMarkerId !== null &&
                (MARKER_TO_NODE_MATCH[selectedMarkerId]?.includes(node.id) ??
                  false);

              return (
                <li key={node.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedMarkerId(mappedMarker)}
                    className={cn(
                      "w-full rounded-xl border p-3.5 text-left transition-all space-y-1.5",
                      isHighlighted
                        ? "border-primary bg-primary/10 shadow-subtle"
                        : node.status === "at_risk"
                          ? "border-rose-500/35 bg-rose-500/5"
                          : node.status === "recovered"
                            ? "border-brand-teal/40 bg-brand-teal/10"
                            : "border-border bg-background hover:bg-secondary/50"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold">
                        {node.station} ({node.code})
                      </span>
                      <span className="font-mono text-xs font-semibold tabular-nums">
                        {node.predictedTime}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                      <span>{node.legLabel}</span>
                      <span>Scheduled: {node.scheduledTime}</span>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {node.note}
                    </p>
                  </button>
                </li>
              );
            })}
          </ol>

          {/* Recommended Recovery Action Box */}
          {scenarioState === "disrupted" && twinData.recoveryOption && (
            <div className="rounded-xl border border-brand-teal/40 bg-brand-teal/10 p-4 space-y-2.5 text-xs">
              <div className="flex items-center gap-2 font-semibold text-sm">
                <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
                <span>Recommended Early Switch</span>
              </div>
              <p className="text-muted-foreground">
                {twinData.recoveryOption.title} —{" "}
                <strong>+{formatINR(twinData.recoveryOption.extraCostINR)}</strong>.{" "}
                {twinData.recoveryOption.arrivalImpact}.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  onClick={() => {
                    setScenarioState("recovered");
                    setSelectedMarkerId("mk-vasai");
                  }}
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Preview Recovered Corridor
                </Button>
                {mode === "guest" && onNavigateSection ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => onNavigateSection("recovery")}
                  >
                    Compare All Backups
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                ) : (
                  <Button size="sm" variant="outline" asChild>
                    <Link href="/recovery">
                      Compare All Backups
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                )}
              </div>
            </div>
          )}

          {scenarioState === "recovered" && (
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 text-xs flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>
                Early Kalyan → Vasai Road bypass active on map &amp; timeline.
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Journey Change History */}
      <section className="rounded-2xl border border-border bg-card p-5 shadow-subtle space-y-3">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-primary" />
          <h2 className="text-base font-semibold">
            Journey Change History &amp; Explanations
          </h2>
        </div>

        <ol className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {changeLog.map((item) => (
            <li
              key={item.id}
              className="rounded-xl border border-border bg-background p-3.5 text-xs space-y-1"
            >
              <span className="font-mono text-[11px] text-primary font-semibold">
                {item.time}
              </span>
              <p className="font-semibold">{item.title}</p>
              <p className="text-muted-foreground leading-relaxed">
                {item.detail}
              </p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
