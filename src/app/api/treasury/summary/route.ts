import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import { cashFlowSummary } from '@/lib/treasury';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const session = await requireSession();
  const url = new URL(req.url);
  // P-B.3 fix: explicit workspace filter on the aggregate.
  const summary = await cashFlowSummary({
    workspaceId: await scopeWorkspaceId(session),
    dateFrom: url.searchParams.get('from') || undefined,
    dateTo: url.searchParams.get('to') || undefined,
  });
  return NextResponse.json({ ok: true, summary });
}
