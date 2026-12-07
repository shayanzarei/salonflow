/**
 * Tiny in-memory sliding-window rate limiter for public write endpoints.
 * Not durable across instances — pair with edge/WAF in production.
 */

type Bucket = { timestamps: number[] };

const buckets = new Map<string, Bucket>();

export function rateLimit(input: {
  key: string;
  limit: number;
  windowMs: number;
}): { ok: true } | { ok: false; retryAfterSec: number } {
  const now = Date.now();
  const bucket = buckets.get(input.key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter(
    (t) => now - t < input.windowMs
  );
  if (bucket.timestamps.length >= input.limit) {
    const oldest = bucket.timestamps[0] ?? now;
    const retryAfterSec = Math.max(
      1,
      Math.ceil((input.windowMs - (now - oldest)) / 1000)
    );
    buckets.set(input.key, bucket);
    return { ok: false, retryAfterSec };
  }
  bucket.timestamps.push(now);
  buckets.set(input.key, bucket);
  return { ok: true };
}

/** Test-only helper. */
export function _resetRateLimitForTests() {
  buckets.clear();
}
