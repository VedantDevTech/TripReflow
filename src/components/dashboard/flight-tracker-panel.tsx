"use client";

import * as React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  Plane,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { FlightConnectionRiskResult } from "@/features/recovery/flight-connection-risk";
import type { FlightTrackingResult } from "@/lib/providers/flightapi-tracking";
import { cn } from "@/lib/utils";

interface FlightTrackerPanelProps {
  mode: "authenticated" | "guest";
  defaultCarrier?: string;
  defaultNumber?: string;
  defaultDateISO?: string;
  defaultDepAirport?: string;
  defaultOnwardDepTime?: string;
  defaultOnwardLabel?: string;
  compact?: boolean;
}

function displayOrUnavailable(val: string | null | undefined): string {
  return val && val.trim().length > 0 ? val : "Unavailable";
}

export function FlightTrackerPanel({
  mode,
  defaultCarrier = "6E",
  defaultNumber = "107",
  defaultDateISO = "2026-12-22",
  defaultDepAirport = "PNQ",
  defaultOnwardDepTime = "",
  defaultOnwardLabel = "Onward connection",
  compact = false,
}: FlightTrackerPanelProps) {
  const [carrier, setCarrier] = React.useState(defaultCarrier);
  const [flightNum, setFlightNum] = React.useState(defaultNumber);
  const [flightDate, setFlightDate] = React.useState(defaultDateISO);
  const [depAirport, setDepAirport] = React.useState(defaultDepAirport);
  const [onwardDep, setOnwardDep] = React.useState(defaultOnwardDepTime);
  const [manualDelayMinutes, setManualDelayMinutes] = React.useState(0);

  const [loading, setLoading] = React.useState(false);
  const [statusInfo, setStatusInfo] = React.useState<{
    configured: boolean;
    disabled: boolean;
    trialExpired: boolean;
    trialEndDateISO: string;
    quotaText: string;
  } | null>(null);
  const [result, setResult] = React.useState<
    (FlightTrackingResult & { connectionRisk?: FlightConnectionRiskResult | null }) | null
  >(null);

  React.useEffect(() => {
    if (mode !== "authenticated") return;
    let cancelled = false;
    fetch("/api/flights/track?status=true", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            config?: {
              configured?: boolean;
              disabled?: boolean;
              trialExpired?: boolean;
              trialEndDateISO?: string;
            };
            quota?: {
              effectiveUsedCount?: number;
              creditLimit?: number;
              externalUsedOffset?: number;
            };
          } | null
        ) => {
          if (cancelled || !data?.config) return;
          const ext = data.quota?.externalUsedOffset ?? 0;
          setStatusInfo({
            configured: Boolean(data.config.configured),
            disabled: Boolean(data.config.disabled),
            trialExpired: Boolean(data.config.trialExpired),
            trialEndDateISO: data.config.trialEndDateISO ?? "2026-12-29",
            quotaText: `${data.quota?.effectiveUsedCount ?? 0}/${data.quota?.creditLimit ?? 30} credits${ext > 0 ? ` (incl. ${ext} external)` : ""}`,
          });
        }
      )
      .catch(() => {
        // Ignore status check failures quietly
      });
    return () => {
      cancelled = true;
    };
  }, [mode]);

  const canQueryLive =
    mode === "authenticated" &&
    statusInfo !== null &&
    statusInfo.configured &&
    !statusInfo.disabled &&
    !statusInfo.trialExpired;

  const handleTrack = async () => {
    if (!canQueryLive) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        carrier: carrier.trim().toUpperCase(),
        num: flightNum.trim().toUpperCase(),
        date: flightDate,
        depap: depAirport.trim().toUpperCase(),
        trigger: "user",
      });
      if (onwardDep.trim()) {
        qs.set("onwardDep", onwardDep.trim());
        qs.set("onwardLabel", defaultOnwardLabel);
      }
      const res = await fetch(`/api/flights/track?${qs.toString()}`, {
        cache: "no-store",
      });
      const json = (await res.json()) as FlightTrackingResult & {
        connectionRisk?: FlightConnectionRiskResult | null;
      };
      setResult(json);
      if (json.quota && statusInfo) {
        const ext = json.quota.externalUsedOffset ?? 0;
        setStatusInfo({
          ...statusInfo,
          trialExpired: json.quota.trialExpired,
          quotaText: `${json.quota.effectiveUsedCount}/${json.quota.creditLimit} credits${ext > 0 ? ` (incl. ${ext} external)` : ""}`,
        });
      }
    } catch {
      setResult({
        ok: false,
        errorCode: "upstream_unavailable",
        errorMessage: "Live tracking unavailable due to a network error.",
        cacheStatus: "none",
        creditConsumed: false,
        flight: null,
        provenance: {
          source: "FlightAPI Real-Time Tracking",
          lastUpdatedISO: new Date().toISOString(),
          freshness: "insufficient",
          dataStatus: "live",
          coverageLimitations: ["Network error"],
        },
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className={cn(
        "rounded-2xl border border-border bg-card shadow-subtle space-y-4",
        compact ? "p-4" : "p-5"
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Plane className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold text-foreground">
              Real-Time Flight Status &amp; Connection Impact
            </h3>
            {statusInfo && (
              <span className="rounded-md border border-border bg-secondary px-2 py-0.5 font-mono text-[10px] font-medium text-muted-foreground">
                {statusInfo.quotaText} • Trial ends {statusInfo.trialEndDateISO}
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            Manual refresh only (no background polling, no guest demo credit usage). No live aircraft map coordinates are fabricated.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {result?.ok && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={loading || !canQueryLive}
              onClick={handleTrack}
            >
              <RefreshCw
                className={cn("mr-1.5 h-3.5 w-3.5", loading && "animate-spin")}
              />
              Refresh Flight Status
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            disabled={loading || !canQueryLive}
            onClick={handleTrack}
          >
            {loading ? (
              <>
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                Checking...
              </>
            ) : mode !== "authenticated" ? (
              "Sign in to Track"
            ) : statusInfo?.trialExpired ? (
              "Trial Expired"
            ) : statusInfo?.disabled ? (
              "Live Tracking Disabled"
            ) : (
              "Track Flight"
            )}
          </Button>
        </div>
      </div>

      {/* Inputs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 text-xs">
        <div>
          <label className="block font-medium mb-1">Carrier</label>
          <input
            value={carrier}
            onChange={(e) => setCarrier(e.target.value.toUpperCase())}
            placeholder="6E"
            maxLength={3}
            className="h-9 w-full rounded-lg border border-input bg-background px-2.5 uppercase font-mono"
          />
        </div>
        <div>
          <label className="block font-medium mb-1">Flight #</label>
          <input
            value={flightNum}
            onChange={(e) => setFlightNum(e.target.value.toUpperCase())}
            placeholder="107"
            maxLength={5}
            className="h-9 w-full rounded-lg border border-input bg-background px-2.5 uppercase font-mono"
          />
        </div>
        <div>
          <label className="block font-medium mb-1">Date</label>
          <input
            type="date"
            value={flightDate}
            onChange={(e) => setFlightDate(e.target.value)}
            className="h-9 w-full rounded-lg border border-input bg-background px-2.5"
          />
        </div>
        <div>
          <label className="block font-medium mb-1">Dep. Airport</label>
          <input
            value={depAirport}
            onChange={(e) => setDepAirport(e.target.value.toUpperCase())}
            placeholder="PNQ"
            maxLength={3}
            className="h-9 w-full rounded-lg border border-input bg-background px-2.5 uppercase font-mono"
          />
        </div>
        <div>
          <label className="block font-medium mb-1">Onward Dep. (opt.)</label>
          <input
            value={onwardDep}
            onChange={(e) => setOnwardDep(e.target.value)}
            placeholder="2026-12-22 03:30"
            className="h-9 w-full rounded-lg border border-input bg-background px-2.5"
          />
        </div>
      </div>

      {/* Live / Cached Flight Result */}
      {result?.ok && result.flight && (
        <div className="space-y-3 rounded-xl border border-border bg-secondary/35 p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-sm text-foreground">
                {result.flight.fullFlightCode}
              </span>
              <span
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                  result.flight.status === "cancelled" ||
                    result.flight.status === "diverted"
                    ? "bg-rose-500/15 text-rose-700"
                    : result.flight.status === "delayed"
                      ? "bg-amber-500/15 text-amber-700"
                      : "bg-emerald-500/15 text-emerald-700"
                )}
              >
                {result.flight.statusRaw}
              </span>
              <span className="rounded bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
                {result.cacheStatus === "cached" ? "Cached (10m)" : "Live Snapshot"}
              </span>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
              <Clock className="h-3 w-3" />
              Updated {new Date(result.flight.lastUpdatedISO).toLocaleString()}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-border bg-card p-3 space-y-1">
              <p className="font-semibold text-foreground">
                Departure — {displayOrUnavailable(result.flight.departure.airportCode)}
              </p>
              <p className="text-muted-foreground">
                Scheduled: <strong>{displayOrUnavailable(result.flight.departure.scheduledTime)}</strong>
              </p>
              <p className="text-muted-foreground">
                Gate departure: <strong>{displayOrUnavailable(result.flight.departure.outGateTime)}</strong>
              </p>
              <p className="text-muted-foreground">
                Runway takeoff: <strong>{displayOrUnavailable(result.flight.departure.offGroundTime)}</strong>
              </p>
              <p className="text-muted-foreground">
                Terminal: {displayOrUnavailable(result.flight.departure.terminal)} • Gate: {displayOrUnavailable(result.flight.departure.gate)}
              </p>
            </div>

            <div className="rounded-lg border border-border bg-card p-3 space-y-1">
              <p className="font-semibold text-foreground">
                Arrival — {displayOrUnavailable(result.flight.arrival.airportCode)}
              </p>
              <p className="text-muted-foreground">
                Scheduled: <strong>{displayOrUnavailable(result.flight.arrival.scheduledTime)}</strong>
              </p>
              <p className="text-muted-foreground">
                Estimated: <strong>{displayOrUnavailable(result.flight.arrival.estimatedTime)}</strong>
              </p>
              <p className="text-muted-foreground">
                Gate arrival: <strong>{displayOrUnavailable(result.flight.arrival.inGateTime)}</strong>
              </p>
              <p className="text-muted-foreground">
                Terminal: {displayOrUnavailable(result.flight.arrival.terminal)} • Gate: {displayOrUnavailable(result.flight.arrival.gate)} • Baggage belt: {displayOrUnavailable(result.flight.arrival.baggage)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
            <span>
              Aircraft: <strong className="text-foreground">{displayOrUnavailable(result.flight.aircraft)}</strong>
            </span>
            <span>•</span>
            <span>
              Arrival delay:{" "}
              <strong className="text-foreground">
                {result.flight.arrivalDelayMinutes === null
                  ? "Unavailable"
                  : result.flight.arrivalDelayMinutes > 0
                    ? `+${result.flight.arrivalDelayMinutes} min (${result.flight.arrivalDelayBasis})`
                    : `${result.flight.arrivalDelayMinutes} min (On time)`}
              </strong>
            </span>
          </div>

          {result.connectionRisk && (
            <div
              className={cn(
                "rounded-lg border p-3 space-y-1",
                result.connectionRisk.status === "missed" ||
                  result.connectionRisk.status === "cancelled" ||
                  result.connectionRisk.status === "diverted"
                  ? "border-rose-500/40 bg-rose-500/10"
                  : result.connectionRisk.status === "high_risk" ||
                      result.connectionRisk.status === "tight"
                    ? "border-amber-500/40 bg-amber-500/10"
                    : "border-emerald-500/40 bg-emerald-500/10"
              )}
            >
              <p className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                {result.connectionRisk.status === "safe" ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                )}
                {result.connectionRisk.headline}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {result.connectionRisk.explanation}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Honest Error / Disabled / Trial-Expired Fallback with Manual Delay Entry */}
      {(result && !result.ok) || !canQueryLive ? (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5 text-xs space-y-2">
          <p className="font-semibold text-foreground">
            Live tracking unavailable
            {result?.errorMessage ? ` — ${result.errorMessage}` : mode !== "authenticated" ? " in guest demo mode." : statusInfo?.trialExpired ? ` — Trial ended ${statusInfo.trialEndDateISO}.` : " — Disabled on server or missing credentials."}
          </p>
          <p className="text-[11px] text-muted-foreground">
            Saved journeys, SerpApi flight search, and manual delay simulation remain available below. Manual estimates are never presented as live data.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-[11px] font-medium">
              <span>Manual arrival delay (simulated):</span>
              <input
                type="number"
                min={0}
                max={720}
                value={manualDelayMinutes}
                onChange={(e) =>
                  setManualDelayMinutes(
                    Math.max(0, Math.min(720, Number(e.target.value) || 0))
                  )
                }
                className="h-7 w-20 rounded border border-input bg-background px-2 font-mono"
              />
              <span>min</span>
            </label>
            {manualDelayMinutes > 0 && (
              <span className="rounded bg-secondary px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                Manual / Simulated: +{manualDelayMinutes}m added to onward ground transfer buffer
              </span>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
