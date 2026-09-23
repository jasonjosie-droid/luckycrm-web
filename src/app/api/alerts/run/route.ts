import { NextResponse } from 'next/server';
import { checkElevatedApi } from '@/lib/auth';
import { runAsSystem } from '@/lib/ws-context';
import { evaluateAllAccountsForStaleness } from '@/lib/alerts/engine';

export const runtime = 'nodejs';

// audit-wave-2 F-22: evaluateAllAccountsForStaleness runs cross-workspace →
// SYSTEM-only. Previously any authenticated user could trigger.
// M3 fix (2026-08-03): was requireElevated() (page-oriented redirect/notFound
// returning HTML) — swapped to checkElevatedApi() which returns JSON 404 so
// programmatic callers (cron/curl) get a parseable response, not HTML.
export async function POST() {
  const gate = await checkElevatedApi();
  if (gate instanceof Response) return gate;
  const created = await runAsSystem(() => evaluateAllAccountsForStaleness());
  return NextResponse.json({ ok: true, candidates: created.length });
}
