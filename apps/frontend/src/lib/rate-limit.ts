interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 10_000;

/**
 * Small in-memory fixed-window limiter for public AI endpoints.
 *
 * It protects a single Node process from casual abuse. Multi-replica setups
 * should put a shared limiter (gateway/Upstash) in front of these routes.
 */
export function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
): { ok: true } | { ok: false; retryAfter: number } {
  const now = Date.now();

  if (buckets.size > MAX_BUCKETS) {
    for (const [bucketKey, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(bucketKey);
    }
  }

  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true };
  }

  if (bucket.count >= limit) {
    return { ok: false, retryAfter: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) };
  }

  bucket.count += 1;
  return { ok: true };
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return forwarded || req.headers.get('x-real-ip')?.trim() || 'unknown';
}

export function requestKey(req: Request, scope: string): string {
  return `${scope}:${getClientIp(req)}`;
}

/** Clear all in-memory rate-limit buckets (running process only). */
export function resetRateLimits(scopePrefix?: string): number {
  if (!scopePrefix) {
    const count = buckets.size;
    buckets.clear();
    return count;
  }

  let count = 0;
  for (const key of buckets.keys()) {
    if (key.startsWith(`${scopePrefix}:`)) {
      buckets.delete(key);
      count += 1;
    }
  }

  return count;
}
