"use client";

import * as React from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  FolderKanban,
  Info,
  Loader2,
  PlayCircle,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { accountApiFetch } from "@/lib/account/client";
import type { WorkspaceSectionId } from "@/config/dashboard-nav";
import type {
  JourneySegmentRecord,
  SavedJourneyLifecycleStatus,
  SavedJourneyRecord,
  SavedRecoveryAlternativeRecord,
} from "@/types/account";
import { cn, formatDurationMinutes, formatINR } from "@/lib/utils";

interface MyJourneysWorkspaceProps {
  mode: "authenticated" | "guest";
  initialJourneys: SavedJourneyRecord[];
  onNavigateSection?: (section: WorkspaceSectionId) => void;
}

const STATUS_TABS: {
  key: "all" | SavedJourneyLifecycleStatus;
  label: string;
}[] = [
  { key: "all", label: "All" },
  { key: "upcoming", label: "Upcoming" },
  { key: "active", label: "Active" },
  { key: "saved", label: "Saved" },
  { key: "disrupted", label: "Disrupted" },
  { key: "completed", label: "Completed" },
];

const STATUS_BADGE_STYLES: Record<SavedJourneyLifecycleStatus, string> = {
  saved: "bg-secondary text-muted-foreground",
  upcoming: "bg-primary/15 text-primary",
  active: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  disrupted: "bg-rose-500/15 text-rose-700 dark:text-rose-300",
  completed: "bg-slate-500/15 text-slate-700 dark:text-slate-300",
};

