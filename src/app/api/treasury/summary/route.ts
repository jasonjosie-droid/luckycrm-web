import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { requireTreasuryRead } from '@/lib/rbac-gate';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import { cashFlowSummary } from '@/lib/treasury';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const session = await requireSession();
  // K4c · D118 · sàn ĐỌC sổ quỹ = LEADER+. K6-α V2 · require* trả Response trực tiếp (§2.3).
  const guard = await requireTreasuryRead(session);
  if (guard instanceof Response) return guard;
  const url = new URL(req.url);
  // P-B.3 fix: explicit workspace filter on the aggregate.
  const summary = await cashFlowSummary({
    workspaceId: await scopeWorkspaceId(session),
    dateFrom: url.searchParams.get('from') || undefined,
    dateTo: url.searchParams.get('to') || undefined,
  });
  return NextResponse.json({ ok: true, summary });
}
