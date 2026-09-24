// Traffic batches — CRUD (list, create, delete).
//
// K-TRAFFIC-V2-INTAKE-γ · D395 · MULTI-TENANT KEY pattern (D361/D386 extended).
// wsId resolved server-side ONLY from session via resolveEffectiveWorkspaceId.
// CẤM read workspaceId from req.body / nextUrl.searchParams (ARCH §2.3 luật âm).

import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { checkFeatureApi } from '@/lib/entitlements';
import { checkCrawlApiRole } from '@/lib/access/crawler-gate';
import { resolveEffectiveWorkspaceId } from '@/lib/effective-workspace-lookup';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const _gate = await checkFeatureApi('metaspy.traffic-analysis');
  if (_gate instanceof Response) return _gate;
  const session = await getSession();
  const auth = await checkCrawlApiRole('view', session);
  if (auth instanceof Response) return auth;
  const { wsId } = await resolveEffectiveWorkspaceId(session!);
  if (!wsId) return NextResponse.json({ ok: false, error: 'no-workspace' }, { status: 400 });
  const batches = await prisma.trafficBatch.findMany({
    where: { workspaceId: wsId },
    orderBy: { updatedAt: 'desc' },
    take: 100,
  });
  return NextResponse.json({ ok: true, items: batches });
}

export async function POST(req: NextRequest) {
  const _gate = await checkFeatureApi('metaspy.traffic-analysis');
  if (_gate instanceof Response) return _gate;
  const session = await getSession();
  const auth = await checkCrawlApiRole('trigger', session);
  if (auth instanceof Response) return auth;
  const { wsId } = await resolveEffectiveWorkspaceId(session!);
  if (!wsId) return NextResponse.json({ ok: false, error: 'no-workspace' }, { status: 400 });
  const body = await req.json().catch(() => null) as { name?: string; domains?: string[] } | null;
  if (!body?.name) return NextResponse.json({ ok: false, error: 'missing name' }, { status: 400 });
  const domains = Array.isArray(body.domains)
    ? [...new Set(body.domains.map((d) => String(d).trim().toLowerCase()).filter(Boolean))]
    : [];
  const batch = await prisma.trafficBatch.create({
    data: {
      name: body.name,
      domains: domains as unknown as object,
      createdBy: auth.sub,
      workspaceId: wsId,
    },
  });
  return NextResponse.json({ ok: true, batch });
}

export async function DELETE(req: NextRequest) {
  const _gate = await checkFeatureApi('metaspy.traffic-analysis');
  if (_gate instanceof Response) return _gate;
  const session = await getSession();
  const auth = await checkCrawlApiRole('trigger', session);
  if (auth instanceof Response) return auth;
  const id = req.nextUrl.searchParams.get('id');
  const clearAll = req.nextUrl.searchParams.get('all') === '1';
  // Bulk wipe (?all=1) = elevated capability (D470 full-delete), scoped to the caller's
  // OWN workspace (D464 · HF-1) — never across tenants.
  if (clearAll && !session?.isElevated) {
    return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  }
  const { wsId } = await resolveEffectiveWorkspaceId(session!);
  if (!wsId) return NextResponse.json({ ok: false, error: 'no-workspace' }, { status: 400 });
  if (clearAll) {
    const r = await prisma.trafficBatch.deleteMany({ where: { workspaceId: wsId } });
    return NextResponse.json({ ok: true, deleted: r.count });
  }
  if (!id) return NextResponse.json({ ok: false, error: 'missing id' }, { status: 400 });
  // Cross-workspace probing stays opaque: 404, not 403, on ownership mismatch.
  const batch = await prisma.trafficBatch.findFirst({
    where: { id, workspaceId: wsId },
    select: { id: true },
  });
  if (!batch) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  await prisma.trafficBatch.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
