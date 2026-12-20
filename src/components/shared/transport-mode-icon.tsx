import * as React from "react";
import {
  Bus,
  Car,
  CarTaxiFront,
  Footprints,
  Moon,
  Plane,
  TrainFront,
  TrainTrack,
  TramFront,
} from "lucide-react";
import type { TransportMode } from "@/types/journey";
import { cn } from "@/lib/utils";

const MODE_LABELS: Record<TransportMode | "rest_window", string> = {
  indian_railways: "Indian Railways",
  mumbai_local: "Suburban Local",
  metro: "Metro Rail",
  bus_govt: "State / City Bus",
  bus_private: "Intercity Coach",
  flight: "Flight",
  taxi: "Cab / Taxi",
  shared_cab: "Shared Cab",
  auto_rickshaw: "Auto-Rickshaw",
  walking: "Platform / Walk",
  personal_vehicle: "Personal Vehicle",
  rest_window: "Sleep & Prep",
};

export function getTransportModeLabel(mode: TransportMode | "rest_window"): string {
  return MODE_LABELS[mode];
}

export function TransportModeIcon({
  mode,
  className,
}: {
  mode: TransportMode | "rest_window";
  className?: string;
}) {
  const iconClass = cn("h-4 w-4 shrink-0", className);

  switch (mode) {
    case "indian_railways":
      return <TrainFront className={iconClass} aria-hidden="true" />;
    case "mumbai_local":
      return <TrainTrack className={iconClass} aria-hidden="true" />;
    case "metro":
      return <TramFront className={iconClass} aria-hidden="true" />;
    case "bus_govt":
    case "bus_private":
      return <Bus className={iconClass} aria-hidden="true" />;
    case "flight":
      return <Plane className={iconClass} aria-hidden="true" />;
    case "taxi":
    case "shared_cab":
    case "auto_rickshaw":
      return <CarTaxiFront className={iconClass} aria-hidden="true" />;
    case "personal_vehicle":
      return <Car className={iconClass} aria-hidden="true" />;
    case "rest_window":
      return <Moon className={iconClass} aria-hidden="true" />;
    case "walking":
    default:
      return <Footprints className={iconClass} aria-hidden="true" />;
  }
}
