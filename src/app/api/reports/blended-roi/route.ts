import { NextResponse } from 'next/server';
import { checkApiRole } from '@/lib/auth';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import { offerBlendedRoiReport } from '@/lib/report-engine';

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

// GET /api/reports/blended-roi
// Same query params as /summary but always groups by offer.
export async function GET(req: Request) {
  const s = await checkApiRole('MEDIA_BUYER');
  if (s instanceof Response) return s;

  const url = new URL(req.url);
  const q = url.searchParams;

  // P-B.3b: workspace is server-derived from the session — never client-supplied
  // (a query param could otherwise read another tenant's commission data).
  const result = await offerBlendedRoiReport({
    workspaceId: await scopeWorkspaceId(s),
    dateFrom: q.get('dateFrom') || undefined,
    dateTo: q.get('dateTo') || undefined,
    gpmProfileIds: parseIds(q.get('gpmProfileIds')),
    employeeIds: parseIds(q.get('employeeIds')),
    cids: parseList(q.get('cids')),
    primaryDomains: parseList(q.get('primaryDomains')),
    currencies: parseList(q.get('currencies')),
    offerIds: parseIds(q.get('offerIds')),
  });

  return NextResponse.json({ ok: true, ...result });
}
