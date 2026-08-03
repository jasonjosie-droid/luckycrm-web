import { NextResponse } from 'next/server';
import { requireSystem } from '@/lib/auth';
import { runAsSystem } from '@/lib/ws-context';
import { runAnomalyScan } from '@/lib/anomaly';

export const runtime = 'nodejs';
export const maxDuration = 300;

// audit-wave-2 F-21: runAnomalyScan crosses every workspace by design →
// SYSTEM-only trigger. Previously any MANAGER could DoS with full scan.
export async function POST() {
  await requireSystem('/api/anomaly-scan');
  const result = await runAsSystem(() => runAnomalyScan());
  return NextResponse.json({ ok: true, ...result });
}
