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
  const items = await prisma.alert.findMany({
    where: { status: status === 'ALL' ? undefined : status },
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
  const alert = await prisma.alert.create({
    data: {
      type, severity: severity || 'MEDIUM', title, message: message || null, relatedCid: relatedCid || null, status: 'OPEN',
    },
  });
  emitEvent({ type: 'alert-created', cid: alert.relatedCid, severity: alert.severity, alertId: alert.id, type_: alert.type });
  return NextResponse.json({ ok: true, alert });
}
