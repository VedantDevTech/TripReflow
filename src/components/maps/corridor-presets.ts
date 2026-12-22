import { findStationWithCoordinates } from "@/data/demo/stations";
import type {
  MapRouteSegment,
  MapStationMarker,
} from "@/components/maps/map-types";
import type { ComputedHackathonStep } from "@/features/simulation/hackathon-mission-sim";
import type { EvaluatedCandidateRoute } from "@/types/journey";

/**
 * Builds geographic markers and schematic polylines for the Pune -> Mumbai -> New Delhi
 * corridor, including intermediate switch hubs (Kalyan, Thane, Dadar, Vasai Road, Surat, Vadodara)
 * and explicitly distinguished vehicle position types.
 */
export function buildPuneMumbaiDelhiCorridorMap(params: {
  isDisrupted: boolean;
  isRecoveredEarlySwitch: boolean;
  positionMode?: "scheduled" | "estimated" | "simulated_vehicle";
}): {
  markers: MapStationMarker[];
  segments: MapRouteSegment[];
} {
  const pune = findStationWithCoordinates("PUNE")!;
  const lonavala = findStationWithCoordinates("LNL")!;
  const kalyan = findStationWithCoordinates("KYN")!;
  const mumbaiCentral = findStationWithCoordinates("MMCT")!;
  const vasai = findStationWithCoordinates("BSR")!;
  const surat = findStationWithCoordinates("ST")!;
  const vadodara = findStationWithCoordinates("BRC")!;
  const newDelhi = findStationWithCoordinates("NDLS")!;

  const posLabelMap = {
    scheduled: "Scheduled Service Position (Timetable Estimate — Not GPS)",
    estimated: "Estimated Delay-Adjusted Position (Calculated — Not GPS)",
    simulated_vehicle: "Simulated Vehicle Movement (Demo — Not Actual GPS)",
  } as const;
  const posMode = params.positionMode ?? "estimated";

  const markers: MapStationMarker[] = [
    {
      id: "mk-pune",
      name: pune.name,
      code: pune.code,
      latitude: pune.latitude!,
      longitude: pune.longitude!,
      role: "origin",
      category: pune.category,
      primaryMode: "indian_railways",
      subtitle: "Leg 1 Origin • Train 12124",
      scheduleNote: "Departs 06:15 AM IST (Simulated)",
    },
    {
      id: "mk-lonavala",
      name: lonavala.name,
      code: lonavala.code,
      latitude: lonavala.latitude!,
      longitude: lonavala.longitude!,
      role:
        posMode === "scheduled"
          ? "scheduled_position"
          : posMode === "simulated_vehicle"
            ? "simulated_vehicle"
            : "estimated_position",
      category: lonavala.category,
      primaryMode: "indian_railways",
      subtitle: posLabelMap[posMode],
      scheduleNote: params.isDisrupted
        ? "Winter fog slowdown zone (+55m simulated)"
        : "On schedule through Western Ghats",
    },
    {
      id: "mk-kalyan",
      name: kalyan.name,
      code: kalyan.code,
      latitude: kalyan.latitude!,
      longitude: kalyan.longitude!,
      role: params.isDisrupted ? "alternative_hub" : "interchange",
      category: kalyan.category,
      primaryMode: "indian_railways",
      subtitle: params.isDisrupted
        ? "Early Switch Hub (Alight Here for Vasai Cab)"
        : "Intermediate Rail Junction",
      scheduleNote: params.isDisrupted
        ? "Predicted 09:37 AM (+55m)"
        : "Scheduled 08:42 AM",
    },
    {
      id: "mk-mmct",
      name: mumbaiCentral.name,
      code: mumbaiCentral.code,
      latitude: mumbaiCentral.latitude!,
      longitude: mumbaiCentral.longitude!,
      role: "interchange",
      category: mumbaiCentral.category,
      primaryMode: "indian_railways",
      subtitle: params.isDisrupted
        ? "Original Interchange (Missed by 15m)"
        : "Planned 20m Platform Transfer",
      scheduleNote: params.isDisrupted
        ? "Reaches 10:25 AM vs 10:30 AM departure"
        : "Arrives 09:30 AM • Departs 10:30 AM",
    },
    {
      id: "mk-vasai",
      name: vasai.name,
      code: vasai.code,
      latitude: vasai.latitude!,
      longitude: vasai.longitude!,
      role: "alternative_hub",
      category: vasai.category,
      primaryMode: "taxi",
      subtitle: "Northbound Intercept Station",
      scheduleNote: "Train 12951 departs 11:20 AM",
    },
    {
      id: "mk-surat",
      name: surat.name,
      code: surat.code,
      latitude: surat.latitude!,
      longitude: surat.longitude!,
      role: "intermediate",
      category: surat.category,
      primaryMode: "indian_railways",
      subtitle: "Western Corridor Waypoint",
    },
    {
      id: "mk-vadodara",
      name: vadodara.name,
      code: vadodara.code,
      latitude: vadodara.latitude!,
      longitude: vadodara.longitude!,
      role: "intermediate",
      category: vadodara.category,
      primaryMode: "indian_railways",
      subtitle: "Gujarat Trunk Junction",
    },
    {
      id: "mk-ndls",
      name: newDelhi.name,
      code: newDelhi.code,
      latitude: newDelhi.latitude!,
      longitude: newDelhi.longitude!,
      role: "destination",
      category: newDelhi.category,
      primaryMode: "indian_railways",
      subtitle: "Final Destination",
      scheduleNote: "Next-day 04:15 AM arrival",
    },
  ];

  const segments: MapRouteSegment[] = [
    {
      id: "seg-pune-lonavala",
      label: "Pune Jn → Lonavala (Completed)",
      fromLat: pune.latitude!,
      fromLon: pune.longitude!,
      toLat: lonavala.latitude!,
      toLon: lonavala.longitude!,
      style: "completed_segment",
      mode: "indian_railways",
      curveOffset: 0.05,
    },
    {
      id: "seg-lonavala-kalyan",
      label: "Lonavala → Kalyan Jn",
      fromLat: lonavala.latitude!,
      fromLon: lonavala.longitude!,
      toLat: kalyan.latitude!,
      toLon: kalyan.longitude!,
      style: params.isDisrupted ? "disrupted_segment" : "selected_route",
      mode: "indian_railways",
      detail: params.isDisrupted
        ? "Delayed +55m in winter ghat fog"
        : "Active rail leg",
      curveOffset: 0.05,
    },
    {
      id: "seg-kalyan-mmct",
      label: "Kalyan Jn → Mumbai Central (Original Corridor)",
      fromLat: kalyan.latitude!,
      fromLon: kalyan.longitude!,
      toLat: mumbaiCentral.latitude!,
      toLon: mumbaiCentral.longitude!,
      style: params.isDisrupted ? "disrupted_segment" : "selected_route",
      mode: "indian_railways",
      detail: params.isDisrupted
        ? "Staying aboard misses Mumbai transfer by 15m"
        : "Planned rail arrival into Mumbai Central",
      curveOffset: -0.06,
    },
    {
      id: "seg-mmct-vasai-orig",
      label: "Mumbai Central → Vasai Road (Original Leg 2)",
      fromLat: mumbaiCentral.latitude!,
      fromLon: mumbaiCentral.longitude!,
      toLat: vasai.latitude!,
      toLon: vasai.longitude!,
      style: params.isDisrupted ? "original_journey" : "upcoming_segment",
      mode: "indian_railways",
      curveOffset: -0.05,
    },
    {
      id: "seg-kalyan-vasai-bypass",
      label: "Kalyan Jn → Vasai Road (Connecting Cab Bypass)",
      fromLat: kalyan.latitude!,
      fromLon: kalyan.longitude!,
      toLat: vasai.latitude!,
      toLon: vasai.longitude!,
      fromStationCode: kalyan.code,
      toStationCode: vasai.code,
      style: params.isRecoveredEarlySwitch
        ? "selected_route"
        : "alternative_route",
      mode: "taxi",
      detail: "Highway cab bridge catching Train 12951 at 11:20 AM",
      curveOffset: 0.12,
    },
    {
      id: "seg-vasai-surat",
      label: "Vasai Road → Surat",
      fromLat: vasai.latitude!,
      fromLon: vasai.longitude!,
      toLat: surat.latitude!,
      toLon: surat.longitude!,
      style: "upcoming_segment",
      mode: "indian_railways",
      curveOffset: 0.04,
    },
    {
      id: "seg-surat-vadodara",
      label: "Surat → Vadodara",
      fromLat: surat.latitude!,
      fromLon: surat.longitude!,
      toLat: vadodara.latitude!,
      toLon: vadodara.longitude!,
      style: "upcoming_segment",
      mode: "indian_railways",
      curveOffset: 0.04,
    },
    {
      id: "seg-vadodara-ndls",
      label: "Vadodara → New Delhi",
      fromLat: vadodara.latitude!,
      fromLon: vadodara.longitude!,
      toLat: newDelhi.latitude!,
      toLon: newDelhi.longitude!,
      style: "upcoming_segment",
      mode: "indian_railways",
      curveOffset: -0.06,
    },
  ];

  return { markers, segments };
}

