import { NextResponse } from 'next/server';
import { requireSystem } from '@/lib/auth';
import { runAsSystem } from '@/lib/ws-context';
import { evaluateAllAccountsForStaleness } from '@/lib/alerts/engine';

export const runtime = 'nodejs';

// audit-wave-2 F-22: evaluateAllAccountsForStaleness runs cross-workspace →
// SYSTEM-only. Previously any authenticated user could trigger.
export async function POST() {
  await requireSystem('/api/alerts/run');
  const created = await runAsSystem(() => evaluateAllAccountsForStaleness());
  return NextResponse.json({ ok: true, candidates: created.length });
}
