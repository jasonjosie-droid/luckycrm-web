// K7b · V3 · Helper thuần cho AffiliateOfferCriterion (2026-08-17 · D52).
// 2 caller — RULE-3 (cấm chép thân):
//   1. POST /api/offers/[id]/criteria  → tick từ UI (LEADER+)
//   2. POST /api/offers/[id]/enrich-apply → tick tự động khi trend='Uptrend' (LEADER+)
//
// Tách helper cho phép guard wiring-5-mắt (feedback_pipeline_wiring_guard) khẳng định
// cả 2 đường ghi đều đi qua CÙNG 1 code path — không nhánh song song.

import { prisma } from '../db';

export type CriterionTickResult =
  | { ok: true; taxonomyId: number; created: boolean; skippedReason?: never }
  | { ok: false; skippedReason: 'no-niche-major' | 'not-in-branch' };

/**
 * Tick 1 tiêu chí cho offer. Idempotent — đã tick rồi trả `created: false`.
 * KHÔNG throw khi input hợp lệ nhưng dữ liệu không khớp — trả `skippedReason` để caller
 * đưa vào `applied`/`skipped` (khuôn enrich-apply).
 *
 * @param offerId       - ID offer đã được caller verify visibility (workspace scope + role)
 * @param nicheMajor    - Nhánh của offer (đã lấy từ DB) — cần để tìm CRITERIA đúng nhánh
 * @param criterionValue - Tên tiêu chí (VD 'Trend', 'Recurring', 'Enterprise Plan')
 */
export async function tickCriterionForOffer(
  offerId: number,
  nicheMajor: string | null,
  criterionValue: string,
): Promise<CriterionTickResult> {
  if (!nicheMajor) return { ok: false, skippedReason: 'no-niche-major' };

  const tx = await prisma.taxonomy.findFirst({
    where: {
      kind: 'CRITERIA',
      value: criterionValue,
      parentValue: nicheMajor,
      active: true,
      workspaceId: null,
    },
    select: { id: true },
  });
  if (!tx) return { ok: false, skippedReason: 'not-in-branch' };

  // Idempotent: dùng upsert theo unique key (offerId, taxonomyId).
  const result = await prisma.affiliateOfferCriterion.upsert({
    where: { offerId_taxonomyId: { offerId, taxonomyId: tx.id } },
    create: { offerId, taxonomyId: tx.id },
    update: {},
    select: { id: true, createdAt: true },
  });
  // `create/update: {}` không cho biết upsert đã insert hay update — kiểm bằng thời điểm.
  // Sát nhau (<1s) coi như vừa insert; xa hơn = đã tồn tại.
  const created = Date.now() - result.createdAt.getTime() < 1000;
  return { ok: true, taxonomyId: tx.id, created };
}

/**
 * Untick 1 tiêu chí (dùng cho POST /criteria mode='remove').
 * Idempotent — không tồn tại thì trả `deleted: 0`.
 */
export async function untickCriterionForOffer(
  offerId: number,
  nicheMajor: string | null,
  criterionValue: string,
): Promise<{ deleted: number }> {
  if (!nicheMajor) return { deleted: 0 };

  const tx = await prisma.taxonomy.findFirst({
    where: {
      kind: 'CRITERIA',
      value: criterionValue,
      parentValue: nicheMajor,
      active: true,
      workspaceId: null,
    },
    select: { id: true },
  });
  if (!tx) return { deleted: 0 };

  const res = await prisma.affiliateOfferCriterion.deleteMany({
    where: { offerId, taxonomyId: tx.id },
  });
  return { deleted: res.count };
}
