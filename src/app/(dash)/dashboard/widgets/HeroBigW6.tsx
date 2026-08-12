// W6 · Commission hero (big). Green gradient card per mockup (alt variant).
// USD-frozen — payload already USD-summed, no currency-mode swap needed.
//
// Phase E (2026-08-07 · dọn Δ · A) · MỘT dòng Δ duy nhất, nhãn "vs kỳ trước"
// (nhãn cũ mang chữ 30d là di sản sai S1). Khi user tick ?cmp và payload cung
// cấp `prevAbs` (giá trị tuyệt đối `commissionPrevUsd` CÙNG HỆ all-status với
// `delta30dPct` — fetch-data.ts:899 & :933), NỐI vào dòng Δ gốc:
//     "+12.4% vs kỳ trước ($34,567)"
// Không có `prevAbs` → dòng Δ hiện như cũ, không dấu vết.
// KHÔNG dùng `compare.money.commissionEarnedUsd` (non-DECLINED) — khác hệ.

import type { HeroW6, DataHealth } from '@/lib/dashboard/types';
import { fmtUsd, fmtPctSigned } from '../format';
import DataHealthChip from './DataHealthChip';
import { Icon } from '@/components/shell/icons';

export default function HeroBigW6({
  w6,
  dataHealth,
  prevAbs,
}: {
  w6: HeroW6;
  dataHealth: DataHealth;
  prevAbs?: number | null;
}) {
  // L-2c · HeroBigW6 is only rendered by DashboardV1Client when moneyVisible.
  // Guard here as belt-and-braces for the nullable fields (roi1Avg, byGateway).
  const showChip = w6.commissionUsd === 0 && dataHealth.commissionEntriesNonUsd > 0;
  const bg = w6.byGateway;
  const showPrev = prevAbs != null;
  return (
    <article
      aria-labelledby="w6-label"
      className="rounded-xl p-5 min-h-[150px] text-white bg-gradient-to-br from-badge-good to-badge-good-hover flex flex-col"
    >
      <div id="w6-label" className="text-[11px] uppercase tracking-wider text-white/90 mb-2 flex items-center gap-1.5">
        <Icon name="card_giftcard" size={12} /> Commission thu về (USD)
      </div>
      <div className="text-[34px] leading-tight font-semibold tabular-nums">{fmtUsd(w6.commissionUsd)}</div>
      <div className="text-xs text-white/85 mt-1.5">
        ROI-1 trung bình {w6.roi1Avg == null ? '—' : `${w6.roi1Avg.toFixed(2)}x`}
        {' · '}
        {fmtPctSigned(w6.delta30dPct)} vs kỳ trước
        {showPrev ? ` (${fmtUsd(prevAbs)})` : ''}
      </div>
      <div className="flex flex-wrap gap-x-3.5 gap-y-1 mt-2.5 text-[11px] text-white/80">
        <span>PayPal {fmtUsd(bg?.PAYPAL)}</span>
        <span>Wise {fmtUsd(bg?.WISE)}</span>
        <span>Payoneer {fmtUsd(bg?.PAYONEER)}</span>
        <span>Crypto {fmtUsd(bg?.CRYPTO)}</span>
      </div>
      {showChip && (
        <DataHealthChip
          nonUsdCount={dataHealth.commissionEntriesNonUsd}
          entity="commission"
          href="/commission"
        />
      )}
    </article>
  );
}
