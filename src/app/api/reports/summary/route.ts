import { NextResponse } from 'next/server';
import { checkApiRole } from '@/lib/auth';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import { computeReport, type ReportGroupBy } from '@/lib/report-engine';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function parseIds(v: string | null): number[] {
  if (!v) return [];
  return v.split(',').map((s) => Number(s.trim())).filter(Number.isFinite);
}
function parseList(v: string | null): string[] {
  if (!v) return [];
  return v.split(',').map((s) => s.trim()).filter(Boolean);
}

// GET /api/reports/summary
// Query params:
//   dateFrom, dateTo (YYYY-MM-DD)
//   groupBy: day|week|month|offer|domain|profile|employee|currency
//   workspaceId?, gpmProfileIds?, employeeIds?, cids?, primaryDomains?, currencies?, offerIds?
export async function GET(req: Request) {
  const s = await checkApiRole('MEDIA_BUYER');
  if (s instanceof Response) return s;

  const url = new URL(req.url);
  const q = url.searchParams;
  const groupBy = (q.get('groupBy') || 'day') as ReportGroupBy;

  // P-B.3b: workspace is server-derived from the session — never client-supplied.
  const result = await computeReport(
    {
      workspaceId: await scopeWorkspaceId(s),
      dateFrom: q.get('dateFrom') || undefined,
      dateTo: q.get('dateTo') || undefined,
      gpmProfileIds: parseIds(q.get('gpmProfileIds')),
      employeeIds: parseIds(q.get('employeeIds')),
      cids: parseList(q.get('cids')),
      primaryDomains: parseList(q.get('primaryDomains')),
      currencies: parseList(q.get('currencies')),
      offerIds: parseIds(q.get('offerIds')),
    },
    groupBy,
  );

  return NextResponse.json({ ok: true, ...result });
}
