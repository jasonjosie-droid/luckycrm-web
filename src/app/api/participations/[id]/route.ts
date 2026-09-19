// K-AFFPROFILE-MODEL M1 · 2026-09-13 · Master 2
// GET     /api/participations/[id] — full record (offer + profile + refLinks + account)
// PATCH   /api/participations/[id] — update regStatus / registeredAt / note only
// DELETE  /api/participations/[id] — soft (mark all refLinks inactive) when
//   referenced by CID/commission/topup/expense · hard delete only when clean

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, checkApiRole } from '@/lib/auth';
import { visibleProfilesFilter } from '@/lib/access';
import { ipFromRequest } from '@/lib/audit';
import { emitStructuredAudit } from '@/lib/audit/structured-meta.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function findVisibleParticipation(session: Awaited<ReturnType<typeof requireSession>>, participationId: number) {
  const scope = await visibleProfilesFilter(session);
  return prisma.offerProfileParticipation.findFirst({
    where: { AND: [{ id: participationId }, { profile: scope }] },
    include: {
      profile: { select: { id: true, profileCode: true, fullName: true } },
      offer: { select: { id: true, projectCode: true, offerName: true, landingDomain: true } },
      networkAccount: { select: { id: true, networkKey: true, selfHostedOfferId: true } },
      refLinks: { orderBy: { seq: 'asc' } },
    },
  });
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const participationId = Number(id);
  if (!Number.isFinite(participationId) || participationId <= 0) {
    return NextResponse.json({ ok: false, error: 'bad-id' }, { status: 400 });
  }
  const row = await findVisibleParticipation(session, participationId);
  if (!row) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  return NextResponse.json({ ok: true, participation: row });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await checkApiRole('STAFF');
  if (guard instanceof Response) return guard;
  const session = guard;
  const { id } = await params;
  const participationId = Number(id);
  if (!Number.isFinite(participationId) || participationId <= 0) {
    return NextResponse.json({ ok: false, error: 'bad-id' }, { status: 400 });
  }
  const existing = await findVisibleParticipation(session, participationId);
  if (!existing) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ ok: false, error: 'invalid-json' }, { status: 400 });
  }
  const data: Record<string, unknown> = {};
  if ((body as { regStatus?: unknown }).regStatus !== undefined) {
    const v = (body as { regStatus?: unknown }).regStatus;
    data.regStatus = v == null ? null : String(v).slice(0, 16);
  }
  if ((body as { note?: unknown }).note !== undefined) {
    const v = (body as { note?: unknown }).note;
    data.note = v == null ? null : String(v).slice(0, 2048);
  }
  if ((body as { registeredAt?: unknown }).registeredAt !== undefined) {
    const v = (body as { registeredAt?: unknown }).registeredAt;
    data.registeredAt = v == null ? null : new Date(String(v));
  }
  if (Object.keys(data).length === 0) {
    return NextResponse.json({ ok: false, error: 'no-change' }, { status: 400 });
  }
  const updated = await prisma.offerProfileParticipation.update({ where: { id: participationId }, data });
  await emitStructuredAudit(session, {
    action: 'PARTICIPATION.UPDATE',
    target: 'participation',
    targetId: participationId,
    meta: {
      kind: 'PARTICIPATION',
      after: data,
      extras: { code: existing.code, changed: Object.keys(data) },
    },
    ip: ipFromRequest(req),
  });
  return NextResponse.json({ ok: true, participation: updated });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await checkApiRole('LEADER');
  if (guard instanceof Response) return guard;
  const session = guard;
  const { id } = await params;
  const participationId = Number(id);
  if (!Number.isFinite(participationId) || participationId <= 0) {
    return NextResponse.json({ ok: false, error: 'bad-id' }, { status: 400 });
  }
  const existing = await findVisibleParticipation(session, participationId);
  if (!existing) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  // Count referenced money rows through refLinks.
  const refLinkIds = existing.refLinks.map((l) => l.id);
  const refs = refLinkIds.length === 0 ? 0 : await prisma.commissionEntry.count({
    where: { OR: [{ participationId }, { refLinkId: { in: refLinkIds } }] },
  });
  const topups = refLinkIds.length === 0 ? 0 : await prisma.campaignTopup.count({
    where: { OR: [{ participationId }, { refLinkId: { in: refLinkIds } }] },
  });
  const expenses = refLinkIds.length === 0 ? 0 : await prisma.expense.count({
    where: { OR: [{ participationId }, { refLinkId: { in: refLinkIds } }] },
  });
  const cids = refLinkIds.length === 0 ? 0 : await prisma.googleAdsAccount.count({
    where: { refLinkId: { in: refLinkIds } },
  });
  const hasRefs = refs + topups + expenses + cids > 0;
  if (hasRefs) {
    // Soft: mark links inactive; participation stays for audit.
    if (refLinkIds.length > 0) {
      await prisma.refLink.updateMany({
        where: { id: { in: refLinkIds } },
        data: { active: false },
      });
    }
    await emitStructuredAudit(session, {
      action: 'PARTICIPATION.SOFT_DELETE',
      target: 'participation',
      targetId: participationId,
      meta: {
        kind: 'PARTICIPATION',
        extras: { code: existing.code, refs, topups, expenses, cids },
      },
      ip: ipFromRequest(req),
    });
    return NextResponse.json({ ok: true, softDeleted: true, refs, topups, expenses, cids });
  }
  await prisma.$transaction(async (tx) => {
    await tx.refLink.deleteMany({ where: { participationId } });
    await tx.offerProfileParticipation.delete({ where: { id: participationId } });
    await emitStructuredAudit(session, {
      action: 'PARTICIPATION.DELETE',
      target: 'participation',
      targetId: participationId,
      meta: {
        kind: 'PARTICIPATION',
        extras: { code: existing.code },
      },
      ip: ipFromRequest(req),
    }, tx as unknown);
  });
  return NextResponse.json({ ok: true, deleted: true });
}
