// K7b · V3 · TIÊU CHÍ ĐỘNG — bảng nối AffiliateOfferCriterion (D52 · D54).
//
// GET    /api/offers/:id/criteria         → { ok:true, values: string[] }   — danh sách tiêu chí đã tick
// POST   /api/offers/:id/criteria         → tick (thêm nếu chưa có)
// DELETE /api/offers/:id/criteria         → untick (xoá dòng nối)
//
// Body cho POST/DELETE: { value: string } — chuỗi tên tiêu chí (VD 'Trend', 'Recurring').
// Server tự tìm Taxonomy.id theo (kind='CRITERIA', value, parentValue=offer.nicheMajor).
// Chỉ tick được tiêu chí THUỘC ĐÚNG NHÁNH của offer (đúng cha nicheMajor).
//
// Quyền: LEADER+ (cùng bậc PATCH offer). Wiring 5 mắt (feedback_pipeline_wiring_guard):
//   TrafficSnapshot → enrich.ts → route apply → AffiliateOfferCriterion (đây) → ProfileForm

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasWsRole } from '@/lib/auth';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import { audit, ipFromRequest } from '@/lib/audit';
import { tickCriterionForOffer, untickCriterionForOffer } from '@/lib/offers/criteria';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function loadOffer(offerId: number, session: Awaited<ReturnType<typeof requireSession>>) {
  const ws = session.isSystem ? undefined : await scopeWorkspaceId(session);
  const wsClause = ws === undefined ? {} : { workspaceId: ws === -1 ? -1 : ws };
  return prisma.affiliateOffer.findFirst({
    where: { AND: [{ id: offerId }, wsClause] },
    select: { id: true, nicheMajor: true, workspaceId: true },
  });
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const offerId = Number(id);
  if (!Number.isFinite(offerId) || offerId <= 0) {
    return NextResponse.json({ ok: false, error: 'bad-id' }, { status: 400 });
  }
  const offer = await loadOffer(offerId, session);
  if (!offer) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });

  const rows = await prisma.affiliateOfferCriterion.findMany({
    where: { offerId },
    include: { taxonomy: { select: { value: true } } },
  });
  return NextResponse.json({ ok: true, values: rows.map((r) => r.taxonomy.value) });
}

async function toggle(
  req: Request,
  params: Promise<{ id: string }>,
  mode: 'add' | 'remove',
) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'LEADER')) {
    return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  }
  const { id } = await params;
  const offerId = Number(id);
  if (!Number.isFinite(offerId) || offerId <= 0) {
    return NextResponse.json({ ok: false, error: 'bad-id' }, { status: 400 });
  }
  const offer = await loadOffer(offerId, session);
  if (!offer) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });

  const body = await req.json().catch(() => null);
  const value = typeof (body as { value?: unknown })?.value === 'string' ? (body as { value: string }).value : '';
  if (!value) return NextResponse.json({ ok: false, error: 'missing-value' }, { status: 400 });

  // 🟥 RULE-3: 2 caller cùng dùng helper — tickCriterionForOffer/untickCriterionForOffer
  // (`@/lib/offers/criteria`). Đường thứ 2 là enrich-apply/route.ts (V3 auto-tick từ trend).
  if (mode === 'add') {
    const result = await tickCriterionForOffer(offerId, offer.nicheMajor, value);
    if (!result.ok) {
      const message = result.skippedReason === 'no-niche-major'
        ? 'Chọn Ngách lớn trước khi tick tiêu chí'
        : `Tiêu chí '${value}' không thuộc nhánh '${offer.nicheMajor}'`;
      return NextResponse.json({ ok: false, error: result.skippedReason, message }, { status: 400 });
    }
    await audit(session, {
      action: 'OFFER.CRITERION_ADD',
      target: 'offer',
      targetId: offerId,
      meta: { criterion: value, branch: offer.nicheMajor, created: result.created },
      ip: ipFromRequest(req),
    });
  } else {
    const res = await untickCriterionForOffer(offerId, offer.nicheMajor, value);
    await audit(session, {
      action: 'OFFER.CRITERION_REMOVE',
      target: 'offer',
      targetId: offerId,
      meta: { criterion: value, branch: offer.nicheMajor, deleted: res.deleted },
      ip: ipFromRequest(req),
    });
  }

  return NextResponse.json({ ok: true, value, mode });
}

export function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return toggle(req, ctx.params, 'add');
}

export function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return toggle(req, ctx.params, 'remove');
}
