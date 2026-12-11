interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 6;
const ADMIN_MAX_REQUESTS = 60;

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
}

export function checkRateLimit(key: string, maxRequests = MAX_REQUESTS): RateLimitResult {
  const now = Date.now();
  const bucket = buckets.get(key);

  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return {
      allowed: true,
      retryAfterSeconds: Math.ceil(WINDOW_MS / 1000),
      remaining: maxRequests - 1,
    };
  }

  if (bucket.count >= maxRequests) {
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((bucket.resetAt - now) / 1000),
      remaining: 0,
    };
  }

  bucket.count += 1;
  return {
    allowed: true,
    retryAfterSeconds: Math.ceil((bucket.resetAt - now) / 1000),
    remaining: maxRequests - bucket.count,
  };
}

export function clientKey(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return headers.get("x-real-ip") ?? "unknown";
}

/** Админские мутации: тот же алгоритм, но рабочий лимит вместо антиспам-6. */
export function adminMutationRateLimitResult(headers: Headers) {
  return checkRateLimit(`admin:${clientKey(headers)}`, ADMIN_MAX_REQUESTS);
}
