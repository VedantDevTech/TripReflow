import { isRoadRoutableMode, type RoadRoutingResult } from "@/lib/providers/road-routing";
import type {
  CandidateRoute,
  JourneyLeg,
  TransportMode,
} from "@/types/journey";

export interface RoadTransferOverride {
  distanceKm: number;
  durationMinutes: number;
  source: string;
  dataStatus: "live" | "estimated";
  requiresUserConfirmation?: boolean;
  maxSnapOffsetMeters?: number;
}

export function buildRoadTransferOverrideKey(
  fromCode: string,
  toCode: string,
  mode: TransportMode
): string {
  return `${mode}:${fromCode.trim().toUpperCase()}->${toCode
    .trim()
    .toUpperCase()}`;
}

export function toRoadTransferOverride(
  result: RoadRoutingResult
): RoadTransferOverride | null {
  if (!result.ok) return null;
  if (result.geometry.geometryType !== "road_polyline") return null;
  return {
    distanceKm: result.geometry.distanceKm,
    durationMinutes: result.geometry.durationMinutes,
    source: result.provenance.source,
    dataStatus: result.provenance.dataStatus === "live" ? "live" : "estimated",
    requiresUserConfirmation: result.snapping?.requiresUserConfirmation,
    maxSnapOffsetMeters: result.snapping?.maxOffsetMeters,
  };
}

/**
 * Applies verified walking/driving road distances and durations to a candidate route
 * for transfer feasibility and ranking:
 * - NEVER modifies railway, suburban local, metro, or flight legs.
 * - NEVER silently applies a snapped adjustment requiring user confirmation (> 350 m)
 *   unless `allowUnconfirmedSnap` is explicitly passed after user approval.
 */
export function applyVerifiedRoadTransfersToRoute(
  route: CandidateRoute,
  roadOverrides: Record<string, RoadTransferOverride>,
  options?: { allowUnconfirmedSnap?: boolean }
): {
  route: CandidateRoute;
  appliedLegIds: string[];
  skippedPendingConfirmationLegIds: string[];
} {
  const appliedLegIds: string[] = [];
  const skippedPendingConfirmationLegIds: string[] = [];

  let totalDistanceDeltaKm = 0;
  let totalDurationDeltaMinutes = 0;

  const updatedLegs: JourneyLeg[] = route.legs.map((leg) => {
    // Strictly skip rail, local train, metro, and flight segments
    if (!isRoadRoutableMode(leg.mode)) {
      return leg;
    }

    const key = buildRoadTransferOverrideKey(
      leg.fromCode,
      leg.toCode,
      leg.mode
    );
    const override = roadOverrides[key];
    if (!override) return leg;

    if (override.requiresUserConfirmation && !options?.allowUnconfirmedSnap) {
      skippedPendingConfirmationLegIds.push(leg.id);
      return leg;
    }

    totalDistanceDeltaKm += override.distanceKm - leg.distanceKm;
    totalDurationDeltaMinutes += override.durationMinutes - leg.durationMinutes;
    appliedLegIds.push(leg.id);

    return {
      ...leg,
      distanceKm: override.distanceKm,
      durationMinutes: override.durationMinutes,
      platformNote: leg.platformNote
        ? `${leg.platformNote} • Road verified (${override.distanceKm} km, ${override.durationMinutes} min)`
        : `Road verified (${override.distanceKm} km, ${override.durationMinutes} min)`,
    };
  });

  if (appliedLegIds.length === 0) {
    return {
      route,
      appliedLegIds,
      skippedPendingConfirmationLegIds,
    };
  }

  const nextTotalDistanceKm = Math.max(
    0.2,
    Number((route.totalDistanceKm + totalDistanceDeltaKm).toFixed(1))
  );
  const nextTotalDurationMinutes = Math.max(
    1,
    Math.round(route.totalDurationMinutes + totalDurationDeltaMinutes)
  );
  // Adjust minimum transfer margin conservatively when a road transfer takes longer
  const worstTransferDelta = updatedLegs.reduce((maxExtra, leg, idx) => {
    const prev = route.legs[idx];
    if (!prev || !isRoadRoutableMode(leg.mode)) return maxExtra;
    return Math.max(maxExtra, leg.durationMinutes - prev.durationMinutes);
  }, 0);

  return {
    route: {
      ...route,
      legs: updatedLegs,
      totalDistanceKm: nextTotalDistanceKm,
      totalDurationMinutes: nextTotalDurationMinutes,
      minimumTransferMarginMinutes:
        route.minimumTransferMarginMinutes - worstTransferDelta,
    },
    appliedLegIds,
    skippedPendingConfirmationLegIds,
  };
}
