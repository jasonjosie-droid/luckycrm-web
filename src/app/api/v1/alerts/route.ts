import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireApiKey } from '@/lib/api-auth';
import { emitEvent } from '@/lib/event-bus';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await requireApiKey(req, 'alerts:read');
  if (auth instanceof Response) return auth;
  const { searchParams } = new URL(req.url);
  const status = searchParams.get('status') || 'OPEN';
  // P2.D: alerts scoped strictly by the CID list of the caller's workspace —
  // no cross-tenant read (D464).
  const cids = await prisma.googleAdsAccount.findMany({ where: { workspaceId: auth.workspaceId }, select: { cid: true } });
  const cidFilter: { relatedCid?: { in: string[] } } = { relatedCid: { in: cids.map((a) => a.cid) } };
  const items = await prisma.alert.findMany({
    where: {
      AND: [
        status === 'ALL' ? {} : { status },
        cidFilter,
      ],
    },
    orderBy: [{ status: 'asc' }, { firstSeenAt: 'desc' }], take: 200,
  });
  return NextResponse.json({ ok: true, items });
}

export async function POST(req: Request) {
  const auth = await requireApiKey(req, 'alerts:write');
  if (auth instanceof Response) return auth;
  const body = await req.json().catch(() => ({}));
  const { type, severity, title, message, relatedCid } = body || {};
  if (!type || !title) return NextResponse.json({ ok: false, error: 'type-and-title-required' }, { status: 400 });
  // audit-wave-2 F-23: verify relatedCid belongs to the caller's workspace —
  // no cross-tenant write (D464).
  if (relatedCid) {
    const own = await prisma.googleAdsAccount.findFirst({
      where: { cid: String(relatedCid), workspaceId: auth.workspaceId },
      select: { id: true },
    });
    if (!own) return NextResponse.json({ ok: false, error: 'cid-not-in-workspace' }, { status: 400 });
  }
  const alert = await prisma.alert.create({
    data: {
      type, severity: severity || 'MEDIUM', title, message: message || null, relatedCid: relatedCid || null, status: 'OPEN',
    },
  });
  emitEvent({ type: 'alert-created', cid: alert.relatedCid, severity: alert.severity, alertId: alert.id, type_: alert.type });
  return NextResponse.json({ ok: true, alert });
}
