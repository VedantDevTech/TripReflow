"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import {
  Crosshair,
  Expand,
  Info,
  Layers,
  List,
  LocateFixed,
  Minimize2,
  Navigation,
} from "lucide-react";
import {
  SEGMENT_STYLE_CONFIG,
  type JourneyGeoMapProps,
  type MapSegmentStyle,
} from "@/components/maps/map-types";
import { cn } from "@/lib/utils";

const LazyLeafletCanvas = dynamic(
  () => import("@/components/maps/journey-geo-map-canvas"),
  {
    ssr: false,
    loading: () => (
      <div
        role="status"
        aria-label="Loading interactive geographical map"
        className="flex h-full w-full flex-col items-center justify-center gap-2 bg-secondary/60 animate-pulse text-xs text-muted-foreground"
      >
        <Navigation className="h-5 w-5 text-primary" />
        <span>Loading interactive OpenStreetMap corridor...</span>
      </div>
    ),
  }
);

export function JourneyGeoMap({
  title,
  subtitle,
  markers,
  segments = [],
  selectedMarkerId,
  onSelectMarker,
  onSelectSegment,
  pinDropRole = null,
  onDropCustomPin,
  heightClassName = "h-[380px] sm:h-[430px]",
  showLegendByDefault = true,
}: JourneyGeoMapProps) {
  const [fitTrigger, setFitTrigger] = React.useState(0);
  const [recenterTrigger, setRecenterTrigger] = React.useState(0);
  const [isFullscreen, setIsFullscreen] = React.useState(false);
  const [showLegend, setShowLegend] = React.useState(showLegendByDefault);
  const [deviceCoords, setDeviceCoords] = React.useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [geoStatus, setGeoStatus] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isFullscreen]);

  const handleRequestDeviceLocation = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoStatus("Browser geolocation is not supported on this device.");
      return;
    }
    setGeoStatus("Requesting location permission...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setDeviceCoords({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
        setGeoStatus("Showing your actual device GPS position.");
      },
      () => {
        setGeoStatus(
          "Location permission declined or unavailable—device marker hidden."
        );
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  // Show only legend entries relevant to active segments (or core defaults)
  const activeSegmentStyles = React.useMemo(() => {
    const used = new Set<MapSegmentStyle>(segments.map((s) => s.style));
    if (used.size === 0) {
      return ["selected_route", "alternative_route"] as MapSegmentStyle[];
    }
    return Array.from(used);
  }, [segments]);

  const mapCardContent = (
    <div
      className={cn(
        "flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-subtle",
        isFullscreen &&
          "fixed inset-3 sm:inset-6 z-50 rounded-2xl shadow-elevated"
      )}
    >
      {/* Top Map Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-card px-4 py-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {title && <h3 className="text-sm font-semibold">{title}</h3>}
            <span className="rounded-md bg-secondary px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
              Schematic Corridor • Verified Station Coordinates
            </span>
          </div>
          {subtitle && (
            <p className="text-xs text-muted-foreground truncate">{subtitle}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFitTrigger((c) => c + 1)}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1 text-[11px] font-medium hover:bg-secondary"
            title="Fit entire route to screen"
          >
            <LocateFixed className="h-3.5 w-3.5 text-primary" />
            <span>Fit Route</span>
          </button>

          <button
            type="button"
            onClick={() => setRecenterTrigger((c) => c + 1)}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1 text-[11px] font-medium hover:bg-secondary"
            title="Recenter map"
          >
            <Crosshair className="h-3.5 w-3.5 text-primary" />
            <span className="hidden sm:inline">Recenter</span>
          </button>

          <button
            type="button"
            onClick={handleRequestDeviceLocation}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1 text-[11px] font-medium hover:bg-secondary"
            title="Show my actual device location (requires permission)"
          >
            <Navigation className="h-3.5 w-3.5 text-brand-teal" />
            <span className="hidden sm:inline">My Location</span>
          </button>

          <button
            type="button"
            onClick={() => setShowLegend((v) => !v)}
            aria-pressed={showLegend}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1 text-[11px] font-medium hover:bg-secondary"
          >
            <Layers className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Legend</span>
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen((v) => !v)}
            aria-label={isFullscreen ? "Exit fullscreen map" : "Fullscreen map"}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1 text-[11px] font-medium hover:bg-secondary"
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="h-3.5 w-3.5" />
                <span>Close</span>
              </>
            ) : (
              <>
                <Expand className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Fullscreen</span>
              </>
            )}
          </button>
        </div>
      </div>

      {pinDropRole && (
        <div className="flex items-center gap-2 border-b border-border bg-primary/10 px-4 py-1.5 text-xs font-medium text-primary">
          <Info className="h-3.5 w-3.5 shrink-0" />
          <span>
            Click anywhere on the map to place a custom{" "}
            <strong>{pinDropRole}</strong> pin.
          </span>
        </div>
      )}

      {/* Leaflet Canvas Wrapper */}
      <div
        className={cn(
          "relative w-full",
          isFullscreen ? "flex-1 min-h-[360px]" : heightClassName
        )}
      >
        <LazyLeafletCanvas
          markers={markers}
          segments={segments}
          deviceCoords={deviceCoords}
          selectedMarkerId={selectedMarkerId}
          onSelectMarker={onSelectMarker}
          onSelectSegment={onSelectSegment}
          pinDropRole={pinDropRole}
          onDropCustomPin={onDropCustomPin}
          fitTrigger={fitTrigger}
          recenterTrigger={recenterTrigger}
          isFullscreen={isFullscreen}
        />

        {/* Map Legend Overlay */}
        {showLegend && (
          <div className="pointer-events-auto absolute bottom-3 left-3 z-[400] max-w-[250px] rounded-xl border border-border bg-card/95 p-2.5 text-[11px] shadow-card backdrop-blur-xs space-y-1.5">
            <p className="font-semibold text-foreground">Map Legend</p>
            <ul className="space-y-1">
              {activeSegmentStyles.map((styleKey) => {
                const cfg = SEGMENT_STYLE_CONFIG[styleKey];
                return (
                  <li key={styleKey} className="flex items-center gap-2">
                    <span
                      className="inline-block h-0.5 w-5 shrink-0"
                      style={{
                        borderTop: `3px ${
                          cfg.dashArray ? "dashed" : "solid"
                        } ${cfg.color}`,
                      }}
                    />
                    <span className="text-muted-foreground truncate">
                      {cfg.label}
                    </span>
                  </li>
                );
              })}
            </ul>
            <p className="text-[10px] text-muted-foreground/90 leading-snug pt-0.5 border-t border-border">
              Arcs connect verified station coordinates schematically rather than exact rail/road track geometry.
            </p>
          </div>
        )}
      </div>

      {/* Status & Accessible Textual Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-secondary/35 px-4 py-2 text-[11px] text-muted-foreground">
        <span>
          {geoStatus ??
            `${markers.length} geographical location(s) • Click any station marker to inspect details`}
        </span>

        <details className="group">
          <summary className="inline-flex cursor-pointer items-center gap-1 font-medium text-primary hover:underline">
            <List className="h-3 w-3" />
            <span>Accessible station list</span>
          </summary>
          <div className="mt-2 rounded-lg border border-border bg-card p-2.5 text-xs text-foreground max-h-40 overflow-y-auto">
            <ol className="space-y-1 list-decimal list-inside">
              {markers.map((m) => (
                <li key={m.id}>
                  <strong>{m.name}</strong>
                  {m.code ? ` (${m.code})` : ""} — {m.latitude.toFixed(4)}°N,{" "}
                  {m.longitude.toFixed(4)}°E
                  {m.scheduleNote ? ` • ${m.scheduleNote}` : ""}
                </li>
              ))}
            </ol>
          </div>
        </details>
      </div>
    </div>
  );

  if (isFullscreen) {
    return (
      <>
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs"
          onClick={() => setIsFullscreen(false)}
        />
        {mapCardContent}
      </>
    );
  }

  return mapCardContent;
}
