"use client";

import * as React from "react";
import L from "leaflet";
import {
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  ZoomControl,
  useMap,
  useMapEvents,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";
import {
  SEGMENT_STYLE_CONFIG,
  buildSchematicArcPositions,
  type MapMarkerRole,
  type MapRouteSegment,
  type MapStationMarker,
} from "@/components/maps/map-types";
import type { LocationCategory, TransportMode } from "@/types/journey";

const DEFAULT_INDIA_CENTER: [number, number] = [19.076, 72.8777];
const DEFAULT_OSM_TILE_URL =
  process.env.NEXT_PUBLIC_OSM_TILE_URL?.trim() ||
  "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";

function getMarkerColors(role: MapMarkerRole, isSelected?: boolean): {
  bg: string;
  border: string;
  ring: string;
} {
  if (isSelected) {
    return {
      bg: "#081B33",
      border: "#00B8A9",
      ring: "0 0 0 4px rgba(0, 184, 169, 0.35)",
    };
  }
  switch (role) {
    case "origin":
      return {
        bg: "#2563EB",
        border: "#FFFFFF",
        ring: "0 2px 8px rgba(37, 99, 235, 0.45)",
      };
    case "destination":
      return {
        bg: "#081B33",
        border: "#FFFFFF",
        ring: "0 2px 8px rgba(8, 27, 51, 0.45)",
      };
    case "alternative_hub":
      return {
        bg: "#00B8A9",
        border: "#FFFFFF",
        ring: "0 2px 8px rgba(0, 184, 169, 0.4)",
      };
    case "simulated_vehicle":
    case "estimated_position":
    case "scheduled_position":
      return {
        bg: "#D97706",
        border: "#FFFFFF",
        ring: "0 0 0 4px rgba(217, 119, 6, 0.28)",
      };
    case "approximate_home":
      return {
        bg: "#4F46E5",
        border: "#FFFFFF",
        ring: "0 2px 6px rgba(79, 70, 229, 0.35)",
      };
    case "custom_pin":
      return {
        bg: "#E11D48",
        border: "#FFFFFF",
        ring: "0 2px 6px rgba(225, 29, 72, 0.35)",
      };
    default:
      return {
        bg: "#1E293B",
        border: "#FFFFFF",
        ring: "0 2px 6px rgba(15, 23, 42, 0.3)",
      };
  }
}

function getMarkerGlyphSvg(
  category?: LocationCategory,
  mode?: TransportMode | "rest_window",
  role?: MapMarkerRole
): string {
  if (role === "approximate_home") {
    return `<path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9.5z" fill="none" stroke="white" stroke-width="2" stroke-linejoin="round"/>`;
  }
  if (category === "airport" || mode === "flight") {
    return `<path d="M17.8 19.2L16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z" fill="none" stroke="white" stroke-width="1.8" stroke-linejoin="round"/>`;
  }
  if (category === "metro_station" || mode === "metro") {
    return `<rect x="5" y="3" width="14" height="15" rx="3" fill="none" stroke="white" stroke-width="2"/><path d="M5 11h14M8 21l2-3M16 21l-2-3" stroke="white" stroke-width="2" stroke-linecap="round"/>`;
  }
  if (category === "bus_terminal" || mode === "bus_govt" || mode === "bus_private") {
    return `<rect x="4" y="4" width="16" height="13" rx="2" fill="none" stroke="white" stroke-width="2"/><path d="M4 11h16M7 17v3M17 17v3" stroke="white" stroke-width="2" stroke-linecap="round"/>`;
  }
  if (mode === "taxi" || mode === "shared_cab" || mode === "auto_rickshaw") {
    return `<path d="M5 11l2-5h10l2 5v6H5v-6z" fill="none" stroke="white" stroke-width="2" stroke-linejoin="round"/><circle cx="7.5" cy="14.5" r="1" fill="white"/><circle cx="16.5" cy="14.5" r="1" fill="white"/>`;
  }
  if (
    category === "railway_station" ||
    category === "interchange" ||
    mode === "indian_railways" ||
    mode === "mumbai_local"
  ) {
    return `<rect x="6" y="3" width="12" height="14" rx="2.5" fill="none" stroke="white" stroke-width="2"/><path d="M6 10h12M8 21l2-4M16 21l-2-4" stroke="white" stroke-width="2" stroke-linecap="round"/>`;
  }
  return `<circle cx="12" cy="10" r="3.2" fill="none" stroke="white" stroke-width="2"/><path d="M12 21s-7-5.6-7-11a7 7 0 0 1 14 0c0 5.4-7 11-7 11z" fill="none" stroke="white" stroke-width="2"/>`;
}

function createStationDivIcon(marker: MapStationMarker): L.DivIcon {
  const { bg, border, ring } = getMarkerColors(marker.role, marker.isSelected);
  const svgInner = getMarkerGlyphSvg(
    marker.category,
    marker.primaryMode,
    marker.role
  );

  const html = `
    <div style="
      display:flex;
      align-items:center;
      justify-content:center;
      width:30px;
      height:30px;
      border-radius:9999px;
      background:${bg};
      border:2.5px solid ${border};
      box-shadow:${ring};
    ">
      <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">${svgInner}</svg>
    </div>
  `;

  return L.divIcon({
    html,
    className: "tripreflow-leaflet-marker",
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -16],
  });
}

