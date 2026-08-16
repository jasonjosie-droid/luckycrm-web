import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasWsRole } from '@/lib/auth';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import { audit, ipFromRequest } from '@/lib/audit';
import { tickCriterionForOffer } from '@/lib/offers/criteria';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// IA/N1a (2026-08-12) — Apply enrich (MANUAL-WINS + NULL-OMIT server-side).
//
// 🟥 CHỈ ghi vào cột đang NULL — kiểm LẠI server-side, KHÔNG tin client.
// Field đã có giá trị ⇒ bỏ qua + đếm skipped (feedback_prisma_json_null_omit_update
// §"Nguyên lý tổng quát": ghi vô điều kiện là phá huỷ, không phải cập nhật).
//
// Body:
//   { apply: [{ field: 'trafficMonthly', value: 620000 }, ...] }
// Field allowed: writable=true trong suggestEnrichment. Field ngoài whitelist ⇒ bỏ qua.

// K7b V3 (2026-08-17 · D52): 'criteria' là field ĐẶC BIỆT — không update cột offer, mà
// tick vào bảng nối AffiliateOfferCriterion qua helper tickCriterionForOffer.
// 5 field còn lại là cột trực tiếp (khuôn N1a).
const ALLOWED_FIELDS = new Set([
  'trafficMonthly',
  'affiliateNetwork',
  'commissionPct',
  'payoutTerms',
  'minPay',
  'criteria', // K7b V3 — bảng nối (KHÔNG phải cột offer)
]);

type ApplyItem = { field: string; value: unknown };

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'LEADER')) {
    return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  }
  const { id } = await params;
  const offerId = Number(id);
  if (!Number.isFinite(offerId) || offerId <= 0) {
    return NextResponse.json({ ok: false, error: 'bad-id' }, { status: 400 });
  }
  const body = await req.json().catch(() => null);
  const apply = Array.isArray((body as { apply?: unknown })?.apply)
    ? ((body as { apply: unknown[] }).apply as ApplyItem[])
    : null;
  if (!apply) {
    return NextResponse.json({ ok: false, error: 'missing-apply-array' }, { status: 400 });
  }

  // Visibility + fetch existing values TRONG 1 lượt.
  const ws = session.isSystem ? undefined : await scopeWorkspaceId(session);
  const wsClause = ws === undefined
    ? {}
    : { workspaceId: ws === -1 ? -1 : ws };
  const existing = await prisma.affiliateOffer.findFirst({
    where: { AND: [{ id: offerId }, wsClause] },
    select: {
      id: true,
      trafficMonthly: true,
      affiliateNetwork: true,
      commissionPct: true,
      payoutTerms: true,
      minPay: true,
      nicheMajor: true, // K7b V3: cần biết nhánh để tick CRITERIA đúng cha
    },
  });
  if (!existing) {
    return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  }

  const data: Record<string, unknown> = {};
  const applied: string[] = [];
  const skipped: Array<{ field: string; reason: string }> = [];

  for (const item of apply) {
    if (!item || typeof item.field !== 'string') {
      skipped.push({ field: String(item?.field ?? ''), reason: 'invalid-shape' });
      continue;
    }
    if (!ALLOWED_FIELDS.has(item.field)) {
      skipped.push({ field: item.field, reason: 'not-allowed' });
      continue;
    }
    if (item.value == null) {
      // Client gửi null (không nên) ⇒ không apply.
      skipped.push({ field: item.field, reason: 'null-suggested' });
      continue;
    }
    // K7b V3 · 'criteria' — bảng nối, xử lý ngoài `data` (không phải update cột).
    if (item.field === 'criteria') {
      const result = await tickCriterionForOffer(offerId, existing.nicheMajor, String(item.value));
      if (result.ok) {
        applied.push(`criteria:${item.value}`);
      } else {
        skipped.push({ field: item.field, reason: result.skippedReason });
      }
      continue;
    }
    // 🟥 MANUAL-WINS: chỉ ghi khi cột đang NULL.
    // K7b (2026-08-17): sau khi bỏ tc2Trend, 5 field cột đều nullable — kiểm `== null`
    // là đủ, không cần treat `false` như empty.
    const currentValue = (existing as Record<string, unknown>)[item.field];
    if (!(currentValue == null)) {
      skipped.push({ field: item.field, reason: 'has-value-manual-wins' });
      continue;
    }
    data[item.field] = item.value;
    applied.push(item.field);
  }

  if (applied.length === 0) {
    return NextResponse.json({
      ok: true,
      applied: [],
      skipped,
      message: 'Không có field nào áp dụng được (tất cả đã có giá trị hoặc không hợp lệ).',
    });
  }

  try {
    // K7b V3: chỉ update cột khi có ít nhất 1 field cột (không phải chỉ tick criteria).
    if (Object.keys(data).length > 0) {
      await prisma.affiliateOffer.update({
        where: { id: offerId },
        data,
      });
    }
    await audit(session, {
      action: 'OFFER.ENRICH_APPLY',
      target: 'offer',
      targetId: offerId,
      meta: { applied, skippedCount: skipped.length },
      ip: ipFromRequest(req),
    });
    return NextResponse.json({ ok: true, applied, skipped });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: String((err as Error).message) },
      { status: 500 },
    );
  }
}