/**
 * Dynamically builds the geographical map for Scenario B (Mumbai to Pune Overnight Journey):
 * Event Venue, Powai -> Kanjurmarg -> Thane -> Pune Jn -> Home -> PMPML -> Pune Metro -> Office, Pune,
 * overlaying both the original baseline corridor and any reconstructed recovery legs.
 */
export function buildFounderHackathonMap(params: {
  activeSteps: ComputedHackathonStep[];
  baselineSteps: ComputedHackathonStep[];
  showOriginalComparison?: boolean;
}): {
  markers: MapStationMarker[];
  segments: MapRouteSegment[];
} {
  const markerMap = new Map<string, MapStationMarker>();
  const segments: MapRouteSegment[] = [];

  const registerHubMarker = (
    locationId: string,
    fallbackLabel: string,
    role: MapStationMarker["role"],
    scheduleNote?: string
  ) => {
    if (markerMap.has(locationId)) return markerMap.get(locationId)!;
    const st = findStationWithCoordinates(locationId);
    if (!st || st.latitude === undefined || st.longitude === undefined) {
      return null;
    }
    const created: MapStationMarker = {
      id: st.id,
      name: st.isApproximateDemoLocation ? st.name : fallbackLabel || st.name,
      code: st.code,
      latitude: st.latitude,
      longitude: st.longitude,
      role: st.isApproximateDemoLocation ? "approximate_home" : role,
      category: st.category,
      subtitle: st.isApproximateDemoLocation
        ? "Approximate non-residential demo centroid"
        : `${st.city}, ${st.state}`,
      scheduleNote,
    };
    markerMap.set(locationId, created);
    return created;
  };

  // Optional subtle original baseline arcs when itinerary has been reconstructed
  if (params.showOriginalComparison) {
    for (const baseStep of params.baselineSteps) {
      if (baseStep.fromLocationId === baseStep.toLocationId) continue;
      const fromHub = findStationWithCoordinates(baseStep.fromLocationId);
      const toHub = findStationWithCoordinates(baseStep.toLocationId);
      if (
        fromHub?.latitude !== undefined &&
        fromHub.longitude !== undefined &&
        toHub?.latitude !== undefined &&
        toHub.longitude !== undefined
      ) {
        segments.push({
          id: `orig-${baseStep.id}`,
          label: `Original: ${baseStep.from} → ${baseStep.to}`,
          fromLat: fromHub.latitude,
          fromLon: fromHub.longitude,
          toLat: toHub.latitude,
          toLon: toHub.longitude,
          style: "original_journey",
          curveOffset: -0.08,
        });
      }
    }
  }

  params.activeSteps.forEach((step, idx) => {
    const isFirst = idx === 0;
    const isLast = idx === params.activeSteps.length - 1;

    const fromMarker = registerHubMarker(
      step.fromLocationId,
      step.from,
      isFirst ? "origin" : "intermediate",
      `Departs ${step.departureClockLabel}`
    );
    const toMarker = registerHubMarker(
      step.toLocationId,
      step.to,
      isLast
        ? "destination"
        : step.status === "recovered"
          ? "alternative_hub"
          : "intermediate",
      `Arrives ${step.arrivalClockLabel}`
    );

    if (
      fromMarker &&
      toMarker &&
      step.fromLocationId !== step.toLocationId
    ) {
      const segStyle =
        step.mode === "walking"
          ? "walking_connection"
          : step.status === "missed"
            ? "disrupted_segment"
            : step.status === "recovered"
              ? "alternative_route"
              : "selected_route";

      segments.push({
        id: `active-${step.id}`,
        label: `${step.from} → ${step.to} (${step.departureClockLabel}–${step.arrivalClockLabel})`,
        fromLat: fromMarker.latitude,
        fromLon: fromMarker.longitude,
        toLat: toMarker.latitude,
        toLon: toMarker.longitude,
        style: segStyle,
        mode: step.mode === "rest_window" ? undefined : step.mode,
        detail: step.changeReason ?? step.note,
        curveOffset: step.status === "recovered" ? 0.12 : 0.05,
      });
    }
  });

  return {
    markers: Array.from(markerMap.values()),
    segments,
  };
}

