import { DEMO_STATIONS } from "@/data/demo/stations";
import type { RoadTransferOverride } from "@/features/routing/road-transfer-integration";
import type { NormalizedFlightItinerary } from "@/lib/providers/serpapi-flights";
import {
  addCalendarDaysISO,
  diffCalendarDaysISO,
  parseClockToMinutes,
} from "@/lib/utils";
import type {
  CandidateRoute,
  JourneyLeg,
  RecoveryAlternative,
  TransportMode,
} from "@/types/journey";

export interface FlightTransferBufferConfig {
  /** Domestic airport check-in, security & boarding lead time before departure (minutes) */
  domesticCheckInAndSecurityMinutes: number;
  /** Deplaning, baggage claim & terminal exit duration after landing (minutes) */
  baggageAndExitMinutes: number;
  /** Minimum safe layover between same-airport connecting flights (minutes) */
  minimumFlightLayoverMinutes: number;
  /** Extra transfer margin required when a flight itinerary changes airports mid-way */
  airportChangeExtraTransferMinutes: number;
}

export const DEFAULT_FLIGHT_TRANSFER_BUFFERS: FlightTransferBufferConfig = {
  domesticCheckInAndSecurityMinutes: 90,
  baggageAndExitMinutes: 35,
  minimumFlightLayoverMinutes: 60,
  airportChangeExtraTransferMinutes: 90,
};

export interface MultimodalSurfaceConnectorSpec {
  mode: Exclude<TransportMode, "flight">;
  operator: string;
  fromName: string;
  fromCode: string;
  toName: string;
  toCode: string;
  durationMinutes: number;
  distanceKm: number;
  fareINR: number;
  pricingModel: "per_passenger" | "per_vehicle";
  vehicleCapacity?: number;
  verifiedRoadOverride?: RoadTransferOverride;
}

function formatClock24FromMinutes(totalMinutes: number): {
  time24: string;
  dayOffset: number;
} {
  const dayOffset = Math.floor(totalMinutes / 1440);
  const mod = ((totalMinutes % 1440) + 1440) % 1440;
  const hh = String(Math.floor(mod / 60)).padStart(2, "0");
  const mm = String(mod % 60).padStart(2, "0");
  return { time24: `${hh}:${mm}`, dayOffset };
}

export interface DoorToDoorFlightRouteResult {
  route: CandidateRoute;
  isConnectionFeasible: boolean;
  infeasibilityReason?: string;
  hasVerifiedFare: boolean;
  bufferConfig: FlightTransferBufferConfig;
  flightSubtotalINR: number | null;
  connectorSubtotalINR: number;
  totalDoorToDoorCostINR: number | null;
}

/**
 * Wraps a normalized SerpApi flight itinerary with optional origin access (cab/bus/metro/train)
 * and destination egress (train/bus/metro/last-mile cab/auto) connectors, applying explicit
 * check-in, security, baggage claim, and airport-change buffers.
 *
 * Never invents missing fares and never recommends an impossible connection.
 */