function createDeviceLocationDivIcon(): L.DivIcon {
  const html = `
    <div style="
      width:18px;
      height:18px;
      border-radius:9999px;
      background:#0284C7;
      border:3px solid #FFFFFF;
      box-shadow:0 0 0 6px rgba(2,132,199,0.28);
    "></div>
  `;
  return L.divIcon({
    html,
    className: "tripreflow-device-gps-marker",
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });
}

function MapViewportController({
  markers,
  fitTrigger,
  recenterTrigger,
  selectedMarkerId,
  isFullscreen,
}: {
  markers: MapStationMarker[];
  fitTrigger: number;
  recenterTrigger: number;
  selectedMarkerId?: string | null;
  isFullscreen: boolean;
}) {
  const map = useMap();

  // Invalidate map container size when fullscreen toggles
  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 80);
    return () => window.clearTimeout(timer);
  }, [map, isFullscreen]);

  // Fit bounds when markers list changes meaningfully or when Fit Route is clicked
  const markerCoordSignature = markers
    .map((m) => `${m.latitude.toFixed(3)},${m.longitude.toFixed(3)}`)
    .join("|");

  React.useEffect(() => {
    if (markers.length === 0) return;
    if (markers.length === 1) {
      const m = markers[0]!;
      map.setView([m.latitude, m.longitude], 12, { animate: true });
      return;
    }
    const bounds = L.latLngBounds(
      markers.map((m) => [m.latitude, m.longitude] as [number, number])
    );
    map.fitBounds(bounds, { padding: [42, 42], maxZoom: 13 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, markerCoordSignature, fitTrigger]);

  // Recenter on selected marker (or primary route center) when requested
  React.useEffect(() => {
    if (recenterTrigger === 0 || markers.length === 0) return;
    const selected = selectedMarkerId
      ? markers.find((m) => m.id === selectedMarkerId)
      : null;
    if (selected) {
      map.setView([selected.latitude, selected.longitude], 13, {
        animate: true,
      });
    } else {
      const bounds = L.latLngBounds(
        markers.map((m) => [m.latitude, m.longitude] as [number, number])
      );
      map.fitBounds(bounds, { padding: [42, 42], maxZoom: 13 });
    }
  }, [map, recenterTrigger, selectedMarkerId, markers]);

  return null;
}

function MapPinDropListener({
  pinDropRole,
  onDropCustomPin,
}: {
  pinDropRole?: "origin" | "destination" | null;
  onDropCustomPin?: (
    lat: number,
    lon: number,
    role: "origin" | "destination"
  ) => void;
}) {
  useMapEvents({
    click(event) {
      if (pinDropRole && onDropCustomPin) {
        onDropCustomPin(event.latlng.lat, event.latlng.lng, pinDropRole);
      }
    },
  });
  return null;
}

export interface JourneyGeoMapCanvasProps {
  markers: MapStationMarker[];
  segments: MapRouteSegment[];
  deviceCoords: { latitude: number; longitude: number } | null;
  selectedMarkerId?: string | null;
  onSelectMarker?: (markerId: string) => void;
  onSelectSegment?: (segmentId: string) => void;
  pinDropRole?: "origin" | "destination" | null;
  onDropCustomPin?: (
    lat: number,
    lon: number,
    role: "origin" | "destination"
  ) => void;
  fitTrigger: number;
  recenterTrigger: number;
  isFullscreen: boolean;
}

export default function JourneyGeoMapCanvas({
  markers,
  segments,
  deviceCoords,
  selectedMarkerId,
  onSelectMarker,
  onSelectSegment,
  pinDropRole,
  onDropCustomPin,
  fitTrigger,
  recenterTrigger,
  isFullscreen,
}: JourneyGeoMapCanvasProps) {
  const initialCenter: [number, number] =
    markers[0]
      ? [markers[0].latitude, markers[0].longitude]
      : DEFAULT_INDIA_CENTER;

  return (
    <MapContainer
      center={initialCenter}
      zoom={6}
      zoomControl={false}
      scrollWheelZoom
      className="h-full w-full z-0"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors'
        url={DEFAULT_OSM_TILE_URL}
      />
      <ZoomControl position="bottomright" />

      <MapViewportController
        markers={markers}
        fitTrigger={fitTrigger}
        recenterTrigger={recenterTrigger}
        selectedMarkerId={selectedMarkerId}
        isFullscreen={isFullscreen}
      />

      <MapPinDropListener
        pinDropRole={pinDropRole}
        onDropCustomPin={onDropCustomPin}
      />

      {/* Route Polylines: Verified Road Geometry for Driving/Walking, Schematic Arcs for Rail/Metro/Flight */}
      {segments.map((seg) => {
        const cfg = SEGMENT_STYLE_CONFIG[seg.style];
        const hasRoadPolyline =
          seg.geometryType === "road_polyline" &&
          Array.isArray(seg.roadPositionsLatLon) &&
          seg.roadPositionsLatLon.length >= 2;
        const positions = hasRoadPolyline
          ? seg.roadPositionsLatLon!
          : buildSchematicArcPositions({
              fromLat: seg.fromLat,
              fromLon: seg.fromLon,
              toLat: seg.toLat,
              toLon: seg.toLon,
              curveOffset: seg.curveOffset ?? 0.06,
            });

        return (
          <Polyline
            key={seg.id}
            positions={positions}
            pathOptions={{
              color: cfg.color,
              weight: seg.isSelected ? cfg.weight + 1.5 : cfg.weight,
              dashArray: hasRoadPolyline ? undefined : cfg.dashArray,
              opacity: cfg.opacity,
            }}
            eventHandlers={{
              click: () => onSelectSegment?.(seg.id),
            }}
          >
            <Popup>
              <div className="space-y-1 text-xs min-w-[190px]">
                <p className="font-semibold text-slate-900">{seg.label}</p>
                {seg.detail && (
                  <p className="text-slate-600">{seg.detail}</p>
                )}
                {hasRoadPolyline ? (
                  <>
                    {(typeof seg.distanceKm === "number" ||
                      typeof seg.durationMinutes === "number") && (
                      <p className="font-medium text-blue-700">
                        {typeof seg.distanceKm === "number"
                          ? `${seg.distanceKm} km`
                          : ""}
                        {typeof seg.distanceKm === "number" &&
                        typeof seg.durationMinutes === "number"
                          ? " • "
                          : ""}
                        {typeof seg.durationMinutes === "number"
                          ? `~${seg.durationMinutes} min road`
                          : ""}
                      </p>
                    )}
                    <p className="text-[10px] text-teal-700">
                      Actual road geometry
                      {seg.geometrySource ? ` • ${seg.geometrySource}` : ""}
                    </p>
                    {seg.snapping && seg.snapping.maxOffsetMeters > 0 && (
                      <p className="text-[10px] text-slate-500">
                        Public-road snap offset: {seg.snapping.maxOffsetMeters} m
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-[10px] text-slate-500">
                    Schematic station-to-station arc (illustrative geometry)
                  </p>
                )}
              </div>
            </Popup>
          </Polyline>
        );
      })}

      {/* Station, Hub & Vehicle Position Markers */}
      {markers.map((marker) => {
        const icon = createStationDivIcon({
          ...marker,
          isSelected:
            marker.isSelected || marker.id === selectedMarkerId,
        });

        return (
          <Marker
            key={marker.id}
            position={[marker.latitude, marker.longitude]}
            icon={icon}
            eventHandlers={{
              click: () => onSelectMarker?.(marker.id),
            }}
          >
            <Popup>
              <div className="space-y-1 text-xs min-w-[190px]">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-slate-900">{marker.name}</p>
                  {marker.code && (
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                      {marker.code}
                    </span>
                  )}
                </div>
                {marker.subtitle && (
                  <p className="text-slate-600">{marker.subtitle}</p>
                )}
                {marker.scheduleNote && (
                  <p className="font-medium text-blue-700">
                    {marker.scheduleNote}
                  </p>
                )}
                {marker.weatherBadge && (
                  <p className="text-[11px] text-teal-700">
                    {marker.weatherBadge}
                  </p>
                )}
                <p className="font-mono text-[10px] text-slate-400">
                  {marker.latitude.toFixed(4)}°N, {marker.longitude.toFixed(4)}°E
                </p>
              </div>
            </Popup>
          </Marker>
        );
      })}

      {/* Explicit Permission-Gated Actual Device GPS Marker */}
      {deviceCoords && (
        <Marker
          position={[deviceCoords.latitude, deviceCoords.longitude]}
          icon={createDeviceLocationDivIcon()}
        >
          <Popup>
            <div className="space-y-1 text-xs">
              <p className="font-semibold text-slate-900">
                Your Actual Device Location (Browser GPS)
              </p>
              <p className="font-mono text-[10px] text-slate-500">
                {deviceCoords.latitude.toFixed(4)}°N,{" "}
                {deviceCoords.longitude.toFixed(4)}°E
              </p>
            </div>
          </Popup>
        </Marker>
      )}
    </MapContainer>
  );
}
