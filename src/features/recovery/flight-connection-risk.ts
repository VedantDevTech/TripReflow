import {
  parseFlightApiTimestampMs,
  type NormalizedTrackedFlight,
} from "@/lib/providers/flightapi-tracking";
import type { ConnectionRiskStatus } from "@/types/journey";

export interface FlightOnwardConnectionInput {
  trackedFlight: NormalizedTrackedFlight;
  /** Onward service scheduled departure timestamp (ISO or "HH:mm" / "YYYY-MM-DD HH:mm") */
  onwardDepartureTime: string;
  onwardLabel: string;
  /** Baggage claim & terminal exit buffer (minutes, default 35) */
  baggageAndExitMinutes?: number;
  /** Onward transfer duration (road/rail/metro minutes — pass verified HeiGIT road duration when available) */
  transferDurationMinutes: number;
  transferSourceLabel?: string;
  /** Reporting/boarding lead time required at onward service (minutes, default 15) */
  onwardReportingLeadMinutes?: number;
  /** Alternative connection options to compare (never auto-booked or cancelled) */
  alternativeConnections?: {
    id: string;
    label: string;
    departureTime: string;
    additionalCostINR: number;
  }[];
}

export interface FlightConnectionRiskResult {
  status: ConnectionRiskStatus | "cancelled" | "diverted";
  originalScheduledArrival: string | null;
  effectiveArrival: string | null;
  effectiveArrivalBasis: NormalizedTrackedFlight["arrivalDelayBasis"] | "scheduled";
  arrivalDelayMinutes: number | null;
  baggageAndExitMinutes: number;
  transferDurationMinutes: number;
  transferSourceLabel: string;
  onwardReportingLeadMinutes: number;
  earliestReadyMinutesAfterArrival: number;
  remainingBufferMinutes: number | null;
  lastSafeDepartureISO: string | null;
  headline: string;
  explanation: string;
  recommendedAlternatives: {
    id: string;
    label: string;
    departureTime: string;
    additionalCostINR: number;
    bufferMinutes: number;
    isFeasible: boolean;
  }[];
}

/**
 * Deterministic connection-risk recalculation triggered when updated flight tracking
 * (actual gate arrival, estimated arrival, landing, delay, cancellation, or diversion) arrives.
 *
 * Preserves the original scheduled itinerary for comparison and NEVER auto-cancels or rebooks.
 */
