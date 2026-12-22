import { NextResponse, type NextRequest } from "next/server";
import {
  SESSION_COOKIE_NAME,
  unsealSessionTokenEdgeDetailed,
} from "@/lib/auth/edge-session";
import { getServerSession } from "@/lib/auth/session";
import { DEFAULT_FLIGHT_TRANSFER_BUFFERS } from "@/features/routing/flight-multimodal";
import {
  SlidingWindowRateLimiter,
  extractClientRateLimitKey,
} from "@/lib/providers/rate-limiter";
import { getFlightQuotaStatus } from "@/lib/providers/serpapi-flight-quota";
import {
  getFlightProviderConfigSummary,
  searchSerpApiFlights,
  type FlightCabinClassCode,
} from "@/lib/providers/serpapi-flights";

// Strict per-user throttle protecting the 250-search/month free SerpApi budget
const flightApiUserLimiter = new SlidingWindowRateLimiter({
  maxRequests: 4,
  windowMs: 60_000,
});

/**
 * GET /api/flights/search?status=true
 *   Returns non-sensitive readiness, monthly quota (incl. external offset), and default buffers.
 *
 * GET /api/flights/search?from=PNQ&to=BLR&date=2026-12-29&adults=1&class=1&trigger=user
 *   Explicit user-triggered SerpApi Google Flights lookup.
 *   - Requires authenticated session (guest demo NEVER consumes paid/limited credits).
 *   - Requires `trigger=user` (prohibits autocomplete or background polling).
 *   - Never exposes FLIGHT_PROVIDER_API_KEY.
 */
export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;

  if (sp.get("status") === "true") {
    const config = getFlightProviderConfigSummary();
    const quota = await getFlightQuotaStatus();
    return NextResponse.json(
      {
        ok: true,
        config,
        quota,
        defaultBuffers: DEFAULT_FLIGHT_TRANSFER_BUFFERS,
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
          "Sign in to run live flight fare searches. Guest demo mode uses simulated data and never consumes API credits.",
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
          "Sign in to run live flight fare searches. Guest demo mode uses simulated data and never consumes API credits.",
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
          "Live flight searches require an explicit user trigger (trigger=user). Autocomplete and background polling are prohibited.",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const rateCheck = flightApiUserLimiter.check(
    `${sessionSub}:${extractClientRateLimitKey(request)}`
  );
  if (!rateCheck.allowed) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: "rate_limited",
        errorMessage:
          "Too many flight search attempts. Please wait a minute before retrying.",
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

  const adults = Number.parseInt(sp.get("adults") ?? "1", 10);
  const rawClass = Number.parseInt(sp.get("class") ?? "1", 10);
  const travelClass: FlightCabinClassCode =
    rawClass === 2 || rawClass === 3 || rawClass === 4 ? rawClass : 1;

  const result = await searchSerpApiFlights({
    departureAirportCode: sp.get("from") ?? "",
    arrivalAirportCode: sp.get("to") ?? "",
    outboundDateISO: sp.get("date") ?? "",
    adults: Number.isFinite(adults) ? adults : 1,
    travelClass,
  });

  const httpStatus = result.ok
    ? 200
    : result.errorCode === "invalid_airport_code" ||
        result.errorCode === "invalid_date" ||
        result.errorCode === "invalid_passengers"
      ? 400
      : result.errorCode === "quota_exhausted" ||
          result.errorCode === "rate_limited"
        ? 429
        : 503;

  return NextResponse.json(result, {
    status: httpStatus,
    headers: { "Cache-Control": "no-store" },
  });
}
