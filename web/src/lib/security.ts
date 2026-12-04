interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateLimitBucket>();
const MAX_BUCKETS = 5000;

export function extractClientIp(headers: Headers): string {
  const xff = headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) {
      return first;
    }
  }
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) {
    return realIp;
  }
  return "unknown";
}

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number,
  nowMs: number = Date.now(),
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  if (rateBuckets.size >= MAX_BUCKETS) {
    for (const [k, bucket] of rateBuckets.entries()) {
      if (bucket.resetAt <= nowMs) {
        rateBuckets.delete(k);
      }
    }
  }

  const existing = rateBuckets.get(key);
  if (!existing || existing.resetAt <= nowMs) {
    rateBuckets.set(key, { count: 1, resetAt: nowMs + windowMs });
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - 1),
      retryAfterSeconds: Math.ceil(windowMs / 1000),
    };
  }

  if (existing.count >= maxRequests) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - nowMs) / 1000)),
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - existing.count),
    retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - nowMs) / 1000)),
  };
}

export function isSameOriginRequest(
  headers: Headers,
  configuredSiteUrl: string | undefined = process.env.NEXT_PUBLIC_SITE_URL,
): boolean {
  const origin = headers.get("origin")?.trim();
  const referer = headers.get("referer")?.trim();
  const candidate = origin || referer;
  if (!candidate) {
    return true;
  }

  let candidateHost: string;
  try {
    candidateHost = new URL(candidate).host.toLowerCase();
  } catch {
    return false;
  }

  const allowedHosts = new Set<string>();
  const hostHeader = headers.get("x-forwarded-host") || headers.get("host");
  if (hostHeader) {
    allowedHosts.add(hostHeader.split(",")[0].trim().toLowerCase());
  }
  if (configuredSiteUrl?.trim()) {
    try {
      allowedHosts.add(new URL(configuredSiteUrl.trim()).host.toLowerCase());
    } catch {
      // Ignore malformed NEXT_PUBLIC_SITE_URL
    }
  }

  if (allowedHosts.size === 0) {
    return true;
  }
  return allowedHosts.has(candidateHost);
}
