// IA/N1b-1 (2026-08-12) — Chi tiết CID unresolved cho `/cid-risk?status=unresolved`.
//
// 🟥 CÙNG TẬP với `computeInv1Flag.unresolvedCids` (PLAN-IA §4.5e ràng buộc
// chống lệch số): CID có `topAds NOT NULL AND affiliateOfferId IS NULL`.
// KHÔNG viết truy vấn suy lại — SQL where phải chép ĐÚNG luật (luật §0.12).
//
// 3 lý do đo được (PLAN-IA §4.5e):
//   `Domain chưa có dự án`  — pairs có domain nhưng domain không match offer nào
//                             trong workspace
//   `Thiếu ref code`        — topAds có URL nhưng KHÔNG parse được ref param
//                             (pairs = 0)
//   `Vi phạm INV-1`         — pairs.length > 1 (nhiều ref phân biệt trên cùng CID)
//   `(chưa có URL)`         — fallback: topAds không parse được / rỗng
//
// CẤM lý do "chưa chạy ad": định nghĩa tập = `topAds NOT NULL` ⇒ CID chưa có
// topAds KHÔNG nằm trong tập này (PLAN-IA §4.5e).

import type { Prisma } from '@prisma/client';
import { prisma } from '../db';
import { resolveActiveWorkspace } from '../workspace';
import { getViewMode } from '../view-mode';
import { getSystemRootWorkspaceId } from '../lpp-auth';
import { visibleAccountsFilter } from '../access';
import type { Session } from '../auth';
// @ts-expect-error — scripts/lib is .mjs without .d.ts (existing pattern; see
// src/lib/offers/parent-note.mjs + parent-note.d.mts). Rare exception where
// helper lives outside src/lib for A2 backfill reuse.
import { extractPairsFromTopAds } from '../../../scripts/lib/topads-ref.mjs';

export type UnresolvedReason =
  | 'Domain chưa có dự án'
  | 'Thiếu ref code'
  | 'Vi phạm INV-1'
  | '(chưa có URL)';

export type UnresolvedCidDetail = {
  cid: string;
  landingDomain: string | null;
  reason: UnresolvedReason;
};

const LIMIT = 500;

async function resolveWorkspaceIds(session: Session): Promise<number[]> {
  const viewMode = await getViewMode(session);
  if (session.isSystem) {
    if (viewMode === 'all') return [];
    const root = await getSystemRootWorkspaceId();
    return root ? [root] : [];
  }
  const active = await resolveActiveWorkspace(session);
  return active ? [active.id] : [];
}

export async function fetchUnresolvedCidsDetail(
  session: Session,
): Promise<UnresolvedCidDetail[]> {
  // Cùng SQL luật với computeInv1Flag (fetch-data.ts:395-402).
  const accountsFilter = await visibleAccountsFilter(session);
  const rows = await prisma.googleAdsAccount.findMany({
    where: {
      ...accountsFilter,
      affiliateOfferId: null,
      topAds: { not: null },
    },
    select: { cid: true, topAds: true, workspaceId: true, campaigns: { select: { derivedRefCode: true }, where: { derivedRefCode: { not: null } } } },
    take: LIMIT,
  });

  // Load offer cha trong các workspace liên quan để check `Domain chưa có dự án`.
  const workspaceIds = await resolveWorkspaceIds(session);
  const wsClause: Prisma.AffiliateOfferWhereInput = workspaceIds.length
    ? { workspaceId: { in: workspaceIds } }
    : {};
  const offers = await prisma.affiliateOffer.findMany({
    where: { ...wsClause, parentOfferId: null, landingDomain: { not: '' } },
    select: { workspaceId: true, landingDomain: true },
  });
  const offerDomainByWs = new Map<string, true>();
  for (const o of offers) {
    offerDomainByWs.set(`${o.workspaceId}|${o.landingDomain}`, true);
  }

  const details: UnresolvedCidDetail[] = rows.map((r) => {
    // INV-1 nội bộ CID: nếu Campaign.derivedRefCode có >1 giá trị phân biệt ⇒ vi phạm.
    const distinctRefs = new Set(
      r.campaigns.map((c) => c.derivedRefCode).filter((v): v is string => v != null),
    );
    if (distinctRefs.size > 1) {
      return { cid: r.cid, landingDomain: null, reason: 'Vi phạm INV-1' };
    }

    const { pairs, urlCount } = extractPairsFromTopAds(r.topAds);

    if (urlCount === 0) {
      return { cid: r.cid, landingDomain: null, reason: '(chưa có URL)' };
    }

    if (pairs.length > 1) {
      return { cid: r.cid, landingDomain: null, reason: 'Vi phạm INV-1' };
    }

    if (pairs.length === 0) {
      // Có URL nhưng không parse được ref param
      return { cid: r.cid, landingDomain: null, reason: 'Thiếu ref code' };
    }

    // pairs.length === 1
    const { domain, refCode: _refCode } = pairs[0];
    void _refCode;
    const hasOffer = offerDomainByWs.has(`${r.workspaceId}|${domain}`);
    if (!hasOffer) {
      return { cid: r.cid, landingDomain: domain, reason: 'Domain chưa có dự án' };
    }
    // Domain match offer nhưng affiliateOfferId vẫn NULL ⇒ ref chưa được backfill.
    // Đây thực chất là 'Thiếu ref code' hoặc cần re-run backfill; hiển thị là
    // 'Thiếu ref code' vì UX người xem nên hành động (sửa landing URL).
    return { cid: r.cid, landingDomain: domain, reason: 'Thiếu ref code' };
  });

  return details;
}
