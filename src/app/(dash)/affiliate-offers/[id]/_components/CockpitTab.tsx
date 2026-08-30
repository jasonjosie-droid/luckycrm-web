// IA/N1b-2 (2026-08-12) · Tab 1 · Cockpit
// KT/K2b (2026-08-14) — đổi tên route sang /affiliate-offers (D64).
//
// [HARD] Ràng buộc §4.5b:
//   · Nhúng CÙNG <OfferCockpitView> mà /campaigns/overview dùng (KHÔNG chép).
//   · showBadgeWt=FALSE ⇒ 0 badge W** trên UI (guard b canh — KHÔNG có literal
//     `wt=` trong file này). Luật 20 + 25 (mã widget là meta-text kỹ thuật).
//   · basePath="/affiliate-offers/<id>" ⇒ ref switcher URL đổi (`?p=` tan vào path
//     segment, `?r=` giữ nguyên tên — §3 bảng deep-link).
//   · Empty-state theo COUNT CID gán, KHÔNG theo status (guard d — DEMO_NOTES
//     ghi status ≠ RUNNING SAI, PLAN thắng luật 21). status là cột nhập tay ⇒
//     offer có số thật vẫn bị giấu nếu ai quên đổi status.
//
// notFoundHref → về danh sách /affiliate-offers khi offer/ref không hợp lệ.

import Link from 'next/link';
import { prisma } from '@/lib/db';
import type { Session } from '@/lib/auth';
import { OfferCockpitView } from '@/components/cockpit/OfferCockpitView';

export type CockpitTabProps = {
  session: Session;
  offerId: number;
  refId: number | null;
  workspaceIds: number[];
  searchParamsSource: { get(k: string): string | null };
};

export async function CockpitTab({
  session,
  offerId,
  refId,
  workspaceIds,
  searchParamsSource,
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
    return (
      <div className="rounded-xl border border-decorative bg-surface-panel p-8 text-center space-y-3">
        <div className="text-primary text-base font-semibold">Chưa có CID gán vào dự án này</div>
        <div className="text-secondary text-sm max-w-xl mx-auto">
          Tổng quan chỉ có số khi có ít nhất 1 CID chạy quảng cáo cho dự án. Trong
          thời gian đó, hãy hoàn thiện Hồ sơ hoặc tạo ref con ở Quảng cáo.
        </div>
        <div className="flex justify-center gap-2 flex-wrap pt-2">
          <Link
            href={`/affiliate-offers/${offerId}?tab=profile`}
            className="lp-btn"
            style={{ padding: '6px 14px', fontSize: 13 }}
          >
            → Hoàn thiện Profile
          </Link>
          <Link
            href={`/affiliate-offers/${offerId}?tab=ads`}
            className="lp-btn"
            style={{ padding: '6px 14px', fontSize: 13 }}
          >
            → Sang tab Ads
          </Link>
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
      showBadgeWt={false}
      basePath={`/affiliate-offers/${offerId}`}
      totalRefHref={`/affiliate-offers/${offerId}?tab=cockpit`}
      buildRefHref={(r) => `/affiliate-offers/${offerId}?tab=cockpit&r=${r}`}
      notFoundHref={`/affiliate-offers/${offerId}?tab=profile`}
    />
  );
}
