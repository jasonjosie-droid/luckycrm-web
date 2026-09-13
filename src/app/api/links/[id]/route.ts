// K-AFFPROFILE-MODEL M1 · 2026-09-13 · Master 2 · D421 stable id · D422 code
// PATCH /api/links/[id] — edit viaCode / fullUrl / label
//   viaCode change ⇒ close current RefLinkViaHistory (validTo=now), open new
//     row (validFrom=now, validTo=null). RefLink.id + code UNCHANGED (D421).
//   Historical data rows (CommissionEntry.viaCodeAtRecord etc.) preserved.
// DELETE /api/links/[id] — soft (active=false) when referenced; hard else.

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, checkApiRole } from '@/lib/auth';
import { visibleProfilesFilter } from '@/lib/access';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function findVisibleLink(session: Awaited<ReturnType<typeof requireSession>>, linkId: number) {
  const scope = await visibleProfilesFilter(session);
  return prisma.refLink.findFirst({
    where: { AND: [{ id: linkId }, { participation: { profile: scope } }] },
    include: {
      participation: {
        select: {
          id: true,
          code: true,
          profile: { select: { profileCode: true } },
        },
      },
    },
  });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await checkApiRole('STAFF');
  if (guard instanceof Response) return guard;
  const session = guard;
  const { id } = await params;
  const linkId = Number(id);
  if (!Number.isFinite(linkId) || linkId <= 0) {
    return NextResponse.json({ ok: false, error: 'bad-id' }, { status: 400 });
  }
  const existing = await findVisibleLink(session, linkId);
  if (!existing) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  const rawVia = (body as { viaCode?: unknown }).viaCode;
  const viaCodeSupplied = rawVia !== undefined;
  const newVia = viaCodeSupplied
    ? (rawVia == null ? null : String(rawVia).slice(0, 255).trim() || null)
    : existing.currentViaCode;
  const ip = ipFromRequest(req);
  const data: Record<string, unknown> = {};
  if ((body as { fullUrl?: unknown }).fullUrl !== undefined) {
    const v = (body as { fullUrl?: unknown }).fullUrl;
    data.fullUrl = v == null ? null : String(v).slice(0, 2048);
  }
  if ((body as { label?: unknown }).label !== undefined) {
    const v = (body as { label?: unknown }).label;
    data.label = v == null ? null : String(v).slice(0, 255);
  }
  const viaChanged = viaCodeSupplied && newVia !== existing.currentViaCode;
  if (viaChanged) data.currentViaCode = newVia;

  await prisma.$transaction(async (tx) => {
    if (viaChanged) {
      // Close current history row (validTo=null → now).
      await tx.refLinkViaHistory.updateMany({
        where: { refLinkId: linkId, validTo: null },
        data: { validTo: new Date() },
      });
      if (newVia) {
        await tx.refLinkViaHistory.create({
          data: {
            refLinkId: linkId,
            viaCode: newVia,
            changedByUserId: session.sub,
          },
        });
      }
    }
    if (Object.keys(data).length > 0) {
      await tx.refLink.update({ where: { id: linkId }, data });
    }
    await audit(session, {
      action: viaChanged ? 'REFLINK.VIA_CHANGE' : 'REFLINK.UPDATE',
      target: 'reflink',
      targetId: linkId,
      meta: {
        code: existing.code,
        participationCode: existing.participation.code,
        profileCode: existing.participation.profile.profileCode,
        from: existing.currentViaCode,
        to: newVia,
        changed: Object.keys(data),
      },
      ip,
    }, tx as unknown);
  });
  const updated = await prisma.refLink.findUnique({ where: { id: linkId } });
  return NextResponse.json({ ok: true, refLink: updated });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await checkApiRole('LEADER');
  if (guard instanceof Response) return guard;
  const session = guard;
  const { id } = await params;
  const linkId = Number(id);
  if (!Number.isFinite(linkId) || linkId <= 0) {
    return NextResponse.json({ ok: false, error: 'bad-id' }, { status: 400 });
  }
  const existing = await findVisibleLink(session, linkId);
  if (!existing) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  const [cid, refs, topups, expenses] = await Promise.all([
    prisma.googleAdsAccount.count({ where: { refLinkId: linkId } }),
    prisma.commissionEntry.count({ where: { refLinkId: linkId } }),
    prisma.campaignTopup.count({ where: { refLinkId: linkId } }),
    prisma.expense.count({ where: { refLinkId: linkId } }),
  ]);
  const referenced = cid + refs + topups + expenses > 0;
  if (referenced) {
    await prisma.refLink.update({ where: { id: linkId }, data: { active: false } });
    await audit(session, {
      action: 'REFLINK.SOFT_DELETE',
      target: 'reflink',
      targetId: linkId,
      meta: { code: existing.code, cid, commissions: refs, topups, expenses },
      ip: ipFromRequest(req),
    });
    return NextResponse.json({ ok: true, softDeleted: true });
  }
  await prisma.$transaction(async (tx) => {
    await tx.refLinkViaHistory.deleteMany({ where: { refLinkId: linkId } });
    await tx.refLink.delete({ where: { id: linkId } });
    await audit(session, {
      action: 'REFLINK.DELETE',
      target: 'reflink',
      targetId: linkId,
      meta: { code: existing.code },
      ip: ipFromRequest(req),
    }, tx as unknown);
  });
  return NextResponse.json({ ok: true, deleted: true });
}