export function buildDoorToDoorFlightRoute(params: {
  flight: NormalizedFlightItinerary;
  originConnector?: MultimodalSurfaceConnectorSpec;
  destinationConnector?: MultimodalSurfaceConnectorSpec;
  bufferConfig?: Partial<FlightTransferBufferConfig>;
}): DoorToDoorFlightRouteResult {
  const { flight, originConnector, destinationConnector } = params;
  const buffers: FlightTransferBufferConfig = {
    ...DEFAULT_FLIGHT_TRANSFER_BUFFERS,
    ...(params.bufferConfig ?? {}),
  };

  // Validate minimum layover / airport-change constraints inside connecting flight itinerary
  for (const lo of flight.layovers) {
    const minRequired = lo.isAirportChange
      ? buffers.minimumFlightLayoverMinutes +
        buffers.airportChangeExtraTransferMinutes
      : buffers.minimumFlightLayoverMinutes;
    if (lo.durationMinutes < minRequired) {
      return {
        route: toBaseFlightCandidateRoute(flight, buffers),
        isConnectionFeasible: false,
        infeasibilityReason: lo.isAirportChange
          ? `Airport-change layover at ${lo.airportCode} (${lo.durationMinutes} min) is shorter than required ${minRequired} min buffer.`
          : `Flight layover at ${lo.airportCode} (${lo.durationMinutes} min) is shorter than minimum ${minRequired} min buffer.`,
        hasVerifiedFare: flight.totalFareINR !== null,
        bufferConfig: buffers,
        flightSubtotalINR: flight.totalFareINR,
        connectorSubtotalINR: 0,
        totalDoorToDoorCostINR: null,
      };
    }
  }

  const firstDepAbs = parseClockToMinutes(flight.departureLocalTime24, 0);
  const lastArrAbs = parseClockToMinutes(
    flight.arrivalLocalTime24,
    flight.arrivalDayOffset
  );

  const legs: JourneyLeg[] = [];
  let connectorCostINR = 0;

  // Origin access leg (backward-scheduled to arrive checkIn+security minutes BEFORE takeoff)
  let minimumTransferMarginMinutes =
    flight.layovers.length > 0
      ? Math.min(...flight.layovers.map((l) => l.durationMinutes))
      : buffers.domesticCheckInAndSecurityMinutes;

  if (originConnector) {
    const road =
      originConnector.verifiedRoadOverride &&
      !originConnector.verifiedRoadOverride.requiresUserConfirmation
        ? originConnector.verifiedRoadOverride
        : null;
    const accessDuration = road
      ? road.durationMinutes
      : originConnector.durationMinutes;
    const accessDistance = road ? road.distanceKm : originConnector.distanceKm;

    const accessArrAbs = firstDepAbs - buffers.domesticCheckInAndSecurityMinutes;
    const accessDepAbs = accessArrAbs - accessDuration;
    const depFmt = formatClock24FromMinutes(accessDepAbs);
    const arrFmt = formatClock24FromMinutes(accessArrAbs);

    legs.push({
      id: `${flight.id}-access`,
      mode: originConnector.mode,
      operator: `${originConnector.operator}${road ? " (Road verified)" : " (Estimated connector)"}`,
      fromStation: originConnector.fromName,
      fromCode: originConnector.fromCode,
      toStation: originConnector.toName,
      toCode: originConnector.toCode,
      departureTime24: depFmt.time24,
      departureDayOffset: depFmt.dayOffset,
      arrivalTime24: arrFmt.time24,
      arrivalDayOffset: arrFmt.dayOffset,
      durationMinutes: accessDuration,
      distanceKm: accessDistance,
      estimatedFareINR: originConnector.fareINR,
      pricingModel: originConnector.pricingModel,
      vehicleCapacity: originConnector.vehicleCapacity,
      platformNote: `Includes ${buffers.domesticCheckInAndSecurityMinutes} min airport check-in & security buffer (configurable)`,
    });
    connectorCostINR += originConnector.fareINR;
    minimumTransferMarginMinutes = Math.min(
      minimumTransferMarginMinutes,
      buffers.domesticCheckInAndSecurityMinutes
    );
  }

  // Flight legs
  const perLegFare =
    flight.perAdultFareINR !== null
      ? Math.round(flight.perAdultFareINR / flight.legs.length)
      : 0;

  flight.legs.forEach((fLeg, idx) => {
    const depOffset = Math.max(
      0,
      diffCalendarDaysISO(
        fLeg.departureLocalDateISO,
        flight.departureLocalDateISO
      )
    );
    const arrOffset = Math.max(
      depOffset,
      diffCalendarDaysISO(
        fLeg.arrivalLocalDateISO,
        flight.departureLocalDateISO
      )
    );
    legs.push({
      id: `${flight.id}-fleg-${idx + 1}`,
      mode: "flight",
      operator: `${fLeg.airline} ${fLeg.flightNumber} (SerpApi Search)`,
      serviceCode: fLeg.flightNumber,
      fromStation: fLeg.departureAirportName,
      fromCode: fLeg.departureAirportCode,
      toStation: fLeg.arrivalAirportName,
      toCode: fLeg.arrivalAirportCode,
      departureTime24: fLeg.departureLocalTime24,
      departureDayOffset: depOffset,
      arrivalTime24: fLeg.arrivalLocalTime24,
      arrivalDayOffset: arrOffset,
      durationMinutes: fLeg.durationMinutes,
      distanceKm: 0,
      estimatedFareINR: perLegFare,
      pricingModel: "per_passenger",
      platformNote: `${fLeg.travelClass}${fLeg.airplane ? ` • ${fLeg.airplane}` : ""} • Search result (not confirmed booking)`,
    });
  });

  // Destination egress leg (forward-scheduled after baggage claim & exit buffer)
  if (destinationConnector) {
    const road =
      destinationConnector.verifiedRoadOverride &&
      !destinationConnector.verifiedRoadOverride.requiresUserConfirmation
        ? destinationConnector.verifiedRoadOverride
        : null;
    const egressDuration = road
      ? road.durationMinutes
      : destinationConnector.durationMinutes;
    const egressDistance = road
      ? road.distanceKm
      : destinationConnector.distanceKm;

    const egressDepAbs = lastArrAbs + buffers.baggageAndExitMinutes;
    const egressArrAbs = egressDepAbs + egressDuration;
    const depFmt = formatClock24FromMinutes(egressDepAbs);
    const arrFmt = formatClock24FromMinutes(egressArrAbs);

    legs.push({
      id: `${flight.id}-egress`,
      mode: destinationConnector.mode,
      operator: `${destinationConnector.operator}${road ? " (Road verified)" : " (Estimated connector)"}`,
      fromStation: destinationConnector.fromName,
      fromCode: destinationConnector.fromCode,
      toStation: destinationConnector.toName,
      toCode: destinationConnector.toCode,
      departureTime24: depFmt.time24,
      departureDayOffset: depFmt.dayOffset,
      arrivalTime24: arrFmt.time24,
      arrivalDayOffset: arrFmt.dayOffset,
      durationMinutes: egressDuration,
      distanceKm: egressDistance,
      estimatedFareINR: destinationConnector.fareINR,
      pricingModel: destinationConnector.pricingModel,
      vehicleCapacity: destinationConnector.vehicleCapacity,
      platformNote: `Includes ${buffers.baggageAndExitMinutes} min baggage & terminal exit buffer (configurable)`,
    });
    connectorCostINR += destinationConnector.fareINR;
    minimumTransferMarginMinutes = Math.min(
      minimumTransferMarginMinutes,
      buffers.baggageAndExitMinutes
    );
  }

  const firstLeg = legs[0]!;
  const lastLeg = legs[legs.length - 1]!;
  const startAbs = parseClockToMinutes(
    firstLeg.departureTime24,
    firstLeg.departureDayOffset ?? 0
  );
  const endAbs = parseClockToMinutes(
    lastLeg.arrivalTime24,
    lastLeg.arrivalDayOffset ?? 0
  );
  const totalDurationMinutes = Math.max(
    flight.totalDurationMinutes,
    endAbs - startAbs
  );

  const originHub = DEMO_STATIONS.find(
    (s) => s.code.toUpperCase() === firstLeg.fromCode.toUpperCase()
  );
  const destHub = DEMO_STATIONS.find(
    (s) => s.code.toUpperCase() === lastLeg.toCode.toUpperCase()
  );

  const hasVerifiedFare = flight.totalFareINR !== null;
  const totalDoorToDoorCostINR =
    flight.totalFareINR !== null
      ? flight.totalFareINR + connectorCostINR
      : null;

  const baseCost1Pax =
    flight.perAdultFareINR !== null
      ? flight.perAdultFareINR + connectorCostINR
      : connectorCostINR;

  const modeLabels = Array.from(
    new Set(
      legs.map((l) =>
        l.mode === "flight"
          ? "Flight"
          : l.mode === "indian_railways"
            ? "Train"
            : l.mode === "metro"
              ? "Metro"
              : l.mode === "bus_govt" || l.mode === "bus_private"
                ? "Bus"
                : "Cab/Auto"
      )
    )
  ).join(" + ");

  const filterCats = Array.from(
    new Set([
      "flights" as const,
      ...(legs.some((l) => l.mode === "indian_railways") ? (["trains"] as const) : []),
      ...(legs.some((l) => l.mode === "bus_govt" || l.mode === "bus_private")
        ? (["buses"] as const)
        : []),
      ...(legs.some((l) => l.mode === "metro") ? (["metro"] as const) : []),
    ])
  );

  const route: CandidateRoute = {
    id: `${flight.id}${originConnector ? `-${originConnector.mode}` : ""}${destinationConnector ? `-${destinationConnector.mode}` : ""}`,
    originCity: originHub?.city ?? flight.departureAirportCode,
    destinationCity: destHub?.city ?? flight.arrivalAirportCode,
    originLocationIds: originHub ? [originHub.id] : undefined,
    destinationLocationIds: destHub ? [destHub.id] : undefined,
    viaSummary:
      flight.stopsCount === 0
        ? `${flight.departureAirportCode} → ${flight.arrivalAirportCode} (Direct • ${flight.primaryAirline})`
        : `${flight.departureAirportCode} → ${flight.layovers.map((l) => l.airportCode).join(" → ")} → ${flight.arrivalAirportCode} (${flight.stopsCount} stop${flight.stopsCount > 1 ? "s" : ""})`,
    intermediateHubs: flight.layovers.map((l) => l.airportCode),
    isDirectAvailable: flight.stopsCount === 0,
    modeCombinationLabel: modeLabels,
    primaryFilterCategory: filterCats,
    legs,
    totalDurationMinutes,
    totalCostINR: baseCost1Pax,
    totalDistanceKm: Number(
      legs.reduce((acc, l) => acc + l.distanceKm, 0).toFixed(1)
    ),
    transferCount: Math.max(0, legs.length - 1),
    minimumTransferMarginMinutes,
    restOpportunityMinutes: flight.isOvernight ? 240 : 0,
    reliability: flight.hasAirportChange
      ? "variable"
      : flight.stopsCount === 0
        ? "high"
        : "moderate",
    reliabilityReason: flight.hasAirportChange
      ? "Includes airport change between connecting flights (extra transfer time required)."
      : "Provider flight search result (not live tracking or confirmed seat availability).",
    recommendedFor: ["fastest"],
    recommendedBadge: flight.isBestFlight ? "Best Flight" : "Provider Flight",
    isIllustrativeDemo: true,
  };

  return {
    route,
    isConnectionFeasible: true,
    hasVerifiedFare,
    bufferConfig: buffers,
    flightSubtotalINR: flight.totalFareINR,
    connectorSubtotalINR: connectorCostINR,
    totalDoorToDoorCostINR,
  };
}

