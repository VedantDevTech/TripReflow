/**
 * GTFS-Realtime (GTFS-RT) adapter interface prepared for future authorized
 * PMPML / Maha Metro / Indian transit live telemetry feeds.
 *
 * Strictly returns `unavailable` until an official agency feed URL & authorization
 * are configured — NEVER fabricates live vehicle GPS coordinates, occupancy, or delays.
 */

export interface GtfsRtTripUpdate {
  tripId: string;
  routeId?: string;
  delaySeconds: number | null;
  observedAtISO: string;
}

export interface GtfsRtVehiclePosition {
  vehicleId: string;
  tripId?: string;
  latitude: number;
  longitude: number;
  observedAtISO: string;
}

export interface GtfsRtServiceAlert {
  alertId: string;
  affectedRouteIds: string[];
  headline: string;
  description?: string;
  observedAtISO: string;
}

export type GtfsRtResult<T> =
  | { ok: true; source: string; fetchedAtISO: string; data: T }
  | { ok: false; status: "unavailable"; reason: string };

export interface GtfsRealtimeProvider {
  readonly operatorNamespace: string;
  readonly isConfigured: boolean;
  getTripUpdates(): Promise<GtfsRtResult<GtfsRtTripUpdate[]>>;
  getVehiclePositions(): Promise<GtfsRtResult<GtfsRtVehiclePosition[]>>;
  getServiceAlerts(): Promise<GtfsRtResult<GtfsRtServiceAlert[]>>;
}

export function createPendingGtfsRtAdapter(
  operatorNamespace: string
): GtfsRealtimeProvider {
  const reason = `No authorized GTFS-Realtime feed is configured for '${operatorNamespace}'. Static GTFS provides scheduled timetables only — never live GPS or actual delays.`;
  return {
    operatorNamespace,
    isConfigured: false,
    async getTripUpdates() {
      return { ok: false, status: "unavailable", reason };
    },
    async getVehiclePositions() {
      return { ok: false, status: "unavailable", reason };
    },
    async getServiceAlerts() {
      return { ok: false, status: "unavailable", reason };
    },
  };
}

export const pmpmlGtfsRtAdapter = createPendingGtfsRtAdapter("pmpml");
export const puneMetroGtfsRtAdapter = createPendingGtfsRtAdapter("pune_metro");
