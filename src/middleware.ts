import { NextResponse, type NextRequest } from 'next/server';
import { ipFromHeaders, rateLimitCheck } from '@/lib/rate-limit';

// P1e (2026-08-02): matcher extended to /api/lpp/* alongside legacy /api/extension/*
// remaining routes (2fa-code, ack, stream, sync/deep-sync — pending LPP migration).
// /api/lpp/sync already has inline rate limit; middleware adds defence-in-depth
// + covers future /api/lpp/* endpoints uniformly.
export const config = {
  matcher: ['/api/extension/:path*', '/api/lpp/:path*'],
};

export function middleware(req: NextRequest) {
  if (req.method === 'OPTIONS') return NextResponse.next();

  const ip = ipFromHeaders(req);
  const path = req.nextUrl.pathname;
  // Bucket key: <ip>|<path segment 3> — either 'extension|<subroute>' or 'lpp|<subroute>'.
  const key = `${ip}|${path.split('/').slice(2, 4).join('/')}`;
  const limit = path.includes('/sync') ? 600 : 1200;

  const result = rateLimitCheck(key, { limit, windowMs: 5 * 60 * 1000 });

  const res = result.ok
    ? NextResponse.next()
    : NextResponse.json(
        { ok: false, error: 'rate-limited', resetInSec: Math.ceil(result.resetIn / 1000) },
        { status: 429 },
      );

  res.headers.set('X-RateLimit-Limit', String(limit));
  res.headers.set('X-RateLimit-Remaining', String(result.remaining));
  res.headers.set('X-RateLimit-Reset', String(Math.ceil(result.resetIn / 1000)));
  return res;
}
