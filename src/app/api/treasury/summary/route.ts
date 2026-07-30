import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { cashFlowSummary } from '@/lib/treasury';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  await requireSession();
  const url = new URL(req.url);
  const summary = await cashFlowSummary({
    workspaceId: url.searchParams.get('workspaceId') ? Number(url.searchParams.get('workspaceId')) : undefined,
    dateFrom: url.searchParams.get('from') || undefined,
    dateTo: url.searchParams.get('to') || undefined,
  });
  return NextResponse.json({ ok: true, summary });
}
