"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertTriangle,
  ArrowLeftRight,
  Calendar,
  ChevronDown,
  ChevronUp,
  Clock,
  Info,
  MapPin,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SectionHeader } from "@/components/shared/section-header";
import {
  TransportModeIcon,
  getTransportModeLabel,
} from "@/components/shared/transport-mode-icon";
import { DEMO_STATIONS, QUICK_CORRIDOR_PRESETS } from "@/data/demo/stations";
import { DEMO_SEARCH_ROUTES } from "@/data/demo/search-routes";
import {
  searchAndRankDemoRoutes,
  type RouteSearchEvaluation,
} from "@/features/routing/route-engine";
import {
  journeySearchSchema,
  type JourneySearchFormValues,
} from "@/lib/validation/schemas";
import type { SearchModeFilter, TravelPreference } from "@/types/journey";
import { cn, formatDurationMinutes, formatINR } from "@/lib/utils";

const MODE_TABS: { id: SearchModeFilter; label: string }[] = [
  { id: "all", label: "All Modes" },
  { id: "trains", label: "Trains" },
  { id: "flights", label: "Flights" },
  { id: "buses", label: "Buses" },
  { id: "metro", label: "Metro" },
];

const PREFERENCE_OPTIONS: { value: TravelPreference; label: string }[] = [
  { value: "best_overall", label: "Best Overall" },
  { value: "cheapest", label: "Cheapest" },
  { value: "fastest", label: "Fastest" },
  { value: "minimum_transfers", label: "Minimum Transfers" },
  { value: "shortest_distance", label: "Shortest Distance" },
  { value: "maximum_rest", label: "Maximum Rest" },
];

const DEFAULT_FORM_VALUES: JourneySearchFormValues = {
  modeFilter: "all",
  fromLocation: "Pune",
  toLocation: "Delhi",
  viaStop: "",
  enableMultiStop: false,
  departureDate: "2026-12-21",
  departureTime: "07:00",
  passengers: 1,
  arrivalDeadlineDate: "",
  arrivalDeadline: "",
  preference: "best_overall",
};