/**
 * Builds markers and schematic route polylines from a searched `EvaluatedCandidateRoute`.
 */
export function buildCandidateRouteMap(route: EvaluatedCandidateRoute): {
  markers: MapStationMarker[];
  segments: MapRouteSegment[];
} {
  const markersMap = new Map<string, MapStationMarker>();
  const segments: MapRouteSegment[] = [];

  route.legSchedules.forEach((item, idx) => {
    const leg = item.leg;
    const fromSt =
      findStationWithCoordinates(leg.fromCode) ??
      findStationWithCoordinates(leg.fromStation);
    const toSt =
      findStationWithCoordinates(leg.toCode) ??
      findStationWithCoordinates(leg.toStation);

    if (fromSt?.latitude !== undefined && fromSt.longitude !== undefined) {
      if (!markersMap.has(fromSt.id)) {
        markersMap.set(fromSt.id, {
          id: fromSt.id,
          name: fromSt.name,
          code: fromSt.code,
          latitude: fromSt.latitude,
          longitude: fromSt.longitude,
          role: idx === 0 ? "origin" : "interchange",
          category: fromSt.category,
          primaryMode: leg.mode,
          scheduleNote: `Departs ${item.departureFormatted}`,
        });
      }
    }

    if (toSt?.latitude !== undefined && toSt.longitude !== undefined) {
      const isFinal = idx === route.legSchedules.length - 1;
      markersMap.set(toSt.id, {
        id: toSt.id,
        name: toSt.name,
        code: toSt.code,
        latitude: toSt.latitude,
        longitude: toSt.longitude,
        role: isFinal ? "destination" : "interchange",
        category: toSt.category,
        primaryMode: leg.mode,
        scheduleNote: `Arrives ${item.arrivalFormatted}`,
      });
    }

    if (
      fromSt?.latitude !== undefined &&
      fromSt.longitude !== undefined &&
      toSt?.latitude !== undefined &&
      toSt.longitude !== undefined &&
      fromSt.id !== toSt.id
    ) {
      segments.push({
        id: `cand-seg-${leg.id}`,
        label: `${leg.fromStation} → ${leg.toStation}`,
        fromLat: fromSt.latitude,
        fromLon: fromSt.longitude,
        toLat: toSt.latitude,
        toLon: toSt.longitude,
        fromStationCode: fromSt.code,
        toStationCode: toSt.code,
        style:
          leg.mode === "walking" ? "walking_connection" : "selected_route",
        mode: leg.mode,
        detail: `${leg.operator} • ${item.departureFormatted} → ${item.arrivalFormatted}`,
        curveOffset: 0.06,
      });
    }
  });

  return {
    markers: Array.from(markersMap.values()),
    segments,
  };
}
