// IA/N1b-2 (2026-08-12) · Tab 1 · Cockpit
// KT/K2b (2026-08-14) — đổi tên route sang /affiliate-offers (D64).
// K-WT-BADGE-DROP (2026-08-31 · D329) — nhánh badge W** cũ gỡ khỏi
// OfferCockpitView cùng prop `showBadgeWt`; route /campaigns/overview đã
// xoá ở HF-TOMBSTONE-SWEEP 6e980cd (Wave 4).
//
// [HARD] Ràng buộc §4.5b:
//   · Nhúng CÙNG <OfferCockpitView>.
//   · basePath="/affiliate-offers/<id>" ⇒ ref switcher URL (`?r=` giữ nguyên tên — §3 bảng deep-link).
//   · Empty-state theo COUNT CID gán, KHÔNG theo status (guard d — DEMO_NOTES
//     ghi status ≠ RUNNING SAI, PLAN thắng luật 21). status là cột nhập tay ⇒
//     offer có số thật vẫn bị giấu nếu ai quên đổi status.
//
// notFoundHref → về danh sách /affiliate-offers khi offer/ref không hợp lệ.

import Link from 'next/link';
import { prisma } from '@/lib/db';
import type { Session } from '@/lib/auth';
import { OfferCockpitView, type OfferCockpitViewOfferProp } from '@/components/cockpit/OfferCockpitView';

export type CockpitTabProps = {
  session: Session;
  offerId: number;
  refId: number | null;
  workspaceIds: number[];
  searchParamsSource: { get(k: string): string | null };
  /** K-AOD-β · offer identity threaded down for STAFF panel + hero fallback
   *  (page.tsx already fetched via OFFER_SELECT_FULL · L-03 avoid re-query). */
  offer: OfferCockpitViewOfferProp;
  /** LEADER+ gate for STAFF row actions. */
  canManageOffer: boolean;
};

export async function CockpitTab({
  session,
  offerId,
  refId,
  workspaceIds,
  searchParamsSource,
  offer,
  canManageOffer,
}: CockpitTabProps) {
  // [HARD] EMPTY-STATE — điều kiện DỮ LIỆU: offer có 0 CID gán (§4.5b + §4.1 tab
  // "Nghiên cứu"). Đếm SQL: COUNT(GoogleAdsAccount WHERE affiliateOfferId IN
  // (offer + con của offer)) = 0. Guard (d) canh: mutation dùng
  // `offer.status === 'RUNNING'` phải ĐỎ.
  const cidCount = await prisma.googleAdsAccount.count({
    where: {
      OR: [
        { affiliateOfferId: offerId },
        { affiliateOffer: { parentOfferId: offerId } },
      ],
    },
  });

  if (cidCount === 0) {
    // K-AOD-β · D398 · empty-state re-skinned onto `.aod-card` primitive from α
    // (affiliate-offer-detail-v2.css:367-398). Copy unchanged (X-07 user-facing
    // language rules preserved).
    return (
      <div className="aod-card aod-card--empty">
        <div className="aod-card__empty">
          <div className="aod-card__empty-title">Chưa có CID gán vào dự án này</div>
          <p className="aod-card__empty-body">
            Tổng quan chỉ có số khi có ít nhất 1 CID chạy quảng cáo cho dự án. Trong
            thời gian đó, hãy hoàn thiện Hồ sơ hoặc tạo ref con ở Quảng cáo.
          </p>
          <div className="aod-card__empty-actions">
            <Link href={`/affiliate-offers/${offerId}?tab=profile`} className="aod-btn-quiet aod-btn-quiet--violet">
              → Hoàn thiện Profile
            </Link>
            <Link href={`/affiliate-offers/${offerId}?tab=ads`} className="aod-btn-quiet aod-btn-quiet--violet">
              → Sang tab Ads
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <OfferCockpitView
      session={session}
      offerId={offerId}
      refId={refId}
      workspaceIds={workspaceIds}
      searchParamsSource={searchParamsSource}
      basePath={`/affiliate-offers/${offerId}`}
      totalRefHref={`/affiliate-offers/${offerId}?tab=cockpit`}
      buildRefHref={(r) => `/affiliate-offers/${offerId}?tab=cockpit&r=${r}`}
      notFoundHref={`/affiliate-offers/${offerId}?tab=profile`}
      offer={offer}
      canManageOffer={canManageOffer}
    />
  );
}
