import { NextResponse, type NextRequest } from 'next/server';
import { ipFromHeaders, rateLimitCheck } from '@/lib/rate-limit';

// P1e.2 (2026-08-03): all LPP endpoints now under /api/lpp/*. Legacy
// /api/extension/* fully removed — matcher trimmed.
export const config = {
  matcher: ['/api/lpp/:path*'],
};

export function middleware(req: NextRequest) {
  if (req.method === 'OPTIONS') return NextResponse.next();

  const ip = ipFromHeaders(req);
  const path = req.nextUrl.pathname;
  // Bucket key: <ip>|lpp|<subroute>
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