export function evaluateFlightConnectionRisk(
  input: FlightOnwardConnectionInput
): FlightConnectionRiskResult {
  const { trackedFlight } = input;
  const baggageAndExitMinutes = Math.max(
    0,
    Math.round(input.baggageAndExitMinutes ?? 35)
  );
  const transferDurationMinutes = Math.max(
    0,
    Math.round(input.transferDurationMinutes)
  );
  const onwardReportingLeadMinutes = Math.max(
    0,
    Math.round(input.onwardReportingLeadMinutes ?? 15)
  );
  const transferSourceLabel =
    input.transferSourceLabel ?? "Estimated airport exit & road transfer";

  const totalGroundBufferMinutes =
    baggageAndExitMinutes +
    transferDurationMinutes +
    onwardReportingLeadMinutes;

  const evalAlts = (readyMs: number | null) =>
    (input.alternativeConnections ?? []).map((alt) => {
      const altDepMs = parseFlightApiTimestampMs(
        alt.departureTime,
        trackedFlight.queryDateYYYYMMDD
      );
      if (readyMs === null || altDepMs === null) {
        return { ...alt, bufferMinutes: 0, isFeasible: false };
      }
      const bufferMinutes = Math.round((altDepMs - readyMs) / 60_000);
      return {
        ...alt,
        bufferMinutes,
        isFeasible: bufferMinutes >= 0,
      };
    });

  // Handle cancelled / diverted immediately
  if (trackedFlight.status === "cancelled") {
    return {
      status: "cancelled",
      originalScheduledArrival: trackedFlight.arrival.scheduledTime,
      effectiveArrival: null,
      effectiveArrivalBasis: "unavailable",
      arrivalDelayMinutes: null,
      baggageAndExitMinutes,
      transferDurationMinutes,
      transferSourceLabel,
      onwardReportingLeadMinutes,
      earliestReadyMinutesAfterArrival: totalGroundBufferMinutes,
      remainingBufferMinutes: null,
      lastSafeDepartureISO: null,
      headline: `${trackedFlight.fullFlightCode} Cancelled — Onward Connection Disrupted`,
      explanation:
        "Original flight is cancelled. Review alternative connections below. TripReflow never automatically cancels or rebooks tickets.",
      recommendedAlternatives: (input.alternativeConnections ?? []).map((a) => ({
        ...a,
        bufferMinutes: 0,
        isFeasible: true,
      })),
    };
  }

  if (trackedFlight.status === "diverted") {
    return {
      status: "diverted",
      originalScheduledArrival: trackedFlight.arrival.scheduledTime,
      effectiveArrival: null,
      effectiveArrivalBasis: "unavailable",
      arrivalDelayMinutes: null,
      baggageAndExitMinutes,
      transferDurationMinutes,
      transferSourceLabel,
      onwardReportingLeadMinutes,
      earliestReadyMinutesAfterArrival: totalGroundBufferMinutes,
      remainingBufferMinutes: null,
      lastSafeDepartureISO: null,
      headline: `${trackedFlight.fullFlightCode} Diverted — Connection At Severe Risk`,
      explanation:
        "Flight diverted from its scheduled arrival airport. Confirm updated landing airport before departing for your onward connection.",
      recommendedAlternatives: (input.alternativeConnections ?? []).map((a) => ({
        ...a,
        bufferMinutes: 0,
        isFeasible: true,
      })),
    };
  }

  const effectiveArrival =
    trackedFlight.arrival.inGateTime ??
    trackedFlight.arrival.estimatedTime ??
    trackedFlight.arrival.onGroundTime ??
    trackedFlight.arrival.scheduledTime;

  const effectiveArrivalBasis: FlightConnectionRiskResult["effectiveArrivalBasis"] =
    trackedFlight.arrival.inGateTime
      ? "in_gate_actual"
      : trackedFlight.arrival.estimatedTime
        ? "estimated"
        : trackedFlight.arrival.onGroundTime
          ? "on_ground_actual"
          : trackedFlight.arrival.scheduledTime
            ? "scheduled"
            : "unavailable";

  const arrivalMs = parseFlightApiTimestampMs(
    effectiveArrival,
    trackedFlight.queryDateYYYYMMDD
  );
  const onwardDepMs = parseFlightApiTimestampMs(
    input.onwardDepartureTime,
    trackedFlight.queryDateYYYYMMDD
  );

  if (arrivalMs === null || onwardDepMs === null) {
    return {
      status: "insufficient_data",
      originalScheduledArrival: trackedFlight.arrival.scheduledTime,
      effectiveArrival,
      effectiveArrivalBasis,
      arrivalDelayMinutes: trackedFlight.arrivalDelayMinutes,
      baggageAndExitMinutes,
      transferDurationMinutes,
      transferSourceLabel,
      onwardReportingLeadMinutes,
      earliestReadyMinutesAfterArrival: totalGroundBufferMinutes,
      remainingBufferMinutes: null,
      lastSafeDepartureISO: null,
      headline: "Insufficient Timing Data for Connection Risk",
      explanation:
        "Arrival or onward departure timestamp is unavailable from the provider. Enter delays manually to estimate risk.",
      recommendedAlternatives: evalAlts(null),
    };
  }

  const readyMs = arrivalMs + totalGroundBufferMinutes * 60_000;
  const remainingBufferMinutes = Math.round((onwardDepMs - readyMs) / 60_000);
  const lastSafeDepartureMs =
    onwardDepMs - (transferDurationMinutes + onwardReportingLeadMinutes) * 60_000;
  const lastSafeDepartureISO = new Date(lastSafeDepartureMs).toISOString();

  let status: ConnectionRiskStatus;
  let headline: string;
  let explanation: string;

  if (remainingBufferMinutes < 0) {
    status = "missed";
    headline = `Missed Connection by ${Math.abs(remainingBufferMinutes)} min`;
    explanation = `After ${baggageAndExitMinutes}m baggage/exit, ${transferDurationMinutes}m transfer, and ${onwardReportingLeadMinutes}m boarding lead time, you reach ${input.onwardLabel} ${Math.abs(remainingBufferMinutes)} min after departure.`;
  } else if (remainingBufferMinutes < 15) {
    status = "high_risk";
    headline = `High-Risk Connection (${remainingBufferMinutes} min buffer)`;
    explanation = `Any extra baggage, immigration, or road delay could cause you to miss ${input.onwardLabel}. Review backup options now.`;
  } else if (remainingBufferMinutes < 30) {
    status = "tight";
    headline = `Tight Connection (${remainingBufferMinutes} min buffer)`;
    explanation = `Connection to ${input.onwardLabel} is reachable if exit and transfer stay on schedule (${transferSourceLabel}).`;
  } else {
    status = "safe";
    headline = `Connection Safe (${remainingBufferMinutes} min buffer)`;
    explanation = `Comfortable margin remaining before ${input.onwardLabel} after baggage, exit, transfer, and boarding buffers.`;
  }

  return {
    status,
    originalScheduledArrival: trackedFlight.arrival.scheduledTime,
    effectiveArrival,
    effectiveArrivalBasis,
    arrivalDelayMinutes: trackedFlight.arrivalDelayMinutes,
    baggageAndExitMinutes,
    transferDurationMinutes,
    transferSourceLabel,
    onwardReportingLeadMinutes,
    earliestReadyMinutesAfterArrival: totalGroundBufferMinutes,
    remainingBufferMinutes,
    lastSafeDepartureISO,
    headline,
    explanation,
    recommendedAlternatives: evalAlts(readyMs),
  };
}
