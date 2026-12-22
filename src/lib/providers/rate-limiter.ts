/**
 * Lightweight in-memory sliding-window rate limiter & outbound provider throttle.
 * Protects keyless public APIs (Open-Meteo, OSRM demo) and TripReflow API routes
 * against burst abuse without requiring external Redis infrastructure.
 */

interface WindowBucket {
  timestampsMs: number[];
}

export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, WindowBucket>();
  private readonly maxRequests: number;
  private readonly windowMs: number;

  constructor(options: { maxRequests: number; windowMs: number }) {
    this.maxRequests = Math.max(1, options.maxRequests);
    this.windowMs = Math.max(100, options.windowMs);
  }

  public check(
    key: string,
    nowMs = Date.now()
  ): {
    allowed: boolean;
    remaining: number;
    retryAfterMs: number;
  } {
    const normalizedKey = key.trim() || "global";
    const cutoff = nowMs - this.windowMs;
    const bucket = this.buckets.get(normalizedKey) ?? { timestampsMs: [] };

    bucket.timestampsMs = bucket.timestampsMs.filter((ts) => ts > cutoff);

    if (bucket.timestampsMs.length >= this.maxRequests) {
      const oldest = bucket.timestampsMs[0] ?? nowMs;
      const retryAfterMs = Math.max(50, oldest + this.windowMs - nowMs);
      this.buckets.set(normalizedKey, bucket);
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs,
      };
    }

    bucket.timestampsMs.push(nowMs);
    this.buckets.set(normalizedKey, bucket);

    // Periodic bounded cleanup so memory never grows unbounded
    if (this.buckets.size > 1000) {
      for (const [k, b] of this.buckets.entries()) {
        if (b.timestampsMs.every((ts) => ts <= cutoff)) {
          this.buckets.delete(k);
        }
      }
    }

    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - bucket.timestampsMs.length),
      retryAfterMs: 0,
    };
  }

  public reset(): void {
    this.buckets.clear();
  }
}

export function extractClientRateLimitKey(request: Request): string {
  const forwardedFor = request.headers
    .get("x-forwarded-for")
    ?.split(",")[0]
    ?.trim();
  const realIp = request.headers.get("x-real-ip")?.trim();
  return forwardedFor || realIp || "local-client";
}
