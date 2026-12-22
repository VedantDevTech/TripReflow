"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeftRight,
  BookmarkCheck,
  BookmarkPlus,
  Clock,
  History,
  Info,
  Loader2,
  MapPin,
  Plane,
  Star,
  TrainFront,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { buildCandidateRouteMap } from "@/components/maps/corridor-presets";
import { JourneyGeoMap } from "@/components/maps/journey-geo-map";
import type {
  MapRouteSegment,
  MapStationMarker,
} from "@/components/maps/map-types";
import { DEMO_SEARCH_ROUTES } from "@/data/demo/search-routes";
import { DEMO_STATIONS, findStationWithCoordinates } from "@/data/demo/stations";
import {
  searchAndRankDemoRoutes,
  suggestLocations,
} from "@/features/routing/route-engine";
import { accountApiFetch, generateClientRecordId } from "@/lib/account/client";
import {
  createCustomPinLocation,
  type StructuredGeoLocation,
} from "@/lib/providers/geocoding";
import type {
  FavouriteDestinationRecord,
  RecentSearchRecord,
  SavedJourneyRecord,
} from "@/types/account";
import type {
  CandidateRoute,
  EvaluatedCandidateRoute,
  SearchModeFilter,
  TravelPreference,
} from "@/types/journey";
import type { RailKitSearchResult } from "@/lib/providers/railkit-rail";
import type {
  FlightCabinClassCode,
  SerpApiFlightSearchResult,
} from "@/lib/providers/serpapi-flights";
import {
  DEFAULT_FLIGHT_TRANSFER_BUFFERS,
  buildDoorToDoorFlightRoute,
} from "@/features/routing/flight-multimodal";
import { cn, formatDurationMinutes, formatINR } from "@/lib/utils";

interface PlanJourneyWorkspaceProps {
  mode: "authenticated" | "guest";
  initialFavourites?: FavouriteDestinationRecord[];
  initialRecentSearches?: RecentSearchRecord[];
  defaultBudgetINR?: number;
}