export function MyJourneysWorkspace({
  mode,
  initialJourneys,
  onNavigateSection,
}: MyJourneysWorkspaceProps) {
  const [journeys, setJourneys] = React.useState<SavedJourneyRecord[]>(
    initialJourneys
  );
  const [activeTab, setActiveTab] = React.useState<
    "all" | SavedJourneyLifecycleStatus
  >("all");
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<{
    tone: "success" | "error" | "info";
    text: string;
  } | null>(null);

  // Edit / Rename state
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editTitle, setEditTitle] = React.useState("");
  const [editNotes, setEditNotes] = React.useState("");
  const [editExpense, setEditExpense] = React.useState("");
  const [editDeadline, setEditDeadline] = React.useState("");

  // Delete confirmation modal/banner state
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(
    null
  );

  // Expanded details cache (segments & saved recovery alternatives)
  const [expandedId, setExpandedId] = React.useState<string | null>(null);
  const [detailsCache, setDetailsCache] = React.useState<
    Record<
      string,
      {
        segments: JourneySegmentRecord[];
        recoveryAlternatives: SavedRecoveryAlternativeRecord[];
      }
    >
  >({});

  const filtered = React.useMemo(() => {
    if (activeTab === "all") return journeys;
    return journeys.filter((j) => j.status === activeTab);
  }, [journeys, activeTab]);

  const countsByStatus = React.useMemo(() => {
    const counts: Record<string, number> = { all: journeys.length };
    for (const j of journeys) {
      counts[j.status] = (counts[j.status] ?? 0) + 1;
    }
    return counts;
  }, [journeys]);

  const beginEdit = (j: SavedJourneyRecord) => {
    setEditingId(j.journeyId);
    setEditTitle(j.title);
    setEditNotes(j.notes ?? "");
    setEditExpense(String(j.estimatedTotalExpenseINR));
    setEditDeadline(j.arrivalDeadlineISO ?? "");
    setFeedback(null);
  };

  const handleSaveEdit = async (journeyId: string) => {
    const trimmedTitle = editTitle.trim();
    if (trimmedTitle.length < 2) {
      setFeedback({ tone: "error", text: "Journey name must be at least 2 characters." });
      return;
    }

    const parsedCost = Number(editExpense);
    const expenseUpdate =
      Number.isFinite(parsedCost) && parsedCost >= 0 ? parsedCost : undefined;

    if (mode === "guest") {
      setJourneys((prev) =>
        prev.map((j) =>
          j.journeyId === journeyId
            ? {
                ...j,
                title: trimmedTitle,
                notes: editNotes.trim() || undefined,
                estimatedTotalExpenseINR:
                  expenseUpdate ?? j.estimatedTotalExpenseINR,
                arrivalDeadlineISO: editDeadline.trim() || undefined,
                updatedAtISO: new Date().toISOString(),
              }
            : j
        )
      );
      setEditingId(null);
      setFeedback({ tone: "info", text: "Updated in isolated Guest Demo session." });
      return;
    }

    setBusyId(journeyId);
    try {
      const res = await accountApiFetch<{ journey: SavedJourneyRecord }>(
        "/api/account/journeys",
        {
          method: "PATCH",
          body: {
            journeyId,
            action: "update",
            title: trimmedTitle,
            notes: editNotes.trim(),
            estimatedTotalExpenseINR: expenseUpdate,
            arrivalDeadlineISO: editDeadline.trim(),
          },
        }
      );
      if (!res.ok || !res.data?.journey) {
        setFeedback({
          tone: "error",
          text: res.message ?? "Could not save journey changes.",
        });
        return;
      }
      setJourneys((prev) =>
        prev.map((j) => (j.journeyId === journeyId ? res.data!.journey : j))
      );
      setEditingId(null);
      setFeedback({ tone: "success", text: "Journey details saved." });
    } finally {
      setBusyId(null);
    }
  };

  const handleStatusChange = async (
    journeyId: string,
    status: SavedJourneyLifecycleStatus
  ) => {
    if (mode === "guest") {
      setJourneys((prev) =>
        prev.map((j) =>
          j.journeyId === journeyId
            ? { ...j, status, updatedAtISO: new Date().toISOString() }
            : j
        )
      );
      setFeedback({
        tone: "info",
        text: `Marked as ${status} in Guest Demo session.`,
      });
      return;
    }

    setBusyId(journeyId);
    try {
      const res = await accountApiFetch<{ journey: SavedJourneyRecord }>(
        "/api/account/journeys",
        {
          method: "PATCH",
          body: { journeyId, action: "update", status },
        }
      );
      if (!res.ok || !res.data?.journey) {
        setFeedback({
          tone: "error",
          text: res.message ?? "Could not update journey status.",
        });
        return;
      }
      setJourneys((prev) =>
        prev.map((j) => (j.journeyId === journeyId ? res.data!.journey : j))
      );
      setFeedback({
        tone: "success",
        text: `Journey moved to "${status}".`,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDuplicate = async (journey: SavedJourneyRecord) => {
    if (mode === "guest") {
      const copy: SavedJourneyRecord = {
        ...journey,
        journeyId: `demo-copy-${Date.now().toString(36)}`,
        title: `${journey.title} (Copy)`,
        status: "saved",
        createdAtISO: new Date().toISOString(),
        updatedAtISO: new Date().toISOString(),
      };
      setJourneys((prev) => [copy, ...prev]);
      setFeedback({ tone: "info", text: "Duplicated inside Guest Demo session." });
      return;
    }

    setBusyId(journey.journeyId);
    try {
      const res = await accountApiFetch<{ journey: SavedJourneyRecord }>(
        "/api/account/journeys",
        {
          method: "PATCH",
          body: { journeyId: journey.journeyId, action: "duplicate" },
        }
      );
      if (!res.ok || !res.data?.journey) {
        setFeedback({
          tone: "error",
          text: res.message ?? "Could not duplicate journey.",
        });
        return;
      }
      setJourneys((prev) => [res.data!.journey, ...prev]);
      setFeedback({ tone: "success", text: "Created a saved copy of your journey." });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async (journeyId: string) => {
    if (mode === "guest") {
      setJourneys((prev) => prev.filter((j) => j.journeyId !== journeyId));
      setConfirmDeleteId(null);
      setFeedback({ tone: "info", text: "Removed from Guest Demo session." });
      return;
    }

    setBusyId(journeyId);
    try {
      const res = await accountApiFetch(
        `/api/account/journeys?journeyId=${encodeURIComponent(journeyId)}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        setFeedback({
          tone: "error",
          text: res.message ?? "Could not delete journey.",
        });
        return;
      }
      setJourneys((prev) => prev.filter((j) => j.journeyId !== journeyId));
      setConfirmDeleteId(null);
      setFeedback({ tone: "success", text: "Journey deleted permanently." });
    } finally {
      setBusyId(null);
    }
  };

  const toggleExpand = async (journeyId: string) => {
    if (expandedId === journeyId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(journeyId);
    if (mode === "guest" || detailsCache[journeyId]) return;

    const res = await accountApiFetch<{
      segments?: JourneySegmentRecord[];
      recoveryAlternatives?: SavedRecoveryAlternativeRecord[];
    }>(`/api/account/journeys?journeyId=${encodeURIComponent(journeyId)}`);
    if (res.ok && res.data) {
      setDetailsCache((prev) => ({
        ...prev,
        [journeyId]: {
          segments: res.data!.segments ?? [],
          recoveryAlternatives: res.data!.recoveryAlternatives ?? [],
        },
      }));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">My Journeys</h1>
          <p className="text-sm text-muted-foreground">
            {mode === "guest"
              ? "Sample itineraries inside your isolated Guest Demo workspace."
              : "Manage your saved, upcoming, active, and completed trips."}
          </p>
        </div>

        {mode === "guest" && onNavigateSection ? (
          <Button size="sm" onClick={() => onNavigateSection("plan")}>
            Plan New Journey
          </Button>
        ) : (
          <Button size="sm" asChild>
            <Link href="/plan">Plan New Journey</Link>
          </Button>
        )}
      </div>

      {/* Status Filter Tabs */}
      <div
        role="tablist"
        aria-label="Filter journeys by status"
        className="flex flex-wrap gap-1.5 rounded-xl border border-border bg-card p-1.5"
      >
        {STATUS_TABS.map((tab) => {
          const active = activeTab === tab.key;
          const count = countsByStatus[tab.key] ?? 0;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.key)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                active
                  ? "bg-primary text-primary-foreground font-semibold"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground"
              )}
            >
              <span>{tab.label}</span>
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10px] tabular-nums",
                  active ? "bg-white/20 text-white" : "bg-secondary text-muted-foreground"
                )}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {feedback && (
        <div
          role={feedback.tone === "error" ? "alert" : "status"}
          className={cn(
            "flex items-center justify-between gap-2 rounded-xl border p-3 text-xs font-medium",
            feedback.tone === "success"
              ? "border-emerald-500/30 bg-emerald-500/10 text-foreground"
              : feedback.tone === "error"
                ? "border-destructive/30 bg-destructive/10 text-destructive"
                : "border-border bg-card text-foreground"
          )}
        >
          <span className="inline-flex items-center gap-2">
            {feedback.tone === "success" ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            ) : (
              <Info className="h-4 w-4 text-primary shrink-0" />
            )}
            {feedback.text}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss notice"
            className="text-muted-foreground hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {filtered.length > 0 ? (
        <div className="space-y-3.5">
          {filtered.map((j) => {
            const isBusy = busyId === j.journeyId;
            const isEditing = editingId === j.journeyId;
            const isExpanded = expandedId === j.journeyId;
            const detail = detailsCache[j.journeyId];

            return (
              <article
                key={j.journeyId}
                className="rounded-2xl border border-border bg-card p-5 shadow-subtle space-y-4"
              >
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize",
                          STATUS_BADGE_STYLES[j.status]
                        )}
                      >
                        {j.status}
                      </span>
                      {j.dataSourceStatus && (
                        <span className="rounded-md bg-secondary px-2 py-0.5 text-[10px] font-medium capitalize text-muted-foreground">
                          {j.dataSourceStatus} schedule
                        </span>
                      )}
                      <span className="text-xs text-muted-foreground">
                        {j.departureDateISO} • {j.departureTime24} →{" "}
                        {j.arrivalDateISO} {j.arrivalTime24}
                      </span>
                    </div>

                    <h2 className="text-base font-semibold">{j.title}</h2>
                    <p className="text-xs text-muted-foreground">
                      {j.originName} ({j.originCode}) → {j.destinationName} (
                      {j.destinationCode})
                      {typeof j.totalDistanceKm === "number"
                        ? ` • ${j.totalDistanceKm} km`
                        : ""}
                      {typeof j.passengers === "number"
                        ? ` • ${j.passengers} pax`
                        : ""}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {j.weatherSummary} • Transfer buffer:{" "}
                      {j.remainingTransferBufferMinutes}m
                    </p>
                    {j.notes && !isEditing && (
                      <p className="rounded-lg bg-secondary/50 px-3 py-1.5 text-xs text-foreground">
                        Note: {j.notes}
                      </p>
                    )}
                  </div>

                  <div className="lg:text-right shrink-0">
                    <p className="font-mono text-lg font-semibold tabular-nums">
                      {formatINR(j.estimatedTotalExpenseINR)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Resilience {j.resilienceScore}/100
                    </p>
                  </div>
                </div>

                {/* Inline Edit Form */}
                {isEditing && (
                  <div className="rounded-xl border border-primary/25 bg-secondary/40 p-4 space-y-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">
                          Journey title
                        </label>
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="h-9 w-full rounded-lg border border-input bg-background px-3 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">
                          Estimated total cost (₹)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={editExpense}
                          onChange={(e) => setEditExpense(e.target.value)}
                          className="h-9 w-full rounded-lg border border-input bg-background px-3 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">
                          Arrival deadline (optional)
                        </label>
                        <input
                          type="text"
                          value={editDeadline}
                          placeholder="e.g. 2026-12-22 08:45"
                          onChange={(e) => setEditDeadline(e.target.value)}
                          className="h-9 w-full rounded-lg border border-input bg-background px-3 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">
                          Travel notes
                        </label>
                        <input
                          type="text"
                          value={editNotes}
                          placeholder="Platform tips, luggage, meeting notes..."
                          onChange={(e) => setEditNotes(e.target.value)}
                          className="h-9 w-full rounded-lg border border-input bg-background px-3 text-xs"
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        disabled={isBusy}
                        onClick={() => handleSaveEdit(j.journeyId)}
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Save className="h-3.5 w-3.5" />
                        )}
                        Save Changes
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setEditingId(null)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}

                {/* Delete Confirmation Prompt */}
                {confirmDeleteId === j.journeyId && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-destructive/35 bg-destructive/10 p-3 text-xs">
                    <span className="font-medium text-destructive">
                      Delete &ldquo;{j.title}&rdquo; and its saved legs permanently?
                    </span>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-destructive text-destructive hover:bg-destructive hover:text-white"
                        disabled={isBusy}
                        onClick={() => handleConfirmDelete(j.journeyId)}
                      >
                        Confirm Delete
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setConfirmDeleteId(null)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}

                {/* Action Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {j.status !== "upcoming" && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => handleStatusChange(j.journeyId, "upcoming")}
                      >
                        Mark Upcoming
                      </Button>
                    )}
                    {j.status !== "active" && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => handleStatusChange(j.journeyId, "active")}
                      >
                        <PlayCircle className="h-3.5 w-3.5" />
                        Start Tracking
                      </Button>
                    )}
                    {j.status !== "completed" && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => handleStatusChange(j.journeyId, "completed")}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Complete
                      </Button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => toggleExpand(j.journeyId)}
                    >
                      {isExpanded ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                      Details
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => beginEdit(j)}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={isBusy}
                      onClick={() => handleDuplicate(j)}
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Duplicate
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                      disabled={isBusy}
                      onClick={() => setConfirmDeleteId(j.journeyId)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </Button>
                  </div>
                </div>

                {/* Expanded Transport Legs & Saved Recoveries */}
                {isExpanded && (
                  <div className="rounded-xl bg-secondary/40 p-4 space-y-3 text-xs">
                    <p className="font-semibold">
                      Saved Itinerary Legs &amp; Details
                    </p>
                    {detail && detail.segments.length > 0 ? (
                      <ol className="space-y-2">
                        {detail.segments.map((seg) => (
                          <li
                            key={seg.segmentId}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2"
                          >
                            <div>
                              <span className="font-semibold">
                                {seg.sequence}. {seg.fromName} ({seg.fromCode}) →{" "}
                                {seg.toName} ({seg.toCode})
                              </span>
                              <p className="text-[11px] text-muted-foreground">
                                {seg.operatorName}
                                {seg.serviceCode ? ` (${seg.serviceCode})` : ""} •{" "}
                                {formatDurationMinutes(seg.durationMinutes)}
                              </p>
                            </div>
                            <span className="font-mono tabular-nums font-semibold">
                              {formatINR(seg.estimatedCostINR)}
                            </span>
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <p className="text-muted-foreground">
                        {j.intermediateStops && j.intermediateStops.length > 0
                          ? `Intermediate hubs: ${j.intermediateStops.join(" → ")}`
                          : "No individual leg records saved for this summary entry."}
                      </p>
                    )}

                    {detail && detail.recoveryAlternatives.length > 0 && (
                      <div className="pt-2 border-t border-border space-y-1.5">
                        <p className="font-semibold">
                          Saved Recovery Alternatives (
                          {detail.recoveryAlternatives.length})
                        </p>
                        {detail.recoveryAlternatives.map((rec) => (
                          <div
                            key={rec.alternativeId}
                            className="flex items-center justify-between rounded-lg border border-border bg-card px-3 py-2"
                          >
                            <span>
                              {rec.title} ({rec.switchingStationCode})
                            </span>
                            <span className="font-mono tabular-nums">
                              +{formatINR(rec.additionalCostINR)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center space-y-3">
          <FolderKanban className="h-8 w-8 text-primary mx-auto" />
          <h2 className="text-base font-semibold">
            {activeTab === "all"
              ? "No saved journeys yet"
              : `No ${activeTab} journeys`}
          </h2>
          <p className="text-xs text-muted-foreground max-w-md mx-auto">
            {activeTab === "all"
              ? "Your personal list starts completely clean. Search connected routes in Plan Journey and click Save Itinerary."
              : "Switch tabs or change a journey's status to see it listed here."}
          </p>
          {mode === "guest" && onNavigateSection ? (
            <Button size="sm" onClick={() => onNavigateSection("plan")}>
              Plan Journey
            </Button>
          ) : (
            <Button size="sm" asChild>
              <Link href="/plan">Plan Journey</Link>
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
