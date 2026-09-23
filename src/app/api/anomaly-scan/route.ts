import { NextResponse } from 'next/server';
import { checkElevatedApi } from '@/lib/auth';
import { runAsSystem } from '@/lib/ws-context';
import { runAnomalyScan } from '@/lib/anomaly';

export const runtime = 'nodejs';
export const maxDuration = 300;

// audit-wave-2 F-21: runAnomalyScan crosses every workspace by design →
// SYSTEM-only trigger. Previously any LEADER could DoS with full scan.
// M3 fix (2026-08-03): swapped requireElevated (HTML redirect/notFound) →
// checkElevatedApi (JSON 404) for cron/curl callers.
export async function POST() {
  const gate = await checkElevatedApi();
  if (gate instanceof Response) return gate;
  const result = await runAsSystem(() => runAnomalyScan());
  return NextResponse.json({ ok: true, ...result });
}
