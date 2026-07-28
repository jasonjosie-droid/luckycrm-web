type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

const DEFAULT_WINDOW_MS = 5 * 60 * 1000;
const DEFAULT_LIMIT = 1000;
const MAX_BUCKETS = 50_000;

export function rateLimitCheck(
  key: string,
  opts: { windowMs?: number; limit?: number } = {},
): { ok: boolean; remaining: number; resetIn: number } {
  const windowMs = opts.windowMs ?? DEFAULT_WINDOW_MS;
  const limit = opts.limit ?? DEFAULT_LIMIT;
  const now = Date.now();

  if (buckets.size > MAX_BUCKETS) {
    for (const [k, b] of buckets) if (b.resetAt < now) buckets.delete(k);
  }

  let bucket = buckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    bucket = { count: 0, resetAt: now + windowMs };
    buckets.set(key, bucket);
  }

  bucket.count++;
  const remaining = Math.max(0, limit - bucket.count);
  const resetIn = Math.max(0, bucket.resetAt - now);
  return { ok: bucket.count <= limit, remaining, resetIn };
}

export function ipFromHeaders(req: Request): string {
  const xff = req.headers.get('x-forwarded-for');
  if (xff) return xff.split(',')[0].trim();
  const xri = req.headers.get('x-real-ip');
  if (xri) return xri.trim();
  return 'unknown';
}
