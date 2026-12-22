import { NextResponse, type NextRequest } from "next/server";
import {
  SESSION_COOKIE_NAME,
  unsealSessionTokenEdgeDetailed,
} from "@/lib/auth/edge-session";
import { getServerSession } from "@/lib/auth/session";
import {
  SlidingWindowRateLimiter,
  extractClientRateLimitKey,
} from "@/lib/providers/rate-limiter";
import { getRailKitQuotaStatus } from "@/lib/providers/railkit-quota";
import {
  getRailKitConfigSummary,
  searchRailKitTrainsBetween,
} from "@/lib/providers/railkit-rail";

// Strict per-user rate limit protecting the 50-request/month Basic RapidAPI budget
const railApiUserLimiter = new SlidingWindowRateLimiter({
  maxRequests: 6,
  windowMs: 60_000,
});

/**
 * GET /api/rail/trains?status=true
 *   Returns non-sensitive RailKit readiness, quota summary, and verified endpoint matrix.
 *
 * GET /api/rail/trains?from=PUNE&to=CSMT&date=2026-12-26&trigger=user
 *   Explicit user-triggered live schedule lookup.
 *   - Requires authenticated session (blocks anonymous quota exhaustion!).
 *   - Requires `trigger=user` (prevents accidental autocomplete or background polling!).
 *   - Never exposes RAIL_PROVIDER_API_KEY.
 */
export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;

  // Non-sensitive status & quota endpoint (safe for authenticated UI badges)
  if (sp.get("status") === "true") {
    const config = getRailKitConfigSummary();
    const quota = await getRailKitQuotaStatus();
    return NextResponse.json(
      {
        ok: true,
        config,
        quota,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  // Require authenticated user session so anonymous bots cannot drain the 50/month Basic quota
  const rawSessionCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!rawSessionCookie) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: "auth_required",
        errorMessage:
          "Sign in to run explicit live RailKit railway schedule searches. Demo routes remain available without login.",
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
          "Sign in to run explicit live RailKit railway schedule searches. Demo routes remain available without login.",
      },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  // Reject implicit autocomplete / polling traffic
  if (sp.get("trigger") !== "user") {
    return NextResponse.json(
      {
        ok: false,
        errorCode: "explicit_trigger_required",
        errorMessage:
          "Live RailKit queries require an explicit user search trigger (trigger=user). Autocomplete and background polling are prohibited.",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const limiterKey = `${sessionSub}:${extractClientRateLimitKey(request)}`;
  const rateCheck = railApiUserLimiter.check(limiterKey);
  if (!rateCheck.allowed) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: "rate_limited",
        errorMessage:
          "Too many railway search attempts. Please wait a minute before retrying.",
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

  const from = sp.get("from") ?? "";
  const to = sp.get("to") ?? "";
  const date = sp.get("date") ?? "";

  const result = await searchRailKitTrainsBetween({
    fromStnCode: from,
    toStnCode: to,
    dateISO: date,
  });

  const httpStatus = result.ok
    ? 200
    : result.errorCode === "invalid_station_code" ||
        result.errorCode === "invalid_date"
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
