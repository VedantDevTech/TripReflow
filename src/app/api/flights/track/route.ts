import { NextResponse, type NextRequest } from "next/server";
import {
  SESSION_COOKIE_NAME,
  unsealSessionTokenEdgeDetailed,
} from "@/lib/auth/edge-session";
import { getServerSession } from "@/lib/auth/session";
import { evaluateFlightConnectionRisk } from "@/features/recovery/flight-connection-risk";
import { getFlightTrackingQuotaStatus } from "@/lib/providers/flightapi-tracking-quota";
import {
  getFlightTrackingConfigSummary,
  trackFlightWithFlightApi,
} from "@/lib/providers/flightapi-tracking";
import {
  SlidingWindowRateLimiter,
  extractClientRateLimitKey,
} from "@/lib/providers/rate-limiter";

const trackUserLimiter = new SlidingWindowRateLimiter({
  maxRequests: 4,
  windowMs: 60_000,
});

/**
 * GET /api/flights/track?status=true
 *   Non-sensitive FlightAPI trial status, credit usage, and expiry date (zero API key).
 *
 * GET /api/flights/track?carrier=6E&num=107&date=2026-12-22&depap=PNQ&trigger=user
 *   Optional connection-risk params: onwardDep, onwardLabel, baggageMins, transferMins, reportingMins
 *   - Requires authenticated session (guest demo NEVER consumes trial credits!).
 *   - Requires `trigger=user` (manual refresh only; zero polling!).
 *   - Never exposes FLIGHT_TRACKING_API_KEY.
 */
export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;

  if (sp.get("status") === "true") {
    return NextResponse.json(
      {
        ok: true,
        config: getFlightTrackingConfigSummary(),
        quota: await getFlightTrackingQuotaStatus(),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const rawSessionCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!rawSessionCookie) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: "auth_required",
        errorMessage:
          "Sign in to track live flights. Guest demo mode uses simulated data and never consumes trial credits.",
      },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  let sessionSub: string | null = null;
  try {
    const session = await getServerSession();
    sessionSub = session?.sub ?? null;
  } catch {
    const fallback = await unsealSessionTokenEdgeDetailed(rawSessionCookie);
    sessionSub = fallback.ok ? fallback.session.sub : null;
  }

  if (!sessionSub) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: "auth_required",
        errorMessage:
          "Sign in to track live flights. Guest demo mode uses simulated data and never consumes trial credits.",
      },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (sp.get("trigger") !== "user") {
    return NextResponse.json(
      {
        ok: false,
        errorCode: "explicit_trigger_required",
        errorMessage:
          "Live flight tracking requires an explicit manual trigger (trigger=user). Background polling is disabled.",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const rateCheck = trackUserLimiter.check(
    `${sessionSub}:${extractClientRateLimitKey(request)}`
  );
  if (!rateCheck.allowed) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: "rate_limited",
        errorMessage:
          "Too many flight tracking requests. Please wait a minute before retrying.",
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(Math.ceil(rateCheck.retryAfterMs / 1000)),
          "Cache-Control": "no-store",
        },
      }
    );
  }

  const result = await trackFlightWithFlightApi({
    carrierCode: sp.get("carrier") ?? "",
    flightNumber: sp.get("num") ?? "",
    dateInput: sp.get("date") ?? "",
    departureAirportCode: sp.get("depap") ?? "",
  });

  let connectionRisk = null;
  const onwardDep = sp.get("onwardDep");
  if (result.ok && result.flight && onwardDep) {
    const baggageMins = Number.parseInt(sp.get("baggageMins") ?? "35", 10);
    const transferMins = Number.parseInt(sp.get("transferMins") ?? "45", 10);
    const reportingMins = Number.parseInt(sp.get("reportingMins") ?? "15", 10);
    connectionRisk = evaluateFlightConnectionRisk({
      trackedFlight: result.flight,
      onwardDepartureTime: onwardDep,
      onwardLabel: sp.get("onwardLabel") ?? "Onward connection",
      baggageAndExitMinutes: Number.isFinite(baggageMins) ? baggageMins : 35,
      transferDurationMinutes: Number.isFinite(transferMins)
        ? transferMins
        : 45,
      onwardReportingLeadMinutes: Number.isFinite(reportingMins)
        ? reportingMins
        : 15,
    });
  }

  const httpStatus = result.ok
    ? 200
    : result.errorCode === "invalid_query"
      ? 400
      : result.errorCode === "quota_exhausted" ||
          result.errorCode === "rate_limited" ||
          result.errorCode === "trial_expired"
        ? 429
        : 503;

  return NextResponse.json(
    { ...result, connectionRisk },
    { status: httpStatus, headers: { "Cache-Control": "no-store" } }
  );
}
