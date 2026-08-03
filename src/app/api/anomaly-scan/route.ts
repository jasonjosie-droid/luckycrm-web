import { NextResponse } from 'next/server';
import { checkSystemApi } from '@/lib/auth';
import { runAsSystem } from '@/lib/ws-context';
import { runAnomalyScan } from '@/lib/anomaly';

export const runtime = 'nodejs';
export const maxDuration = 300;

// audit-wave-2 F-21: runAnomalyScan crosses every workspace by design →
// SYSTEM-only trigger. Previously any MANAGER could DoS with full scan.
// M3 fix (2026-08-03): swapped requireSystem (HTML redirect/notFound) →
// checkSystemApi (JSON 404) for cron/curl callers.
export async function POST() {
  const gate = await checkSystemApi();
  if (gate instanceof Response) return gate;
  const result = await runAsSystem(() => runAnomalyScan());
  return NextResponse.json({ ok: true, ...result });
}
