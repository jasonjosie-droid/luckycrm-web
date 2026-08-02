import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { withWorkspaceScope } from '@/lib/ws-scope';
import { cashFlowSummary } from '@/lib/treasury';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const session = await requireSession();
  const url = new URL(req.url);
  // P-B.3: aggregate scoped to active workspace (extension scopes the underlying reads).
  const summary = await withWorkspaceScope(session, () => cashFlowSummary({
    dateFrom: url.searchParams.get('from') || undefined,
    dateTo: url.searchParams.get('to') || undefined,
  }));
  return NextResponse.json({ ok: true, summary });
}
