import { NextResponse } from 'next/server';
import { rollupRecent } from '@/lib/rollup';
import { runAsSystem } from '@/lib/ws-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

// POST /api/cron/rollup
// Called by scheduler with Bearer CRON_TOKEN. Rebuilds last 7 days rollup.
export async function POST(req: Request) {
  const token = process.env.CRON_TOKEN || '';
  if (!token) return NextResponse.json({ ok: false, error: 'cron-not-configured' }, { status: 500 });
  const auth = req.headers.get('authorization') || '';
  if (auth !== `Bearer ${token}`) return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });

  try {
    const startMs = Date.now();
    // P-B.5: rollup buckets every workspace by design → explicit system scope.
    const result = await runAsSystem(() => rollupRecent(7));
    // Dashboard v1 Phase A: advisory-lock skip is not an error — surface as ok w/ flag.
    return NextResponse.json({
      ok: true,
      durationMs: Date.now() - startMs,
      ...result,
    });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 500 });
  }
}

// GET — manual trigger for admin (auth via session)
export async function GET(req: Request) {
  const { checkApiRole } = await import('@/lib/auth');
  const s = await checkApiRole('ADMIN');
  if (s instanceof Response) return s;
  try {
    const startMs = Date.now();
    // P-B.5: rollup buckets every workspace by design → explicit system scope.
    const result = await runAsSystem(() => rollupRecent(7));
    return NextResponse.json({ ok: true, durationMs: Date.now() - startMs, ...result });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 500 });
  }
}
