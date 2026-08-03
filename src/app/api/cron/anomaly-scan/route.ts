import { NextResponse } from 'next/server';
import { runAnomalyScan } from '@/lib/anomaly';
import { runAsSystem } from '@/lib/ws-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

function assertCron(req: Request) {
  const want = process.env.CRON_TOKEN || '';
  // audit-wave-2 F-19: fail-CLOSED. Missing env = reject (was fail-OPEN → public trigger).
  if (!want) return false;
  const auth = req.headers.get('authorization') || '';
  return auth.replace(/^Bearer\s+/i, '').trim() === want;
}

export async function POST(req: Request) {
  if (!assertCron(req)) return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  try {
    // P-B.5: cron runs cross-workspace by design → explicit system scope.
    const result = await runAsSystem(() => runAnomalyScan());
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json({ ok: false, error: String((err as Error).message).slice(0, 300) }, { status: 500 });
  }
}

export async function GET(req: Request) {
  return POST(req);
}
