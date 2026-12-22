import type { RoadSnappingSummary } from "@/lib/providers/road-routing";
import type { LocationCategory, TransportMode } from "@/types/journey";

export type MapSegmentStyle =
  | "original_journey"
  | "selected_route"
  | "alternative_route"
  | "disrupted_segment"
  | "completed_segment"
  | "upcoming_segment"
  | "walking_connection";

export type MapMarkerRole =
  | "origin"
  | "destination"
  | "intermediate"
  | "interchange"
  | "alternative_hub"
  | "approximate_home"
  | "custom_pin"
  | "scheduled_position"
  | "estimated_position"
  | "simulated_vehicle";

export interface MapStationMarker {
  id: string;
  name: string;
  code?: string;
  latitude: number;
  longitude: number;
  role: MapMarkerRole;
  category?: LocationCategory;
  primaryMode?: TransportMode | "rest_window";
  subtitle?: string;
  scheduleNote?: string;
  weatherBadge?: string;
  isSelected?: boolean;
}

export interface MapRouteSegment {
  id: string;
  label: string;
  fromLat: number;
  fromLon: number;
  toLat: number;
  toLon: number;
  style: MapSegmentStyle;
  mode?: TransportMode;
  detail?: string;
  isSelected?: boolean;
  /** Subtle curvature offset (-0.18..0.18) so parallel original vs alternative corridors don't overlap */
  curveOffset?: number;
  /** Optional verified road polyline ([lat, lon][]) for driving/walking legs only */
  roadPositionsLatLon?: [number, number][];
  geometryType?: "road_polyline" | "schematic_station_arc";
  geometrySource?: string;
  distanceKm?: number;
  durationMinutes?: number;
  snapping?: RoadSnappingSummary;
  fromStationCode?: string;
  toStationCode?: string;
}

export interface JourneyGeoMapProps {
  title?: string;
  subtitle?: string;
  markers: MapStationMarker[];
  segments?: MapRouteSegment[];
  selectedMarkerId?: string | null;
  onSelectMarker?: (markerId: string) => void;
  onSelectSegment?: (segmentId: string) => void;
  pinDropRole?: "origin" | "destination" | null;
  onDropCustomPin?: (
    latitude: number,
    longitude: number,
    role: "origin" | "destination"
  ) => void;
  heightClassName?: string;
  /** Optional explicit user confirmation when road snapping > 350 m is encountered */
  showLegendByDefault?: boolean;
  /** Disable client-side /api/road-route enrichment for static previews */
  enableLiveRoadGeometry?: boolean;
}

export const SEGMENT_STYLE_CONFIG: Record<
  MapSegmentStyle,
  {
    label: string;
    color: string;
    weight: number;
    dashArray?: string;
    opacity: number;
  }
> = {
  original_journey: {
    label: "Original planned corridor",
    color: "#64748B",
    weight: 2.5,
    dashArray: "6 6",
    opacity: 0.72,
  },
  selected_route: {
    label: "Selected route (schematic)",
    color: "#2563EB",
    weight: 4,
    opacity: 0.95,
  },
  alternative_route: {
    label: "Alternative backup route",
    color: "#00B8A9",
    weight: 3.8,
    dashArray: "8 5",
    opacity: 0.95,
  },
  disrupted_segment: {
    label: "Disrupted / missed segment",
    color: "#E11D48",
    weight: 3.8,
    dashArray: "5 6",
    opacity: 0.9,
  },
  completed_segment: {
    label: "Completed segment",
    color: "#10B981",
    weight: 3.6,
    opacity: 0.92,
  },
  upcoming_segment: {
    label: "Upcoming scheduled segment",
    color: "#3B82F6",
    weight: 3.5,
    opacity: 0.88,
  },
  walking_connection: {
    label: "Walking / platform connection",
    color: "#6366F1",
    weight: 3,
    dashArray: "2 7",
    opacity: 0.9,
  },
};

/**
 * Generates a smooth quadratic Bezier arc between two verified WGS84 coordinates
 * so schematic connections clearly read as conceptual station-to-station links
 * rather than pretending to be turn-by-turn rail/road survey geometry.
 */
export function buildSchematicArcPositions(params: {
  fromLat: number;
  fromLon: number;
  toLat: number;
  toLon: number;
  curveOffset?: number;
  steps?: number;
}): [number, number][] {
  const {
    fromLat,
    fromLon,
    toLat,
    toLon,
    curveOffset = 0.08,
    steps = 18,
  } = params;

  const dLat = toLat - fromLat;
  const dLon = toLon - fromLon;
  const midLat = (fromLat + toLat) / 2;
  const midLon = (fromLon + toLon) / 2;

  // Perpendicular normal scaled by curveOffset
  const ctrlLat = midLat - dLon * curveOffset;
  const ctrlLon = midLon + dLat * curveOffset;

  const points: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const inv = 1 - t;
    const lat = inv * inv * fromLat + 2 * inv * t * ctrlLat + t * t * toLat;
    const lon = inv * inv * fromLon + 2 * inv * t * ctrlLon + t * t * toLon;
    points.push([lat, lon]);
  }
  return points;
}

/**
 * Computes great-circle distance in kilometres between two WGS84 coordinates.
 */
export function computeHaversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Pure client-safe check identifying modes that use public road/pedestrian routing.
 * Strictly returns `null` for rail, suburban local, metro, and flight segments.
 */
export function getRoadRoutingProfileForMode(
  mode?: TransportMode
): "driving" | "walking" | null {
  switch (mode) {
    case "walking":
      return "walking";
    case "taxi":
    case "shared_cab":
    case "auto_rickshaw":
    case "bus_govt":
    case "bus_private":
    case "personal_vehicle":
      return "driving";
    default:
      return null;
  }
}