function toBaseFlightCandidateRoute(
  flight: NormalizedFlightItinerary,
  buffers: FlightTransferBufferConfig
): CandidateRoute {
  return {
    id: flight.id,
    originCity: flight.departureAirportCode,
    destinationCity: flight.arrivalAirportCode,
    viaSummary: `${flight.departureAirportCode} → ${flight.arrivalAirportCode}`,
    isDirectAvailable: flight.stopsCount === 0,
    modeCombinationLabel: "Flight",
    primaryFilterCategory: ["flights"],
    legs: [],
    totalDurationMinutes: flight.totalDurationMinutes,
    totalCostINR: flight.perAdultFareINR ?? 0,
    totalDistanceKm: 0,
    transferCount: flight.stopsCount,
    minimumTransferMarginMinutes: buffers.minimumFlightLayoverMinutes,
    restOpportunityMinutes: 0,
    reliability: "variable",
    reliabilityReason: "Infeasible connection buffer",
    recommendedFor: [],
    isIllustrativeDemo: true,
  };
}

/**
 * Converts normalized SerpApi flights with verified fares into TripReflow recovery alternatives
 * compatible with `evaluateRecoveryOptions()`, honoring check-in/security & access transfer buffers.
 */
export function buildFlightRecoveryAlternatives(params: {
  flights: NormalizedFlightItinerary[];
  baseJourneyCostPerPassengerINR: number;
  originStationCode: string;
  originStationName: string;
  switchingStationSequence: number;
  stationScheduledArrival24: string;
  stationScheduledDayOffset?: number;
  accessTransferDurationMinutes: number;
  bufferConfig?: Partial<FlightTransferBufferConfig>;
}): RecoveryAlternative[] {
  const buffers: FlightTransferBufferConfig = {
    ...DEFAULT_FLIGHT_TRANSFER_BUFFERS,
    ...(params.bufferConfig ?? {}),
  };

  return params.flights
    .filter((f) => f.perAdultFareINR !== null) // Never claim missing fares as affordable recovery options!
    .map((f) => {
      const extraCost = Math.max(
        0,
        (f.perAdultFareINR ?? 0) - params.baseJourneyCostPerPassengerINR
      );
      const arrDateLabel =
        f.arrivalDayOffset > 0
          ? `${f.arrivalLocalTime24} (+${f.arrivalDayOffset}d)`
          : f.arrivalLocalTime24;

      return {
        id: `rec-${f.id}`,
        strategyType: "multimodal_air_bridge",
        title: `${f.primaryAirline} ${f.flightNumbers.join("/")} (${f.departureAirportCode}→${f.arrivalAirportCode})`,
        switchingPoint: params.originStationName,
        switchingStationCode: params.originStationCode,
        switchingStationSequence: params.switchingStationSequence,
        stationScheduledArrival24: params.stationScheduledArrival24,
        stationScheduledDayOffset: params.stationScheduledDayOffset ?? 0,
        alternativeDeparture24: f.departureLocalTime24,
        alternativeDepartureDayOffset: 0,
        destinationArrival24: f.arrivalLocalTime24,
        destinationArrivalDayOffset: f.arrivalDayOffset,
        transferDurationMinutes: params.accessTransferDurationMinutes,
        bookingCutoffMinutes: buffers.domesticCheckInAndSecurityMinutes + 30,
        reportingLeadMinutes: buffers.domesticCheckInAndSecurityMinutes,
        departureTimeLabel: `${f.departureLocalDateISO} ${f.departureLocalTime24}`,
        arrivalTimeLabel: `${addCalendarDaysISO(f.departureLocalDateISO, f.arrivalDayOffset)} ${arrDateLabel}`,
        additionalCostINR: extraCost,
        pricingModel: "per_passenger",
        seatAvailabilityStatus: "limited",
        availableSeatsCount: 0, // Unknown — never invent confirmed seat count from search API!
        timeDeltaLabel: `${f.totalDurationMinutes} min flight`,
        modes: ["taxi", "flight"],
        summary: `${f.stopsCount === 0 ? "Direct" : `${f.stopsCount}-stop`} ${f.cabinClass} search fare ₹${f.perAdultFareINR}/adult. Seat availability not confirmed.`,
        applicableWhenStatuses: ["high_risk", "missed", "tight"],
        scheduleType: "fixed_schedule",
        transfersCount: Math.max(1, f.stopsCount + 1),
        reliability: f.hasAirportChange ? "variable" : "high",
        bookingStatusLabel: "Search result — confirm fare & seats before booking",
        isIllustrativeDemo: true,
      };
    });
}
