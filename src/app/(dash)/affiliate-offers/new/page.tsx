// K7d · TẠO DỰ ÁN (2026-08-17 · D112 · gỡ STUB N1b-1)
//
// Form THẬT: 3 ô (landingDomain + offerName + projectCode). Tạo xong redirect
// thẳng vào `/affiliate-offers/<id>?tab=profile` để nhập tiếp bằng CHÍNH
// ProfileForm của K7b (LUẬT MẸ · một form hai lối vào · KHÔNG dựng bản thứ hai).
//
// Hợp đồng `?domain=` GIỮ NGUYÊN cho 4 Intel cross-link (D112):
//   · ads-scanner/AdsScannerClient:377
//   · affiliate-programs/AffiliateProgramsClient:350
//   · spy-hub/SpyHubClient:136
//   · traffic-analysis/TrafficAnalysisClient:300
// Vỡ hợp đồng = 4 trang công cụ mất lối tạo dự án.
//
// Gate LEADER+ ở page (khớp POST/api/offers · KT/K1 D64). STAFF vào ⇒ redirect
// /limbo (đúng pattern /affiliate-offers/[id]/page.tsx dòng 95).

import { redirect } from 'next/navigation';
import { requireSession, hasWsRole } from '@/lib/auth';
import { NewOfferForm } from './NewOfferForm';

export const dynamic = 'force-dynamic';

type PgProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function NewOfferPage({ searchParams }: PgProps) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'LEADER')) {
    redirect('/limbo');
  }
  const sp = await searchParams;
  const initialDomain = typeof sp.domain === 'string' ? sp.domain : '';

  return (
    <div className="max-w-[720px] mx-auto px-3 md:px-5 py-5 space-y-4">
      <header>
        <h1 className="text-2xl font-semibold text-primary">Dự án mới</h1>
        <p className="text-xs text-secondary mt-1">
          Nhập tối thiểu để tạo dự án — chi tiết còn lại (ngách, tiêu chí, tài khoản…)
          nhập ngay sau khi tạo, ở tab Profile.
        </p>
      </header>
      <NewOfferForm initialDomain={initialDomain} />
    </div>
  );
}