export function PlanJourneyWorkspace({
  mode,
  initialFavourites = [],
  initialRecentSearches = [],
  defaultBudgetINR,
}: PlanJourneyWorkspaceProps) {
  const [fromInput, setFromInput] = React.useState("Pune Junction");
  const [toInput, setToInput] = React.useState("New Delhi");
  const [departureDate, setDepartureDate] = React.useState("2026-12-21");
  const [departureTime, setDepartureTime] = React.useState("06:00");
  const [passengers, setPassengers] = React.useState(1);
  const [modeFilter, setModeFilter] = React.useState<SearchModeFilter>("all");
  const [preference, setPreference] =
    React.useState<TravelPreference>("best_overall");
  const [deadlineDate, setDeadlineDate] = React.useState("");
  const [deadlineTime, setDeadlineTime] = React.useState("");
  const [viaStop, setViaStop] = React.useState("");
  const [selectedRouteId, setSelectedRouteId] = React.useState<string | null>(
    null
  );

  // Persistent Favourites & Recent Searches (authenticated users backed by DynamoDB)
  const [favourites, setFavourites] =
    React.useState<FavouriteDestinationRecord[]>(initialFavourites);
  const [recentSearches, setRecentSearches] =
    React.useState<RecentSearchRecord[]>(initialRecentSearches);
  const [savingRouteId, setSavingRouteId] = React.useState<string | null>(null);
  const [savedRouteKeys, setSavedRouteKeys] = React.useState<Set<string>>(
    () => new Set()
  );
  // Explicit user-triggered RailKit live schedule state (authenticated only — never runs in guest demo or autocomplete)
  const [railKitLoading, setRailKitLoading] = React.useState(false);
  const [railKitQuotaText, setRailKitQuotaText] = React.useState<string | null>(null);
  const [railKitConfigured, setRailKitConfigured] = React.useState<boolean | null>(null);
  const [railKitResult, setRailKitResult] =
    React.useState<RailKitSearchResult | null>(null);
  const [liveRailRoutes, setLiveRailRoutes] = React.useState<CandidateRoute[]>(
    []
  );
  // Explicit user-triggered SerpApi flight search state (authenticated only — never runs in guest demo or autocomplete)
  const [flightLoading, setFlightLoading] = React.useState(false);
  const [flightCabinClass, setFlightCabinClass] =
    React.useState<FlightCabinClassCode>(1);
  const [flightQuotaText, setFlightQuotaText] = React.useState<string | null>(
    null
  );
  const [flightConfigured, setFlightConfigured] = React.useState<
    boolean | null
  >(null);
  const [flightResult, setFlightResult] =
    React.useState<SerpApiFlightSearchResult | null>(null);
  const [liveFlightRoutes, setLiveFlightRoutes] = React.useState<
    CandidateRoute[]
  >([]);
  const [notice, setNotice] = React.useState<{
    tone: "success" | "info" | "error";
    text: string;
    href?: string;
    hrefLabel?: string;
  } | null>(null);

  // Manual custom map pin support (prevents silent substitution!)
  const [pinDropRole, setPinDropRole] = React.useState<
    "origin" | "destination" | null
  >(null);
  const [customOriginPin, setCustomOriginPin] =
    React.useState<StructuredGeoLocation | null>(null);
  const [customDestPin, setCustomDestPin] =
    React.useState<StructuredGeoLocation | null>(null);

  const fromSuggestions = React.useMemo(
    () => suggestLocations(DEMO_STATIONS, fromInput, 6),
    [fromInput]
  );
  const toSuggestions = React.useMemo(
    () => suggestLocations(DEMO_STATIONS, toInput, 6),
    [toInput]
  );

  const evaluation = React.useMemo(
    () =>
      searchAndRankDemoRoutes({
        stations: DEMO_STATIONS,
        catalog: [...liveFlightRoutes, ...liveRailRoutes, ...DEMO_SEARCH_ROUTES],
        fromInput,
        toInput,
        modeFilter,
        preference,
        departureDateISO: departureDate,
        departureTime24: departureTime,
        arrivalDeadlineDateISO: deadlineDate || undefined,
        arrivalDeadline24: deadlineTime || undefined,
        viaStop: viaStop.trim() || undefined,
        passengers,
        maxBudgetINR:
          defaultBudgetINR && defaultBudgetINR > 0
            ? undefined
            : undefined,
        enableGraphDiscovery: true,
      }),
    [
      liveFlightRoutes,
      liveRailRoutes,
      fromInput,
      toInput,
      modeFilter,
      preference,
      departureDate,
      departureTime,
      deadlineDate,
      deadlineTime,
      viaStop,
      passengers,
      defaultBudgetINR,
    ]
  );

  // Load non-sensitive RailKit readiness & monthly quota snapshot (0 external API calls!)
  React.useEffect(() => {
    if (mode !== "authenticated") return;
    let cancelled = false;
    fetch("/api/rail/trains?status=true", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            config?: { configured?: boolean; disabled?: boolean };
            quota?: { usedCount?: number; monthlyLimit?: number; remainingCount?: number };
          } | null
        ) => {
          if (cancelled || !data) return;
          setRailKitConfigured(
            Boolean(data.config?.configured && !data.config?.disabled)
          );
          if (data.quota) {
            setRailKitQuotaText(
              `${data.quota.usedCount ?? 0}/${data.quota.monthlyLimit ?? 50} used this month`
            );
          }
        }
      )
      .catch(() => {
        // Ignore status check failures quietly
      });
    return () => {
      cancelled = true;
    };
  }, [mode]);

  // Load non-sensitive SerpApi flight readiness & quota snapshot (0 credits used!)
  React.useEffect(() => {
    if (mode !== "authenticated") return;
    let cancelled = false;
    fetch("/api/flights/search?status=true", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            config?: { configured?: boolean; disabled?: boolean };
            quota?: {
              effectiveUsedCount?: number;
              monthlyLimit?: number;
              externalUsedOffset?: number;
            };
          } | null
        ) => {
          if (cancelled || !data) return;
          setFlightConfigured(
            Boolean(data.config?.configured && !data.config?.disabled)
          );
          if (data.quota) {
            const extNote =
              (data.quota.externalUsedOffset ?? 0) > 0
                ? ` (incl. ${data.quota.externalUsedOffset} external)`
                : "";
            setFlightQuotaText(
              `${data.quota.effectiveUsedCount ?? 0}/${data.quota.monthlyLimit ?? 250} used${extNote}`
            );
          }
        }
      )
      .catch(() => {
        // Ignore status check failures quietly
      });
    return () => {
      cancelled = true;
    };
  }, [mode]);

  const handleFetchLiveFlights = async () => {
    if (mode !== "authenticated") return;
    const rawFrom =
      evaluation.originHub?.category === "airport"
        ? evaluation.originHub.code
        : evaluation.originHub?.nearbyHubCodes?.find((c) =>
            DEMO_STATIONS.some(
              (s) => s.category === "airport" && s.code === c
            )
          ) ?? fromInput.trim().toUpperCase();
    const rawTo =
      evaluation.destinationHub?.category === "airport"
        ? evaluation.destinationHub.code
        : evaluation.destinationHub?.nearbyHubCodes?.find((c) =>
            DEMO_STATIONS.some(
              (s) => s.category === "airport" && s.code === c
            )
          ) ?? toInput.trim().toUpperCase();

    if (
      !/^[A-Z]{3}$/.test(rawFrom) ||
      !/^[A-Z]{3}$/.test(rawTo) ||
      rawFrom === rawTo
    ) {
      setNotice({
        tone: "info",
        text: "Select valid 3-letter IATA airports (e.g., PNQ and BLR) before checking live flight fares.",
      });
      return;
    }

    setFlightLoading(true);
    setNotice(null);
    try {
      const qs = new URLSearchParams({
        from: rawFrom,
        to: rawTo,
        date: departureDate,
        adults: String(passengers),
        class: String(flightCabinClass),
        trigger: "user",
      });
      const res = await fetch(`/api/flights/search?${qs.toString()}`, {
        cache: "no-store",
      });
      const data = (await res.json()) as SerpApiFlightSearchResult;
      setFlightResult(data);
      if (data.quota) {
        const extNote =
          data.quota.externalUsedOffset > 0
            ? ` (incl. ${data.quota.externalUsedOffset} external)`
            : "";
        setFlightQuotaText(
          `${data.quota.effectiveUsedCount}/${data.quota.monthlyLimit} used${extNote}`
        );
      }
      if (data.ok) {
        const mappedRoutes = data.flights
          .map((f) =>
            buildDoorToDoorFlightRoute({ flight: f })
          )
          .filter((r) => r.isConnectionFeasible && r.hasVerifiedFare)
          .map((r) => r.route);
        setLiveFlightRoutes(mappedRoutes);
        setNotice({
          tone: "success",
          text:
            data.cacheStatus === "cached"
              ? `Loaded ${data.flights.length} cached flight option(s) • 0 credits used.`
              : `Fetched ${data.flights.length} flight option(s) from SerpApi Google Flights (not confirmed bookings or live tracking).`,
        });
      } else {
        setNotice({
          tone: "error",
          text: data.errorMessage ?? "Unable to fetch flight options.",
        });
      }
    } catch {
      setNotice({
        tone: "error",
        text: "Network error while contacting the flight search endpoint.",
      });
    } finally {
      setFlightLoading(false);
    }
  };

  const handleFetchLiveRailKitSchedule = async () => {
    if (mode !== "authenticated") return;
    const fromCode = evaluation.originHub?.category !== "city"
      ? evaluation.originHub?.code
      : fromInput.trim().toUpperCase();
    const toCode = evaluation.destinationHub?.category !== "city"
      ? evaluation.destinationHub?.code
      : toInput.trim().toUpperCase();

    if (!fromCode || !toCode || !/^[A-Z]{2,5}$/.test(fromCode) || !/^[A-Z]{2,5}$/.test(toCode)) {
      setNotice({
        tone: "info",
        text: "Select exact railway stations (2–5 letter codes like PUNE and CSMT) before checking live RailKit schedules.",
      });
      return;
    }

    setRailKitLoading(true);
    setNotice(null);
    try {
      const qs = new URLSearchParams({
        from: fromCode,
        to: toCode,
        date: departureDate,
        trigger: "user",
      });
      const res = await fetch(`/api/rail/trains?${qs.toString()}`, {
        cache: "no-store",
      });
      const data = (await res.json()) as RailKitSearchResult;
      setRailKitResult(data);
      if (data.quota) {
        setRailKitQuotaText(
          `${data.quota.usedCount}/${data.quota.monthlyLimit} used this month`
        );
      }
      if (data.ok) {
        setLiveRailRoutes(data.routes);
        setNotice({
          tone: "success",
          text:
            data.cacheStatus === "cached"
              ? `Loaded ${data.trains.length} cached RailKit schedule(s) (${data.excludedNonOperatingCount} excluded non-operating) • 0 quota used.`
              : `Fetched ${data.trains.length} RailKit schedule(s) (${data.excludedNonOperatingCount} excluded non-operating) • Fares & live status not included on this endpoint.`,
        });
      } else {
        setNotice({
          tone: "error",
          text: data.errorMessage ?? "Unable to fetch live RailKit schedule.",
        });
      }
    } catch {
      setNotice({
        tone: "error",
        text: "Network error while contacting the RailKit schedule endpoint.",
      });
    } finally {
      setRailKitLoading(false);
    }
  };

  const activeRoute =
    evaluation.routes.find((r) => r.id === selectedRouteId) ??
    evaluation.routes[0] ??
    evaluation.nearbyAlternatives[0]?.route ??
    null;

  const plannerMapData = React.useMemo(() => {
    if (customOriginPin || customDestPin) {
      const markers: MapStationMarker[] = [];
      const segments: MapRouteSegment[] = [];
      const oHub =
        customOriginPin ??
        (evaluation.originHub?.latitude !== undefined
          ? {
              id: evaluation.originHub.id,
              name: evaluation.originHub.name,
              latitude: evaluation.originHub.latitude!,
              longitude: evaluation.originHub.longitude!,
              stationCode: evaluation.originHub.code,
            }
          : null);
      const dHub =
        customDestPin ??
        (evaluation.destinationHub?.latitude !== undefined
          ? {
              id: evaluation.destinationHub.id,
              name: evaluation.destinationHub.name,
              latitude: evaluation.destinationHub.latitude!,
              longitude: evaluation.destinationHub.longitude!,
              stationCode: evaluation.destinationHub.code,
            }
          : null);

      if (oHub) {
        markers.push({
          id: oHub.id,
          name: oHub.name,
          code: oHub.stationCode,
          latitude: oHub.latitude,
          longitude: oHub.longitude,
          role: customOriginPin ? "custom_pin" : "origin",
          subtitle: customOriginPin ? "Manual Origin Map Pin" : "Origin",
        });
      }
      if (dHub) {
        markers.push({
          id: dHub.id,
          name: dHub.name,
          code: dHub.stationCode,
          latitude: dHub.latitude,
          longitude: dHub.longitude,
          role: customDestPin ? "custom_pin" : "destination",
          subtitle: customDestPin
            ? "Manual Destination Map Pin"
            : "Destination",
        });
      }
      if (oHub && dHub) {
        segments.push({
          id: "custom-pin-arc",
          label: `${oHub.name} → ${dHub.name} (Custom Pin Schematic)`,
          fromLat: oHub.latitude,
          fromLon: oHub.longitude,
          toLat: dHub.latitude,
          toLon: dHub.longitude,
          style: "alternative_route",
          detail:
            "Custom map coordinates require road/transit provider routing",
        });
      }
      return { markers, segments };
    }

    if (activeRoute) {
      return buildCandidateRouteMap(activeRoute);
    }

    const fallbackPune = findStationWithCoordinates("PUNE")!;
    const fallbackDelhi = findStationWithCoordinates("NDLS")!;
    return {
      markers: [
        {
          id: fallbackPune.id,
          name: fallbackPune.name,
          code: fallbackPune.code,
          latitude: fallbackPune.latitude!,
          longitude: fallbackPune.longitude!,
          role: "origin" as const,
        },
        {
          id: fallbackDelhi.id,
          name: fallbackDelhi.name,
          code: fallbackDelhi.code,
          latitude: fallbackDelhi.latitude!,
          longitude: fallbackDelhi.longitude!,
          role: "destination" as const,
        },
      ],
      segments: [],
    };
  }, [
    activeRoute,
    customOriginPin,
    customDestPin,
    evaluation.originHub,
    evaluation.destinationHub,
  ]);

  const handleDropCustomPin = (
    lat: number,
    lon: number,
    role: "origin" | "destination"
  ) => {
    const created = createCustomPinLocation({
      latitude: lat,
      longitude: lon,
      role,
    });
    if (!created) return;
    if (role === "origin") {
      setCustomOriginPin(created);
      setFromInput(created.name);
    } else {
      setCustomDestPin(created);
      setToInput(created.name);
    }
    setPinDropRole(null);
  };

  const handleRecordSearchHistory = async () => {
    if (!evaluation.originHub || !evaluation.destinationHub) return;
    const payload = {
      searchId: generateClientRecordId("srch"),
      originCode: evaluation.originHub.code,
      originName: evaluation.originHub.name,
      destinationCode: evaluation.destinationHub.code,
      destinationName: evaluation.destinationHub.name,
      intermediateStopCodes: viaStop.trim() ? [viaStop.trim()] : [],
      departureDateISO: departureDate,
      departureTime24: departureTime,
      passengers,
      preference,
      modeFilter,
    };

    if (mode === "guest") {
      setRecentSearches((prev) => [
        {
          ...payload,
          ownerSub: "GUEST_DEMO_ISOLATED",
          searchedAtISO: new Date().toISOString(),
        },
        ...prev.slice(0, 7),
      ]);
      setNotice({
        tone: "info",
        text: "Search added to Guest Demo session history.",
      });
      return;
    }

    const res = await accountApiFetch<{ search: RecentSearchRecord }>(
      "/api/account/searches",
      { method: "POST", body: payload }
    );
    if (res.ok && res.data?.search) {
      setRecentSearches((prev) => [res.data!.search, ...prev.slice(0, 14)]);
      setNotice({ tone: "success", text: "Search saved to your history." });
    } else {
      setNotice({
        tone: "error",
        text: res.message ?? "Could not save search history right now.",
      });
    }
  };

  const handleDeleteSearch = async (s: RecentSearchRecord) => {
    if (mode === "guest") {
      setRecentSearches((prev) => prev.filter((x) => x.searchId !== s.searchId));
      return;
    }
    const res = await accountApiFetch(
      `/api/account/searches?searchId=${encodeURIComponent(
        s.searchId
      )}&searchedAtISO=${encodeURIComponent(s.searchedAtISO)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setRecentSearches((prev) => prev.filter((x) => x.searchId !== s.searchId));
    }
  };

  const handleClearAllSearches = async () => {
    if (mode === "guest") {
      setRecentSearches([]);
      return;
    }
    const res = await accountApiFetch("/api/account/searches?clearAll=1", {
      method: "DELETE",
    });
    if (res.ok) {
      setRecentSearches([]);
      setNotice({ tone: "success", text: "Cleared your search history." });
    }
  };

  const handleToggleFavouriteStation = async (role: "origin" | "destination") => {
    const hub = role === "origin" ? evaluation.originHub : evaluation.destinationHub;
    if (!hub) return;

    const existing = favourites.find((f) => f.locationId === hub.id);
    if (existing) {
      if (mode === "authenticated") {
        await accountApiFetch(
          `/api/account/favourites?locationId=${encodeURIComponent(hub.id)}`,
          { method: "DELETE" }
        );
      }
      setFavourites((prev) => prev.filter((f) => f.locationId !== hub.id));
      setNotice({
        tone: "info",
        text: `Removed ${hub.name} from favourites.`,
      });
      return;
    }

    const favPayload = {
      locationId: hub.id,
      name: hub.name,
      city: hub.city,
      stationCode: hub.code,
      category: hub.category,
      tag: "frequent" as const,
    };

    if (mode === "guest") {
      const nowISO = new Date().toISOString();
      setFavourites((prev) => [
        {
          ...favPayload,
          ownerSub: "GUEST_DEMO_ISOLATED",
          createdAtISO: nowISO,
          updatedAtISO: nowISO,
        },
        ...prev,
      ]);
      setNotice({
        tone: "info",
        text: `Starred ${hub.name} in Guest Demo session.`,
      });
      return;
    }

    const res = await accountApiFetch<{ favourite: FavouriteDestinationRecord }>(
      "/api/account/favourites",
      { method: "POST", body: favPayload }
    );
    if (res.ok && res.data?.favourite) {
      setFavourites((prev) => [res.data!.favourite, ...prev]);
      setNotice({
        tone: "success",
        text: `Saved ${hub.name} to your favourite destinations.`,
      });
    } else {
      setNotice({
        tone: "error",
        text: res.message ?? "Could not save favourite station.",
      });
    }
  };

  const handleSaveFavouriteRoute = async () => {
    if (!evaluation.originHub || !evaluation.destinationHub) return;
    const locId = `route-${evaluation.originHub.code.toLowerCase()}-${evaluation.destinationHub.code.toLowerCase()}`;
    const existing = favourites.find((f) => f.locationId === locId);
    if (existing) {
      if (mode === "authenticated") {
        await accountApiFetch(
          `/api/account/favourites?locationId=${encodeURIComponent(locId)}`,
          { method: "DELETE" }
        );
      }
      setFavourites((prev) => prev.filter((f) => f.locationId !== locId));
      setNotice({ tone: "info", text: "Removed route from favourites." });
      return;
    }

    const payload = {
      locationId: locId,
      name: `${evaluation.originHub.city} → ${evaluation.destinationHub.city}`,
      city: evaluation.destinationHub.city,
      stationCode: `${evaluation.originHub.code}→${evaluation.destinationHub.code}`,
      category: "route" as const,
      tag: "frequent" as const,
      routeOriginName: evaluation.originHub.name,
      routeOriginCode: evaluation.originHub.code,
      routeDestinationName: evaluation.destinationHub.name,
      routeDestinationCode: evaluation.destinationHub.code,
    };

    if (mode === "guest") {
      const nowISO = new Date().toISOString();
      setFavourites((prev) => [
        {
          ...payload,
          ownerSub: "GUEST_DEMO_ISOLATED",
          createdAtISO: nowISO,
          updatedAtISO: nowISO,
        },
        ...prev,
      ]);
      setNotice({ tone: "info", text: "Route starred in Guest Demo session." });
      return;
    }

    const res = await accountApiFetch<{ favourite: FavouriteDestinationRecord }>(
      "/api/account/favourites",
      { method: "POST", body: payload }
    );
    if (res.ok && res.data?.favourite) {
      setFavourites((prev) => [res.data!.favourite, ...prev]);
      setNotice({ tone: "success", text: "Saved route to your favourites." });
    }
  };

  const handleSaveJourney = async (route: EvaluatedCandidateRoute) => {
    const idempotencyKey = `${route.id}:${route.departureDateISO}:${route.firstDepartureOffsetMinutes}:${route.passengers}`;
    if (savedRouteKeys.has(idempotencyKey)) {
      setNotice({
        tone: "info",
        text: "This itinerary is already saved in My Journeys.",
        href: "/journeys",
        hrefLabel: "Open My Journeys",
      });
      return;
    }

    if (mode === "guest") {
      setSavedRouteKeys((prev) => new Set(prev).add(idempotencyKey));
      setNotice({
        tone: "info",
        text: "Sign in to save itineraries permanently to your private Amazon DynamoDB account.",
      });
      return;
    }

    setSavingRouteId(route.id);
    setNotice(null);
    try {
      const firstLeg = route.legSchedules[0];
      const lastLeg = route.legSchedules[route.legSchedules.length - 1];
      const journeyId = generateClientRecordId("jrn");

      const journeyPayload = {
        journeyId,
        title: `${route.originCity} → ${route.destinationCity} (${route.modeCombinationLabel})`.slice(
          0,
          160
        ),
        originName: firstLeg?.leg.fromStation ?? route.originCity,
        originCode: firstLeg?.leg.fromCode ?? "ORG",
        destinationName: lastLeg?.leg.toStation ?? route.destinationCity,
        destinationCode: lastLeg?.leg.toCode ?? "DST",
        departureDateISO: route.departureDateISO,
        departureTime24: firstLeg?.leg.departureTime24 ?? departureTime,
        arrivalDateISO: route.arrivalDateISO,
        arrivalTime24: lastLeg?.leg.arrivalTime24 ?? "23:59",
        status: "saved" as const,
        riskStatus:
          route.minimumTransferMarginMinutes >= 25
            ? ("safe" as const)
            : ("tight" as const),
        remainingTransferBufferMinutes: route.minimumTransferMarginMinutes,
        estimatedTotalExpenseINR: route.totalGroupCostINR,
        resilienceScore:
          route.reliability === "high"
            ? 88
            : route.reliability === "moderate"
              ? 74
              : 58,
        weatherSummary: "Sample timetable — check Weather Intelligence before departure",
        modesSummary: Array.from(new Set(route.legs.map((l) => l.mode))),
        reliability: route.reliability,
        totalDistanceKm: route.totalDistanceKm,
        passengers: route.passengers,
        arrivalDeadlineISO:
          deadlineDate && deadlineTime ? `${deadlineDate} ${deadlineTime}` : undefined,
        optimizationPreference: preference,
        dataSourceStatus:
          route.id.startsWith("railkit-") || route.id.startsWith("serpapi-")
            ? ("scheduled" as const)
            : ("simulated" as const),
        dataFreshnessLabel: route.id.startsWith("railkit-")
          ? "RailKit provider schedule (fare & live status unverified)"
          : route.id.startsWith("serpapi-")
            ? "SerpApi flight search snapshot (not confirmed booking)"
            : "Illustrative schedule dataset",
        intermediateStops: route.intermediateHubs ?? [],
        idempotencyKey,
      };

      const segmentsPayload = route.legSchedules.map((ls, idx) => ({
        journeyId,
        segmentId: `${journeyId}-seg-${idx + 1}`,
        sequence: idx + 1,
        mode: ls.leg.mode,
        operatorName: ls.leg.operator,
        serviceCode: ls.leg.serviceCode,
        fromName: ls.leg.fromStation,
        fromCode: ls.leg.fromCode,
        toName: ls.leg.toStation,
        toCode: ls.leg.toCode,
        scheduledDepartureISO: `${ls.departureDateISO}T${ls.leg.departureTime24}:00`,
        predictedDepartureISO: `${ls.departureDateISO}T${ls.leg.departureTime24}:00`,
        scheduledArrivalISO: `${ls.arrivalDateISO}T${ls.leg.arrivalTime24}:00`,
        predictedArrivalISO: `${ls.arrivalDateISO}T${ls.leg.arrivalTime24}:00`,
        delayMinutes: 0,
        durationMinutes: ls.leg.durationMinutes,
        estimatedCostINR: ls.groupLegFareINR,
        status: "upcoming" as const,
      }));

      const res = await accountApiFetch<{
        duplicate?: boolean;
        journey?: SavedJourneyRecord;
      }>("/api/account/journeys", {
        method: "POST",
        body: { journey: journeyPayload, segments: segmentsPayload },
      });

      if (!res.ok) {
        setNotice({
          tone: "error",
          text: res.message ?? "Could not save journey.",
        });
        return;
      }

      setSavedRouteKeys((prev) => new Set(prev).add(idempotencyKey));
      setNotice({
        tone: res.data?.duplicate ? "info" : "success",
        text: res.data?.duplicate
          ? "This itinerary was already saved in My Journeys."
          : "Journey and all legs saved to My Journeys.",
        href: "/journeys",
        hrefLabel: "View My Journeys",
      });
    } finally {
      setSavingRouteId(null);
    }
  };

  const originIsFav = Boolean(
    evaluation.originHub &&
      favourites.some((f) => f.locationId === evaluation.originHub!.id)
  );
  const destIsFav = Boolean(
    evaluation.destinationHub &&
      favourites.some((f) => f.locationId === evaluation.destinationHub!.id)
  );
  const routeFavId =
    evaluation.originHub && evaluation.destinationHub
      ? `route-${evaluation.originHub.code.toLowerCase()}-${evaluation.destinationHub.code.toLowerCase()}`
      : "";
  const routeIsFav = Boolean(
    routeFavId && favourites.some((f) => f.locationId === routeFavId)
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Plan Journey</h1>
          <p className="text-sm text-muted-foreground">
            Connected multi-hop route search across trains, flights, buses, metro, and local rides with interactive maps.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!evaluation.originHub || !evaluation.destinationHub}
            onClick={handleToggleFavouriteRoute}
          >
            <Star
              className={cn(
                "h-3.5 w-3.5",
                routeIsFav && "fill-amber-400 text-amber-500"
              )}
            />
            {routeIsFav ? "Route Starred" : "Star Route"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!evaluation.originHub || !evaluation.destinationHub}
            onClick={handleRecordSearchHistory}
          >
            <History className="h-3.5 w-3.5" />
            Save Search
          </Button>
        </div>
      </div>

      {notice && (
        <div
          role={notice.tone === "error" ? "alert" : "status"}
          className={cn(
            "flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-xs font-medium",
            notice.tone === "success"
              ? "border-emerald-500/30 bg-emerald-500/10"
              : notice.tone === "error"
                ? "border-destructive/30 bg-destructive/10 text-destructive"
                : "border-border bg-card"
          )}
        >
          <span className="inline-flex items-center gap-2">
            <Info className="h-4 w-4 text-primary shrink-0" />
            {notice.text}
            {notice.href && (
              <Link
                href={notice.href}
                className="font-semibold text-primary underline ml-1"
              >
                {notice.hrefLabel}
              </Link>
            )}
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss notice"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Search Form */}
      <div className="rounded-2xl border border-border bg-card p-5 shadow-subtle space-y-4">
        {/* Favourite Quick-Picks */}
        {favourites.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pb-3 border-b border-border text-xs">
            <span className="inline-flex items-center gap-1 font-semibold text-muted-foreground">
              <Star className="h-3.5 w-3.5 text-amber-500 fill-amber-400" />
              Favourites:
            </span>
            {favourites.slice(0, 6).map((fav) => (
              <button
                key={fav.locationId}
                type="button"
                onClick={() => {
                  if (
                    fav.category === "route" &&
                    fav.routeOriginName &&
                    fav.routeDestinationName
                  ) {
                    setFromInput(fav.routeOriginName);
                    setToInput(fav.routeDestinationName);
                  } else {
                    setToInput(fav.name);
                  }
                  setCustomOriginPin(null);
                  setCustomDestPin(null);
                }}
                className="rounded-full border border-border bg-secondary/60 px-2.5 py-1 hover:border-primary hover:text-primary"
              >
                {fav.name}
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-12 items-end">
          <div className="md:col-span-5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="ws-plan-from" className="text-xs font-semibold">
                Origin city, station, or airport
              </label>
              <div className="flex items-center gap-2">
                {evaluation.originHub && (
                  <button
                    type="button"
                    onClick={() => handleToggleFavouriteStation("origin")}
                    aria-label="Toggle favourite origin"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-amber-600"
                  >
                    <Star
                      className={cn(
                        "h-3 w-3",
                        originIsFav && "fill-amber-400 text-amber-500"
                      )}
                    />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setPinDropRole((r) => (r === "origin" ? null : "origin"))
                  }
                  className={cn(
                    "inline-flex items-center gap-1 text-[11px] font-semibold",
                    pinDropRole === "origin"
                      ? "text-rose-600"
                      : "text-primary hover:underline"
                  )}
                >
                  <MapPin className="h-3 w-3" />
                  {pinDropRole === "origin" ? "Cancel Pin" : "Pick on map"}
                </button>
              </div>
            </div>
            <input
              id="ws-plan-from"
              list="ws-from-list"
              value={fromInput}
              onChange={(e) => {
                setFromInput(e.target.value);
                setCustomOriginPin(null);
              }}
              placeholder="e.g. Pune Junction, Pune Airport, Nashik"
              className="h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm"
            />
            <datalist id="ws-from-list">
              {fromSuggestions.map((s) => (
                <option key={s.id} value={s.name}>
                  {s.city} ({s.code})
                </option>
              ))}
            </datalist>
          </div>

          <div className="md:col-span-2 flex justify-center">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setFromInput(toInput);
                setToInput(fromInput);
                setCustomOriginPin(customDestPin);
                setCustomDestPin(customOriginPin);
              }}
              aria-label="Swap origin and destination"
              className="w-full md:w-auto"
            >
              <ArrowLeftRight className="h-4 w-4" />
              <span className="md:hidden">Swap</span>
            </Button>
          </div>

          <div className="md:col-span-5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="ws-plan-to" className="text-xs font-semibold">
                Destination city, station, or airport
              </label>
              <div className="flex items-center gap-2">
                {evaluation.destinationHub && (
                  <button
                    type="button"
                    onClick={() => handleToggleFavouriteStation("destination")}
                    aria-label="Toggle favourite destination"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-amber-600"
                  >
                    <Star
                      className={cn(
                        "h-3 w-3",
                        destIsFav && "fill-amber-400 text-amber-500"
                      )}
                    />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setPinDropRole((r) =>
                      r === "destination" ? null : "destination"
                    )
                  }
                  className={cn(
                    "inline-flex items-center gap-1 text-[11px] font-semibold",
                    pinDropRole === "destination"
                      ? "text-rose-600"
                      : "text-primary hover:underline"
                  )}
                >
                  <MapPin className="h-3 w-3" />
                  {pinDropRole === "destination" ? "Cancel Pin" : "Pick on map"}
                </button>
              </div>
            </div>
            <input
              id="ws-plan-to"
              list="ws-to-list"
              value={toInput}
              onChange={(e) => {
                setToInput(e.target.value);
                setCustomDestPin(null);
              }}
              placeholder="e.g. New Delhi, Bengaluru, Mumbai"
              className="h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm"
            />
            <datalist id="ws-to-list">
              {toSuggestions.map((s) => (
                <option key={s.id} value={s.name}>
                  {s.city} ({s.code})
                </option>
              ))}
            </datalist>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-5">
          <div>
            <label htmlFor="ws-dep-date" className="block text-xs font-semibold mb-1.5">
              Departure date
            </label>
            <input
              id="ws-dep-date"
              type="date"
              value={departureDate}
              onChange={(e) => setDepartureDate(e.target.value)}
              className="h-10 w-full rounded-xl border border-input bg-background px-3 text-xs"
            />
          </div>

          <div>
            <label htmlFor="ws-dep-time" className="block text-xs font-semibold mb-1.5">
              Earliest time
            </label>
            <input
              id="ws-dep-time"
              type="time"
              value={departureTime}
              onChange={(e) => setDepartureTime(e.target.value)}
              className="h-10 w-full rounded-xl border border-input bg-background px-3 text-xs"
            />
          </div>

          <div>
            <label htmlFor="ws-passengers" className="block text-xs font-semibold mb-1.5">
              Travellers
            </label>
            <select
              id="ws-passengers"
              value={passengers}
              onChange={(e) => setPassengers(Number(e.target.value))}
              className="h-10 w-full rounded-xl border border-input bg-background px-3 text-xs"
            >
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? "Traveller" : "Travellers"}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="ws-mode" className="block text-xs font-semibold mb-1.5">
              Mode filter
            </label>
            <select
              id="ws-mode"
              value={modeFilter}
              onChange={(e) => setModeFilter(e.target.value as SearchModeFilter)}
              className="h-10 w-full rounded-xl border border-input bg-background px-3 text-xs"
            >
              <option value="all">All Modes</option>
              <option value="trains">Trains</option>
              <option value="flights">Flights</option>
              <option value="buses">Buses</option>
              <option value="metro">Metro</option>
            </select>
          </div>

          <div>
            <label htmlFor="ws-pref" className="block text-xs font-semibold mb-1.5">
              Priority
            </label>
            <select
              id="ws-pref"
              value={preference}
              onChange={(e) =>
                setPreference(e.target.value as TravelPreference)
              }
              className="h-10 w-full rounded-xl border border-input bg-background px-3 text-xs"
            >
              <option value="best_overall">Best Overall</option>
              <option value="cheapest">Cheapest</option>
              <option value="fastest">Fastest</option>
              <option value="minimum_transfers">Minimum Transfers</option>
              <option value="maximum_rest">Maximum Rest</option>
              <option value="shortest_distance">Shortest Distance</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <div>
            <label htmlFor="ws-via-stop" className="block text-xs font-semibold mb-1.5">
              Intermediate stop (optional)
            </label>
            <input
              id="ws-via-stop"
              type="text"
              value={viaStop}
              onChange={(e) => setViaStop(e.target.value)}
              placeholder="e.g. Kalyan, Mumbai, Thane"
              className="h-10 w-full rounded-xl border border-input bg-background px-3 text-xs"
            />
          </div>

          <div>
            <label htmlFor="ws-deadline-date" className="block text-xs font-semibold mb-1.5">
              Arrival deadline date (optional)
            </label>
            <input
              id="ws-deadline-date"
              type="date"
              value={deadlineDate}
              onChange={(e) => setDeadlineDate(e.target.value)}
              className="h-10 w-full rounded-xl border border-input bg-background px-3 text-xs"
            />
          </div>

          <div>
            <label htmlFor="ws-deadline-time" className="block text-xs font-semibold mb-1.5">
              Arrival deadline time (optional)
            </label>
            <input
              id="ws-deadline-time"
              type="time"
              value={deadlineTime}
              onChange={(e) => setDeadlineTime(e.target.value)}
              className="h-10 w-full rounded-xl border border-input bg-background px-3 text-xs"
            />
          </div>
        </div>

        {/* Explicit User-Triggered Live RailKit Schedule Lookup (Authenticated Only) */}
        {mode === "authenticated" && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/20 bg-primary/5 px-3.5 py-2.5 text-xs">
            <div className="space-y-0.5 min-w-0">
              <p className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                <TrainFront className="h-3.5 w-3.5 text-primary" />
                Live Indian Railways Schedule (RailKit)
                {railKitQuotaText && (
                  <span className="rounded-md bg-background px-2 py-0.5 font-mono text-[10px] font-medium text-muted-foreground border border-border">
                    {railKitQuotaText}
                  </span>
                )}
              </p>
              <p className="text-[11px] text-muted-foreground">
                Manual lookup only (no autocomplete or polling). Returns timetable schedule; fares, live delays &amp; seat availability are not fetched on this endpoint.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={railKitLoading || railKitConfigured === false}
              onClick={handleFetchLiveRailKitSchedule}
              className="shrink-0"
            >
              {railKitLoading ? (
                <>
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  Fetching...
                </>
              ) : railKitConfigured === false ? (
                "RailKit Not Configured"
              ) : (
                "Check Live Rail Schedule"
              )}
            </Button>
          </div>
        )}

        {/* RailKit Data Provenance & Alternative Terminals (never silently substituted) */}
        {railKitResult?.ok && (
          <div className="rounded-xl border border-border bg-secondary/40 px-3.5 py-2.5 text-[11px] space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-primary/10 px-2 py-0.5 font-semibold text-primary">
                Provider Schedule ({railKitResult.cacheStatus === "cached" ? "Cached 24h" : "Live"})
              </span>
              <span className="text-muted-foreground">
                {railKitResult.fromStnCode} → {railKitResult.toStnCode} on {railKitResult.requestedDateISO} • {railKitResult.trains.length} operating train(s)
              </span>
              {railKitResult.excludedNonOperatingCount > 0 && (
                <span className="text-muted-foreground">
                  ({railKitResult.excludedNonOperatingCount} excluded non-operating weekday)
                </span>
              )}
            </div>
            {railKitResult.provenance.lastUpdatedISO && (
              <p className="text-muted-foreground">
                Updated: {new Date(railKitResult.provenance.lastUpdatedISO).toLocaleString()} • Fare &amp; seat availability unverified (schedule endpoint only).
              </p>
            )}
            {railKitResult.alternativeTerminals.length > 0 && (
              <p className="text-muted-foreground">
                <strong>Alternative terminals (not substituted):</strong>{" "}
                {railKitResult.alternativeTerminals
                  .slice(0, 4)
                  .map((t) => `${t.stationCode} (${t.note})`)
                  .join(" • ")}
              </p>
            )}
          </div>
        )}

        {/* Explicit User-Triggered Live Flight Search (SerpApi — Authenticated Only) */}
        {mode === "authenticated" && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-teal/25 bg-brand-teal/5 px-3.5 py-2.5 text-xs">
            <div className="space-y-0.5 min-w-0">
              <p className="inline-flex flex-wrap items-center gap-1.5 font-semibold text-foreground">
                <Plane className="h-3.5 w-3.5 text-brand-teal" />
                Live Flight Fares (SerpApi Google Flights)
                {flightQuotaText && (
                  <span className="rounded-md bg-background px-2 py-0.5 font-mono text-[10px] font-medium text-muted-foreground border border-border">
                    {flightQuotaText}
                  </span>
                )}
              </p>
              <p className="text-[11px] text-muted-foreground">
                Manual search only (no guest demo credits, no polling). Results are search snapshots — not confirmed bookings, live tracking, or guaranteed seats.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <select
                aria-label="Flight cabin class"
                value={flightCabinClass}
                onChange={(e) =>
                  setFlightCabinClass(
                    Number(e.target.value) as FlightCabinClassCode
                  )
                }
                className="h-8 rounded-lg border border-border bg-background px-2 text-[11px]"
              >
                <option value={1}>Economy</option>
                <option value={2}>Premium</option>
                <option value={3}>Business</option>
                <option value={4}>First</option>
              </select>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={flightLoading || flightConfigured === false}
                onClick={handleFetchLiveFlights}
              >
                {flightLoading ? (
                  <>
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    Searching...
                  </>
                ) : flightConfigured === false ? (
                  "Flight API Disabled"
                ) : (
                  "Check Live Flight Fares"
                )}
              </Button>
            </div>
          </div>
        )}

        {/* Upgraded Flight Search Cards with Provenance & Complete Door-to-Door Context */}
        {flightResult?.ok && flightResult.flights.length > 0 && (
          <div className="space-y-2.5 rounded-xl border border-border bg-secondary/35 p-3.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-brand-teal/15 px-2 py-0.5 font-semibold text-brand-teal">
                  Provider Flight Search ({flightResult.cacheStatus === "cached" ? "Cached 6h" : "Live Snapshot"})
                </span>
                <span className="text-muted-foreground">
                  {flightResult.departureAirportCode} → {flightResult.arrivalAirportCode} on {flightResult.outboundDateISO} • {flightResult.adults} adult{flightResult.adults > 1 ? "s" : ""}
                </span>
              </div>
              {flightResult.provenance.lastUpdatedISO && (
                <span className="text-[11px] text-muted-foreground">
                  Fetched: {new Date(flightResult.provenance.lastUpdatedISO).toLocaleString()}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {flightResult.flights.slice(0, 6).map((f) => {
                const doorToDoorMins =
                  f.totalDurationMinutes +
                  DEFAULT_FLIGHT_TRANSFER_BUFFERS.domesticCheckInAndSecurityMinutes +
                  DEFAULT_FLIGHT_TRANSFER_BUFFERS.baggageAndExitMinutes;
                return (
                  <div
                    key={f.id}
                    className="rounded-xl border border-border bg-card p-3 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-foreground">
                          {f.primaryAirline}{" "}
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {f.flightNumbers.join(" / ")}
                          </span>
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {f.cabinClass}
                          {f.legs[0]?.airplane ? ` • ${f.legs[0].airplane}` : ""}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        {f.totalFareINR !== null ? (
                          <p className="font-bold text-primary">
                            {formatINR(f.totalFareINR)}
                          </p>
                        ) : (
                          <p className="text-[11px] font-medium text-amber-600">
                            Fare unavailable
                          </p>
                        )}
                        <p className="text-[10px] text-muted-foreground">
                          {f.adultsCount > 1 ? `Total (${f.adultsCount} adults)` : "Search fare"}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
                      <span className="font-medium">
                        {f.departureAirportCode} {f.departureLocalTime24} →{" "}
                        {f.arrivalAirportCode} {f.arrivalLocalTime24}
                        {f.arrivalDayOffset > 0 ? ` (+${f.arrivalDayOffset}d)` : ""}
                      </span>
                      <span className="text-muted-foreground">
                        {formatDurationMinutes(f.totalDurationMinutes)} •{" "}
                        {f.stopsCount === 0
                          ? "Direct"
                          : `${f.stopsCount} stop${f.stopsCount > 1 ? "s" : ""}`}
                      </span>
                    </div>

                    {f.layovers.length > 0 && (
                      <p className="text-[10px] text-muted-foreground">
                        Layover:{" "}
                        {f.layovers
                          .map(
                            (lo) =>
                              `${lo.airportCode} (${lo.durationMinutes}m${lo.isAirportChange ? `, Airport change → ${lo.nextDepartureAirportCode}` : ""})`
                          )
                          .join(" • ")}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-border text-[10px] text-muted-foreground">
                      <span>
                        Est. door-to-door w/ buffers: {formatDurationMinutes(doorToDoorMins)}
                      </span>
                      <span>•</span>
                      <span>Check-in {DEFAULT_FLIGHT_TRANSFER_BUFFERS.domesticCheckInAndSecurityMinutes}m + Baggage {DEFAULT_FLIGHT_TRANSFER_BUFFERS.baggageAndExitMinutes}m</span>
                      {f.hasAirportChange && (
                        <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-semibold text-amber-700">
                          Airport Change
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {flightResult.alternativeAirports.length > 0 && (
              <p className="text-[11px] text-muted-foreground">
                <strong>Alternative airports (not substituted):</strong>{" "}
                {flightResult.alternativeAirports
                  .map((a) => `${a.airportCode} (${a.airportName})`)
                  .join(" • ")}
              </p>
            )}
          </div>
        )}

        {/* Presets & Recent Searches */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted-foreground">Quick routes:</span>
          {[
            ["Pune Junction", "New Delhi"],
            ["Pune", "Bengaluru"],
            ["Nashik", "Delhi"],
            ["Goa", "Delhi"],
            ["Pune Airport", "New Delhi"],
          ].map(([f, t]) => (
            <button
              key={`${f}-${t}`}
              type="button"
              onClick={() => {
                setFromInput(f!);
                setToInput(t!);
                setCustomOriginPin(null);
                setCustomDestPin(null);
                setDeadlineDate("");
                setDeadlineTime("");
                setViaStop("");
              }}
              className="rounded-lg border border-border bg-secondary/50 px-2.5 py-1 hover:border-primary hover:text-primary"
            >
              {f} → {t}
            </button>
          ))}
        </div>

        {recentSearches.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-border text-xs">
            <span className="inline-flex items-center gap-1 font-semibold text-muted-foreground">
              <Clock className="h-3.5 w-3.5" />
              Recent:
            </span>
            {recentSearches.slice(0, 6).map((s) => (
              <span
                key={s.searchId}
                className="inline-flex items-center gap-1 rounded-full border border-border bg-background pl-2.5 pr-1 py-0.5"
              >
                <button
                  type="button"
                  onClick={() => {
                    setFromInput(s.originName);
                    setToInput(s.destinationName);
                    setDepartureDate(s.departureDateISO);
                    setDepartureTime(s.departureTime24);
                    setPassengers(s.passengers);
                  }}
                  className="hover:text-primary"
                >
                  {s.originCode} → {s.destinationCode}
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteSearch(s)}
                  aria-label={`Remove search ${s.originCode} to ${s.destinationCode}`}
                  className="rounded-full p-0.5 text-muted-foreground hover:text-destructive"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
            <button
              type="button"
              onClick={handleClearAllSearches}
              className="ml-auto inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="h-3 w-3" />
              Clear all
            </button>
          </div>
        )}
      </div>

      {/* Interactive Journey Planner Map + Results Grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-5">
          <JourneyGeoMap
            title="Journey Planner Map"
            subtitle="Select a route card to inspect its hubs, or pick custom pins above"
            markers={plannerMapData.markers}
            segments={plannerMapData.segments}
            pinDropRole={pinDropRole}
            onDropCustomPin={handleDropCustomPin}
            heightClassName="h-[420px]"
          />
        </div>

        <div className="xl:col-span-7 space-y-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              Sample schedule dataset • Real-time fares &amp; seat availability require authorized operator feeds
            </span>
          </div>

          {evaluation.status === "unknown_location" ||
          evaluation.status === "unsupported_coverage" ? (
            <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-5 text-xs space-y-1.5">
              <p className="font-semibold text-sm flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-500" />
                <span>
                  {customOriginPin || customDestPin
                    ? "Custom Map Pin Placed — Live Door-to-Door Routing Pending"
                    : evaluation.status === "unknown_location"
                      ? "Unrecognized location — never matched silently"
                      : "Provider coverage pending for this corridor"}
                </span>
              </p>
              <p className="text-muted-foreground leading-relaxed">
                {customOriginPin || customDestPin
                  ? "Your exact custom coordinates are pinned on the map without substituting another city."
                  : evaluation.coverageMessage}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {evaluation.status === "no_feasible_route" && (
                <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-5 text-xs space-y-2">
                  <p className="font-semibold text-sm flex items-center gap-2 text-rose-700 dark:text-rose-300">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>No feasible route meets all selected constraints</span>
                  </p>
                  <p className="text-muted-foreground leading-relaxed">
                    {evaluation.coverageMessage}
                  </p>
                </div>
              )}

              {evaluation.routes.length > 0 && (
                <div className="space-y-3">
                  <h2 className="text-sm font-semibold">
                    Connected &amp; Direct Options ({evaluation.routes.length})
                  </h2>
                  {evaluation.routes.map((item) => {
                    const selected = activeRoute?.id === item.id;
                    const idemKey = `${item.id}:${item.departureDateISO}:${item.firstDepartureOffsetMinutes}:${item.passengers}`;
                    const isAlreadySaved = savedRouteKeys.has(idemKey);
                    const isSavingThis = savingRouteId === item.id;

                    return (
                      <div
                        key={item.id}
                        onClick={() => setSelectedRouteId(item.id)}
                        className={cn(
                          "cursor-pointer rounded-2xl border bg-card p-4 shadow-subtle space-y-2.5 transition-all",
                          selected
                            ? "border-primary ring-2 ring-primary/20"
                            : "border-border hover:border-primary/40"
                        )}
                      >
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                                {item.recommendedBadge ?? "Connected Route"}
                              </span>
                              <span className="rounded-md bg-secondary px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                                Simulated schedule
                              </span>
                              {item.estimatedEmissionsKgCo2 > 0 && (
                                <span className="rounded-md bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                                  ~{item.estimatedEmissionsKgCo2} kg CO₂e
                                </span>
                              )}
                            </div>
                            <h3 className="text-sm font-semibold">
                              {item.modeCombinationLabel} — {item.viaSummary}
                            </h3>
                            <p className="text-xs text-muted-foreground">
                              {item.reliabilityReason}
                            </p>
                          </div>

                          <div className="sm:text-right shrink-0 space-y-1.5">
                            <div>
                              <p className="font-mono text-base font-semibold tabular-nums">
                                {formatINR(item.totalGroupCostINR)}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {formatDurationMinutes(item.totalDurationMinutes)} •{" "}
                                {item.totalDistanceKm} km • {item.transferCount}{" "}
                                {item.transferCount === 1 ? "change" : "changes"}
                              </p>
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              variant={isAlreadySaved ? "outline" : "default"}
                              disabled={isSavingThis}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSaveJourney(item);
                              }}
                            >
                              {isSavingThis ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : isAlreadySaved ? (
                                <BookmarkCheck className="h-3.5 w-3.5" />
                              ) : (
                                <BookmarkPlus className="h-3.5 w-3.5" />
                              )}
                              {isAlreadySaved ? "Saved" : "Save Itinerary"}
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {evaluation.nearbyAlternatives.length > 0 && (
                <div className="space-y-3">
                  <div className="rounded-xl border border-brand-teal/35 bg-brand-teal/10 p-3.5 text-xs">
                    <strong>Nearby Terminal Options Separated:</strong> No departures leave directly from{" "}
                    <strong>{evaluation.originHub?.name}</strong>, so nearby city terminals are listed separately with connecting ride time and fare included.
                  </div>

                  {evaluation.nearbyAlternatives.map((near) => (
                    <div
                      key={near.route.id}
                      onClick={() => setSelectedRouteId(near.route.id)}
                      className="cursor-pointer rounded-2xl border border-border bg-card p-4 shadow-subtle space-y-1.5 hover:border-primary/40"
                    >
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <p className="text-xs font-semibold text-brand-tealAccessible dark:text-brand-teal">
                            {near.explanation}
                          </p>
                          <h3 className="mt-1 text-sm font-semibold">
                            {near.route.modeCombinationLabel} —{" "}
                            {near.route.viaSummary}
                          </h3>
                        </div>
                        <div className="sm:text-right shrink-0">
                          <p className="font-mono text-base font-semibold tabular-nums">
                            {formatINR(near.adjustedTotalGroupCostINR)}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Total{" "}
                            {formatDurationMinutes(
                              near.adjustedTotalDurationMinutes
                            )}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  function handleToggleFavouriteRoute() {
    void handleSaveFavouriteRoute();
  }
}