export function JourneySearchSection() {
  const form = useForm<JourneySearchFormValues>({
    resolver: zodResolver(journeySearchSchema),
    defaultValues: DEFAULT_FORM_VALUES,
  });

  const watchedMode = form.watch("modeFilter");
  const watchedMultiStop = form.watch("enableMultiStop");
  const watchedFrom = form.watch("fromLocation");
  const watchedTo = form.watch("toLocation");

  const [fromDropdownOpen, setFromDropdownOpen] = React.useState(false);
  const [toDropdownOpen, setToDropdownOpen] = React.useState(false);
  const [showFilteredOut, setShowFilteredOut] = React.useState(false);
  const [expandedRouteId, setExpandedRouteId] = React.useState<string | null>(
    "pune-delhi-rail-rail"
  );

  const buildEvaluation = React.useCallback(
    (values: JourneySearchFormValues): RouteSearchEvaluation =>
      searchAndRankDemoRoutes({
        stations: DEMO_STATIONS,
        catalog: DEMO_SEARCH_ROUTES,
        fromInput: values.fromLocation,
        toInput: values.toLocation,
        modeFilter: values.modeFilter,
        preference: values.preference,
        departureDateISO: values.departureDate,
        departureTime24: values.departureTime,
        arrivalDeadlineDateISO: values.arrivalDeadlineDate || undefined,
        arrivalDeadline24: values.arrivalDeadline || undefined,
        viaStop:
          values.enableMultiStop && values.viaStop?.trim()
            ? values.viaStop.trim()
            : undefined,
        passengers: values.passengers,
      }),
    []
  );

  const [evaluation, setEvaluation] = React.useState<RouteSearchEvaluation>(
    () => buildEvaluation(DEFAULT_FORM_VALUES)
  );

  const runSearch = React.useCallback(
    (values: JourneySearchFormValues) => {
      const result = buildEvaluation(values);
      setEvaluation(result);
      setExpandedRouteId(
        result.routes[0]?.id ?? result.infeasibleRoutes[0]?.id ?? null
      );
    },
    [buildEvaluation]
  );

  const handleSwap = () => {
    const currentFrom = form.getValues("fromLocation");
    const currentTo = form.getValues("toLocation");
    form.setValue("fromLocation", currentTo, { shouldValidate: true });
    form.setValue("toLocation", currentFrom, { shouldValidate: true });
    runSearch({
      ...form.getValues(),
      fromLocation: currentTo,
      toLocation: currentFrom,
    });
  };

  const applyCorridorPreset = (fromCity: string, toCity: string) => {
    form.setValue("fromLocation", fromCity, { shouldValidate: true });
    form.setValue("toLocation", toCity, { shouldValidate: true });
    const nextValues: JourneySearchFormValues = {
      ...form.getValues(),
      fromLocation: fromCity,
      toLocation: toCity,
    };
    runSearch(nextValues);
  };

  const relaxConstraints = () => {
    const relaxed: JourneySearchFormValues = {
      ...form.getValues(),
      modeFilter: "all",
      departureTime: "06:00",
      arrivalDeadline: "",
      arrivalDeadlineDate: "",
      viaStop: "",
      enableMultiStop: false,
    };
    form.reset(relaxed);
    runSearch(relaxed);
  };

  const filteredFromStations = React.useMemo(() => {
    const q = watchedFrom.trim().toLowerCase();
    if (!q) return DEMO_STATIONS;
    return DEMO_STATIONS.filter(
      (s) =>
        s.city.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q)
    );
  }, [watchedFrom]);

  const filteredToStations = React.useMemo(() => {
    const q = watchedTo.trim().toLowerCase();
    if (!q) return DEMO_STATIONS;
    return DEMO_STATIONS.filter(
      (s) =>
        s.city.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q)
    );
  }, [watchedTo]);

  return (
    <section
      id="journey-search"
      className="py-16 sm:py-24 border-b border-slate-200/80 bg-white"
    >
      <div className="container space-y-10">
        <SectionHeader
          eyebrow="Connected Route Finder"
          title="Search across trains, flights, buses, and metro."
          description="Find practical door-to-door combinations—even when no direct service runs between your cities."
          demoNotice="Sample Routes & Fares"
        />

        {/* Search Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-7">
          <form
            onSubmit={form.handleSubmit(runSearch)}
            noValidate
            className="space-y-6"
          >
            {/* Top Bar: Mode Tabs & Multi-stop Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div
                role="tablist"
                aria-label="Transportation Mode Filter"
                className="flex flex-wrap items-center gap-1.5"
              >
                {MODE_TABS.map((tab) => {
                  const active = watchedMode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        form.setValue("modeFilter", tab.id);
                        runSearch({ ...form.getValues(), modeFilter: tab.id });
                      }}
                      className={cn(
                        "rounded-lg px-3.5 py-2 text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-royal sm:text-sm",
                        active
                          ? "bg-brand-midnight text-white shadow-subtle"
                          : "bg-brand-ice text-brand-slate hover:bg-slate-100 hover:text-brand-ink"
                      )}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  const nextMulti = !watchedMultiStop;
                  form.setValue("enableMultiStop", nextMulti);
                  if (!nextMulti) {
                    form.setValue("viaStop", "");
                    runSearch({
                      ...form.getValues(),
                      enableMultiStop: false,
                      viaStop: "",
                    });
                  }
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-royal",
                  watchedMultiStop
                    ? "border-brand-royal/40 bg-brand-royal/5 text-brand-royalDark"
                    : "border-slate-200 bg-white text-brand-slate hover:bg-slate-50"
                )}
              >
                {watchedMultiStop ? (
                  <X className="h-3.5 w-3.5" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                {watchedMultiStop
                  ? "Remove Stop Along the Way"
                  : "Add a Stop Along the Way"}
              </button>
            </div>

            {/* Origin, Swap, Destination Row */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
              {/* FROM */}
              <div className="relative lg:col-span-5">
                <label
                  htmlFor="search-from"
                  className="block text-xs font-semibold text-brand-midnight mb-1.5"
                >
                  From (Origin City or Station)
                </label>
                <div className="relative">
                  <MapPin className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-brand-slate" />
                  <input
                    id="search-from"
                    type="text"
                    autoComplete="off"
                    placeholder="e.g. Pune, Mumbai, Nashik"
                    {...form.register("fromLocation")}
                    onFocus={() => setFromDropdownOpen(true)}
                    onBlur={() =>
                      setTimeout(() => setFromDropdownOpen(false), 160)
                    }
                    className="h-11 w-full rounded-xl border border-slate-200 bg-brand-ice/60 pl-10 pr-3.5 text-sm font-medium text-brand-ink placeholder:text-slate-400 focus:border-brand-royal focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-royal/20"
                  />
                </div>
                {form.formState.errors.fromLocation && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {form.formState.errors.fromLocation.message}
                  </p>
                )}

                {fromDropdownOpen && filteredFromStations.length > 0 && (
                  <ul
                    role="listbox"
                    aria-label="Origin Suggestions"
                    className="absolute z-30 mt-1.5 max-h-60 w-full overflow-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-elevated"
                  >
                    {filteredFromStations.map((station) => (
                      <li key={station.id}>
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            form.setValue("fromLocation", station.city, {
                              shouldValidate: true,
                            });
                            setFromDropdownOpen(false);
                          }}
                          className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs hover:bg-brand-ice"
                        >
                          <div>
                            <span className="font-semibold text-brand-ink">
                              {station.city}
                            </span>{" "}
                            <span className="font-mono text-slate-500">
                              ({station.code})
                            </span>
                            <p className="text-[11px] text-brand-slate">
                              {station.name}
                            </p>
                          </div>
                          <Badge
                            variant={
                              station.isDemoSupported ? "teal" : "outline"
                            }
                          >
                            {station.isDemoSupported
                              ? "Sample Routes"
                              : "Coming Soon"}
                          </Badge>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* SWAP BUTTON */}
              <div className="flex items-center justify-center lg:col-span-2 lg:pt-6">
                <button
                  type="button"
                  onClick={handleSwap}
                  aria-label="Swap origin and destination"
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-brand-midnight shadow-subtle transition-colors hover:border-brand-royal/40 hover:bg-brand-ice focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-royal lg:w-11 lg:px-0"
                >
                  <ArrowLeftRight className="h-4 w-4 text-brand-royal" />
                  <span className="lg:sr-only">Swap Locations</span>
                </button>
              </div>

              {/* TO */}
              <div className="relative lg:col-span-5">
                <label
                  htmlFor="search-to"
                  className="block text-xs font-semibold text-brand-midnight mb-1.5"
                >
                  To (Destination City or Station)
                </label>
                <div className="relative">
                  <MapPin className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-brand-tealAccessible" />
                  <input
                    id="search-to"
                    type="text"
                    autoComplete="off"
                    placeholder="e.g. Delhi, Pune, Bengaluru, Goa"
                    {...form.register("toLocation")}
                    onFocus={() => setToDropdownOpen(true)}
                    onBlur={() =>
                      setTimeout(() => setToDropdownOpen(false), 160)
                    }
                    className="h-11 w-full rounded-xl border border-slate-200 bg-brand-ice/60 pl-10 pr-3.5 text-sm font-medium text-brand-ink placeholder:text-slate-400 focus:border-brand-royal focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-royal/20"
                  />
                </div>
                {form.formState.errors.toLocation && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {form.formState.errors.toLocation.message}
                  </p>
                )}

                {toDropdownOpen && filteredToStations.length > 0 && (
                  <ul
                    role="listbox"
                    aria-label="Destination Suggestions"
                    className="absolute z-30 mt-1.5 max-h-60 w-full overflow-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-elevated"
                  >
                    {filteredToStations.map((station) => (
                      <li key={station.id}>
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            form.setValue("toLocation", station.city, {
                              shouldValidate: true,
                            });
                            setToDropdownOpen(false);
                          }}
                          className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs hover:bg-brand-ice"
                        >
                          <div>
                            <span className="font-semibold text-brand-ink">
                              {station.city}
                            </span>{" "}
                            <span className="font-mono text-slate-500">
                              ({station.code})
                            </span>
                            <p className="text-[11px] text-brand-slate">
                              {station.name}
                            </p>
                          </div>
                          <Badge
                            variant={
                              station.isDemoSupported ? "teal" : "outline"
                            }
                          >
                            {station.isDemoSupported
                              ? "Sample Routes"
                              : "Coming Soon"}
                          </Badge>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {/* Mandatory Multi-Stop Field */}
            {watchedMultiStop && (
              <div className="rounded-xl border border-slate-200/90 bg-brand-ice/70 p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="search-via"
                    className="block text-xs font-semibold text-brand-midnight"
                  >
                    Mandatory Intermediate Hub or Stopover
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="text-brand-slate">Quick hubs:</span>
                    {["Kalyan", "Thane", "Borivali", "Miraj"].map((hub) => (
                      <button
                        key={hub}
                        type="button"
                        onClick={() => {
                          form.setValue("viaStop", hub);
                          runSearch({ ...form.getValues(), viaStop: hub });
                        }}
                        className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-medium text-brand-midnight hover:border-brand-royal"
                      >
                        {hub}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  id="search-via"
                  type="text"
                  placeholder="e.g. Kalyan, KYN, Thane, Borivali, Miraj"
                  {...form.register("viaStop")}
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3.5 text-sm text-brand-ink placeholder:text-slate-400 focus:border-brand-royal focus:outline-none focus:ring-2 focus:ring-brand-royal/20"
                />
              </div>
            )}

            {/* Schedule, Passengers, Deadline (Date + Time) & Optimization Row */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
              <div>
                <label
                  htmlFor="search-date"
                  className="block text-xs font-semibold text-brand-midnight mb-1.5"
                >
                  Departure Date
                </label>
                <div className="relative">
                  <Calendar className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-brand-slate" />
                  <input
                    id="search-date"
                    type="date"
                    {...form.register("departureDate")}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-brand-ice/60 pl-9 pr-3 text-sm font-medium text-brand-ink tabular-nums focus:border-brand-royal focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-royal/20"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="search-time"
                  className="block text-xs font-semibold text-brand-midnight mb-1.5"
                >
                  Depart After
                </label>
                <div className="relative">
                  <Clock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-brand-slate" />
                  <input
                    id="search-time"
                    type="time"
                    {...form.register("departureTime")}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-brand-ice/60 pl-9 pr-3 text-sm font-medium text-brand-ink tabular-nums focus:border-brand-royal focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-royal/20"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="search-deadline-date"
                  className="block text-xs font-semibold text-brand-midnight mb-1.5"
                >
                  Deadline Date{" "}
                  <span className="font-normal text-brand-slate">(Opt)</span>
                </label>
                <input
                  id="search-deadline-date"
                  type="date"
                  {...form.register("arrivalDeadlineDate")}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-brand-ice/60 px-3 text-sm font-medium text-brand-ink tabular-nums focus:border-brand-royal focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-royal/20"
                />
              </div>

              <div>
                <label
                  htmlFor="search-deadline"
                  className="block text-xs font-semibold text-brand-midnight mb-1.5"
                >
                  Arrive By{" "}
                  <span className="font-normal text-brand-slate">(Opt)</span>
                </label>
                <input
                  id="search-deadline"
                  type="time"
                  {...form.register("arrivalDeadline")}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-brand-ice/60 px-3 text-sm font-medium text-brand-ink tabular-nums focus:border-brand-royal focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-royal/20"
                />
              </div>

              <div>
                <label
                  htmlFor="search-passengers"
                  className="block text-xs font-semibold text-brand-midnight mb-1.5"
                >
                  Passengers
                </label>
                <div className="relative">
                  <Users className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-brand-slate" />
                  <select
                    id="search-passengers"
                    {...form.register("passengers", {
                      valueAsNumber: true,
                      onChange: (e) => {
                        const nextPax = Number(e.target.value) || 1;
                        runSearch({ ...form.getValues(), passengers: nextPax });
                      },
                    })}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-brand-ice/60 pl-9 pr-3 text-sm font-medium text-brand-ink focus:border-brand-royal focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-royal/20"
                  >
                    {[1, 2, 3, 4, 5, 6].map((count) => (
                      <option key={count} value={count}>
                        {count} {count === 1 ? "Passenger" : "Passengers"}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="search-preference"
                  className="block text-xs font-semibold text-brand-midnight mb-1.5"
                >
                  Travel Preference
                </label>
                <select
                  id="search-preference"
                  {...form.register("preference", {
                    onChange: (e) => {
                      const nextPref = e.target.value as TravelPreference;
                      runSearch({ ...form.getValues(), preference: nextPref });
                    },
                  })}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-brand-ice/60 px-3 text-sm font-medium text-brand-ink focus:border-brand-royal focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-royal/20"
                >
                  {PREFERENCE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Quick Presets & Submit */}
            <div className="flex flex-col gap-4 border-t border-slate-100 pt-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-brand-slate">
                  Try sample corridors:
                </span>
                {QUICK_CORRIDOR_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyCorridorPreset(preset.from, preset.to)}
                    className="rounded-full border border-slate-200 bg-brand-ice px-3 py-1 text-xs font-medium text-brand-midnight transition-colors hover:border-brand-royal/40 hover:bg-white"
                  >
                    {preset.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => applyCorridorPreset("Chennai", "Jaipur")}
                  className="rounded-full border border-dashed border-slate-300 bg-white px-3 py-1 text-xs font-medium text-brand-slate transition-colors hover:border-slate-400 hover:text-brand-ink"
                >
                  Chennai → Jaipur (Coming Soon)
                </button>
              </div>

              <Button type="submit" size="lg" className="w-full lg:w-auto">
                <Search className="h-4 w-4" />
                Search Connected Journeys
              </Button>
            </div>
          </form>
        </div>

        {/* Search Results Container */}
        <div className="space-y-4">
          {evaluation.status === "unsupported_coverage" && (
            <div className="rounded-2xl border border-slate-200 bg-brand-ice p-6 sm:p-8">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-2 max-w-2xl">
                  <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand-royal">
                    <Info className="h-4 w-4" />
                    City Coverage Coming Soon
                  </div>
                  <h3 className="text-lg font-semibold text-brand-midnight">
                    Routes between {watchedFrom || "this origin"} and{" "}
                    {watchedTo || "this destination"} aren&apos;t in our sample
                    preview yet.
                  </h3>
                  <p className="text-sm leading-relaxed text-brand-slate">
                    We only show real or clearly marked sample schedules—never
                    made-up routes. Try one of our connected sample journeys
                    like Pune → Delhi, Mumbai → Pune, Nashik → Bengaluru, or
                    Pune → Goa.
                  </p>
                </div>
                <Button
                  variant="outline"
                  onClick={() => applyCorridorPreset("Nashik", "Bengaluru")}
                >
                  Try Sample Trip (Nashik → Bengaluru)
                </Button>
              </div>
            </div>
          )}

          {evaluation.status === "no_feasible_route" && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-6 sm:p-7">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-2 max-w-2xl">
                    <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-rose-800">
                      <AlertTriangle className="h-4 w-4" />
                      No Journeys Match Your Selected Times
                    </div>
                    <h3 className="text-lg font-semibold text-brand-midnight">
                      No sample options between {evaluation.originHub?.city} and{" "}
                      {evaluation.destinationHub?.city} meet all of your timing
                      or stopover filters.
                    </h3>
                    <p className="text-sm leading-relaxed text-slate-700">
                      {evaluation.coverageMessage}
                    </p>
                  </div>
                  <Button variant="outline" onClick={relaxConstraints}>
                    <RotateCcw className="h-4 w-4" />
                    Show All Times
                  </Button>
                </div>
              </div>

              {/* Separated Alternatives with Friendly Delay / Deadline Difference */}
              {evaluation.infeasibleRoutes.length > 0 && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold text-brand-midnight">
                      Closest Available Options Outside Your Filter (
                      {evaluation.infeasibleRoutes.length})
                    </h4>
                    <span className="text-xs text-brand-slate">
                      Shown separately so you can see how close each option is
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3.5">
                    {evaluation.infeasibleRoutes.map((inf) => (
                      <div
                        key={inf.id}
                        className="rounded-2xl border border-slate-200 bg-brand-ice/60 p-5 space-y-3"
                      >
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge variant="missed">Outside filter</Badge>
                              {inf.deadlineShortfallMinutes !== null && (
                                <Badge variant="high_risk">
                                  Arrives{" "}
                                  {formatDurationMinutes(
                                    inf.deadlineShortfallMinutes
                                  )}{" "}
                                  after your deadline
                                </Badge>
                              )}
                              <Badge variant="demo">Sample Fare</Badge>
                            </div>
                            <h5 className="text-base font-semibold text-brand-midnight">
                              {inf.modeCombinationLabel} ({inf.viaSummary})
                            </h5>
                          </div>

                          <div className="flex items-center gap-6 tabular-nums">
                            <div>
                              <span className="block text-[11px] text-brand-slate">
                                Arrives ({inf.arrivalDateISO})
                              </span>
                              <span className="text-sm font-semibold text-brand-midnight">
                                {inf.finalArrivalFormatted}
                              </span>
                            </div>
                            <div className="text-right">
                              <span className="block text-[11px] text-brand-slate">
                                Group Est. ({inf.passengers} pax)
                              </span>
                              <span className="text-base font-bold text-brand-midnight">
                                {formatINR(inf.totalGroupCostINR)}
                              </span>
                            </div>
                          </div>
                        </div>

                        <ul className="space-y-1 border-t border-slate-200/80 pt-2.5 text-xs text-rose-800">
                          {inf.infeasibilityReasons.map((reason) => (
                            <li key={reason}>• {reason}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {evaluation.status === "matched" && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-brand-slate">
                  Showing{" "}
                  <span className="font-semibold text-brand-midnight">
                    {evaluation.routes.length} feasible interconnected{" "}
                    {evaluation.routes.length === 1 ? "option" : "options"}
                  </span>{" "}
                  for{" "}
                  <span className="font-semibold text-brand-midnight">
                    {evaluation.originHub?.city} →{" "}
                    {evaluation.destinationHub?.city}
                  </span>{" "}
                  on{" "}
                  <span className="font-mono text-xs font-semibold text-brand-midnight">
                    {evaluation.departureDateISO}
                  </span>{" "}
                  ({evaluation.passengers}{" "}
                  {evaluation.passengers === 1 ? "traveller" : "travellers"})
                </p>
                <span className="text-xs text-brand-slate">
                  Illustrative schedules &amp; fares for demonstration
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4">
                {evaluation.routes.map((route, idx) => {
                  const isExpanded = expandedRouteId === route.id;

                  return (
                    <div
                      key={route.id}
                      className={cn(
                        "rounded-2xl border bg-white p-5 transition-all sm:p-6",
                        idx === 0
                          ? "border-brand-royal/35 shadow-card"
                          : "border-slate-200 shadow-subtle"
                      )}
                    >
                      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                        {/* Left: Route Identity & Mode Chain */}
                        <div className="space-y-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            {route.recommendedBadge && (
                              <Badge variant={idx === 0 ? "default" : "teal"}>
                                <Sparkles className="h-3 w-3" />
                                {route.recommendedBadge}
                              </Badge>
                            )}
                            {route.deadlineBufferMinutes !== null && (
                              <Badge variant="safe">
                                Arrives{" "}
                                {formatDurationMinutes(
                                  route.deadlineBufferMinutes
                                )}{" "}
                                before deadline
                              </Badge>
                            )}
                            {!route.isDirectAvailable && (
                              <Badge variant="outline">
                                Multi-Hop Hub Discovery
                              </Badge>
                            )}
                            <Badge variant="demo">Illustrative Demo</Badge>
                          </div>

                          <div>
                            <h3 className="text-lg font-semibold text-brand-midnight">
                              {route.modeCombinationLabel}
                            </h3>
                            <p className="text-xs font-medium text-brand-slate">
                              {route.viaSummary} • Arrives {route.arrivalDateISO}{" "}
                              ({route.finalArrivalFormatted})
                            </p>
                          </div>

                          {/* Leg Chips */}
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {route.legs.map((leg, legIdx) => (
                              <React.Fragment key={leg.id}>
                                <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-brand-ice px-2.5 py-1 text-xs font-medium text-brand-ink">
                                  <TransportModeIcon
                                    mode={leg.mode}
                                    className="text-brand-royal"
                                  />
                                  <span>
                                    {leg.fromCode} → {leg.toCode}
                                  </span>
                                </span>
                                {legIdx < route.legs.length - 1 && (
                                  <span
                                    className="text-xs font-semibold text-slate-400"
                                    aria-hidden="true"
                                  >
                                    +
                                  </span>
                                )}
                              </React.Fragment>
                            ))}
                          </div>
                        </div>

                        {/* Right: Key Quantitative Metrics */}
                        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4 lg:border-t-0 lg:pt-0 lg:justify-end">
                          <div className="grid w-full grid-cols-3 gap-3 sm:w-auto sm:gap-7">
                            <div>
                              <span className="block text-[11px] font-medium uppercase tracking-wider text-brand-slate">
                                Duration
                              </span>
                              <span className="text-base font-semibold text-brand-midnight tabular-nums">
                                {formatDurationMinutes(
                                  route.totalDurationMinutes
                                )}
                              </span>
                              <span className="block text-[11px] text-brand-slate tabular-nums">
                                {route.transferCount}{" "}
                                {route.transferCount === 1
                                  ? "change"
                                  : "changes"}
                              </span>
                            </div>

                            <div>
                              <span className="block text-[11px] font-medium uppercase tracking-wider text-brand-slate">
                                Min Buffer
                              </span>
                              <span className="text-base font-semibold text-emerald-700 tabular-nums">
                                +{route.minimumTransferMarginMinutes}m
                              </span>
                              <span className="block text-[11px] text-brand-slate tabular-nums">
                                {route.totalDistanceKm} km
                              </span>
                            </div>

                            <div>
                              <span className="block text-[11px] font-medium uppercase tracking-wider text-brand-slate">
                                Group Total
                              </span>
                              <span className="text-lg font-bold text-brand-midnight tabular-nums">
                                {formatINR(route.totalGroupCostINR)}
                              </span>
                              {route.passengers > 1 && (
                                <span className="block text-[11px] text-brand-slate tabular-nums">
                                  ~{formatINR(route.averageCostPerPassengerINR)}{" "}
                                  / pax
                                </span>
                              )}
                            </div>
                          </div>

                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setExpandedRouteId(isExpanded ? null : route.id)
                            }
                            aria-expanded={isExpanded}
                          >
                            {isExpanded ? (
                              <>
                                Hide Legs <ChevronUp className="h-4 w-4" />
                              </>
                            ) : (
                              <>
                                Inspect Legs <ChevronDown className="h-4 w-4" />
                              </>
                            )}
                          </Button>
                        </div>
                      </div>

                      {/* Expandable Leg-by-Leg Timeline */}
                      {isExpanded && (
                        <div className="mt-5 border-t border-slate-200/80 pt-5">
                          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                            {route.legSchedules.map((sched, legIndex) => (
                              <div
                                key={sched.leg.id}
                                className="rounded-xl border border-slate-200/80 bg-brand-ice/70 p-3.5 space-y-2"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-midnight">
                                    <TransportModeIcon
                                      mode={sched.leg.mode}
                                      className="text-brand-royal"
                                    />
                                    Leg {legIndex + 1} •{" "}
                                    {getTransportModeLabel(sched.leg.mode)}
                                  </span>
                                  <span className="text-xs font-semibold text-brand-midnight tabular-nums">
                                    {formatINR(sched.groupLegFareINR)}
                                  </span>
                                </div>
                                <p className="text-xs font-medium text-brand-ink">
                                  {sched.leg.fromStation} ({sched.leg.fromCode})
                                  → {sched.leg.toStation} ({sched.leg.toCode})
                                </p>
                                <div className="flex items-center justify-between text-[11px] text-brand-slate tabular-nums">
                                  <span>
                                    {sched.departureFormatted} –{" "}
                                    {sched.arrivalFormatted}
                                  </span>
                                  <span>
                                    {formatDurationMinutes(
                                      sched.leg.durationMinutes
                                    )}
                                  </span>
                                </div>
                                <p className="text-[10px] font-medium text-brand-tealAccessible">
                                  {sched.departureDateISO} •{" "}
                                  {sched.pricingAllocationNote}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Optional Inspection of Excluded Corridor Options */}
              {evaluation.infeasibleRoutes.length > 0 && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setShowFilteredOut((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-slate hover:text-brand-midnight"
                  >
                    {showFilteredOut ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                    {showFilteredOut ? "Hide" : "Show"}{" "}
                    {evaluation.infeasibleRoutes.length} excluded corridor{" "}
                    {evaluation.infeasibleRoutes.length === 1
                      ? "option"
                      : "options"}{" "}
                    (missed departure window, stopover, or deadline)
                  </button>

                  {showFilteredOut && (
                    <div className="mt-3 grid grid-cols-1 gap-2.5">
                      {evaluation.infeasibleRoutes.map((inf) => (
                        <div
                          key={inf.id}
                          className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 bg-brand-ice/60 px-4 py-3 text-xs sm:flex-row sm:items-center"
                        >
                          <div>
                            <span className="font-semibold text-brand-midnight">
                              {inf.modeCombinationLabel}
                            </span>{" "}
                            <span className="text-brand-slate">
                              ({inf.viaSummary})
                            </span>
                            <p className="text-rose-700 mt-0.5">
                              {inf.infeasibilityReasons.join(" • ")}
                            </p>
                          </div>
                          <span className="font-mono font-semibold text-brand-slate tabular-nums">
                            {formatINR(inf.totalGroupCostINR)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
