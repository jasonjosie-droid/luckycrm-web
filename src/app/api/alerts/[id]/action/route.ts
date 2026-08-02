import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, canWrite , hasWsRole } from '@/lib/auth';
import { isCidVisible } from '@/lib/access';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

const ALLOWED = new Set(['ACKNOWLEDGED', 'RESOLVED', 'IGNORED', 'OPEN']);

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'MEMBER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const action = String(body?.action || '').toUpperCase();
  if (!ALLOWED.has(action)) return NextResponse.json({ ok: false, error: 'bad-action' }, { status: 400 });

  // P-B.4 IDOR guard: only act on an alert the caller can actually see — its related CID
  // must be visible under workspace+role rules, or (system alert, relatedCid=null) the
  // caller is the system identity. 404 (not 403) so an out-of-scope id never confirms it
  // exists.
  const alertId = Number(id);
  const existing = Number.isInteger(alertId)
    ? await prisma.alert.findUnique({ where: { id: alertId }, select: { relatedCid: true } })
    : null;
  if (!existing) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  const canSee = existing.relatedCid === null
    ? !!session.isMastermind
    : await isCidVisible(session, existing.relatedCid);
  if (!canSee) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });

  const alert = await prisma.alert.update({
    where: { id: alertId },
    data: {
      status: action,
      resolvedAt: action === 'RESOLVED' ? new Date() : (action === 'OPEN' ? null : undefined),
      resolvedBy: action === 'RESOLVED' ? session.email : undefined,
    },
  });
  await audit(session, { action: 'ALERT.' + action, target: 'alert', targetId: alert.id, meta: { type: alert.type, cid: alert.relatedCid }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, alert });
}
