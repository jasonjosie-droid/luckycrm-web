// W6 · Commission hero (big). Green gradient card per mockup (alt variant).
// USD-frozen — payload already USD-summed, no currency-mode swap needed.

import type { HeroW6, DataHealth } from '@/lib/dashboard/types';
import { fmtUsd, fmtPctSigned } from '../format';
import DataHealthChip from './DataHealthChip';

// Phase D · optional prop `comparePrev` = commissionEarnedUsd kỳ trước (từ
// payload.compare.money.commissionEarnedUsd — sát ngữ nghĩa "commission thu về").
// Chỉ hiện dòng phụ khi có; vắng → layout không đổi.
export default function HeroBigW6({
  w6,
  dataHealth,
  comparePrev,
}: {
  w6: HeroW6;
  dataHealth: DataHealth;
  comparePrev?: number | null;
}) {
  // L-2c · HeroBigW6 is only rendered by DashboardV1Client when moneyVisible.
  // Guard here as belt-and-braces for the nullable fields (roi1Avg, byGateway).
  const showChip = w6.commissionUsd === 0 && dataHealth.commissionEntriesNonUsd > 0;
  const bg = w6.byGateway;
  const cur = w6.commissionUsd;
  const showCompare = comparePrev != null && cur != null;
  const delta = showCompare ? cur - comparePrev : null;
  const pct = showCompare && comparePrev !== 0 ? ((cur - comparePrev) / Math.abs(comparePrev)) * 100 : null;
  return (
    <article
      aria-labelledby="w6-label"
      className="rounded-xl p-5 min-h-[150px] text-white bg-gradient-to-br from-dash-good to-dash-good-2 flex flex-col"
    >
      <div id="w6-label" className="text-[11px] uppercase tracking-wider text-white/90 mb-2">
        <span aria-hidden>🎁</span> Commission thu về (USD)
      </div>
      <div className="text-[34px] leading-tight font-semibold tabular-nums">{fmtUsd(cur)}</div>
      <div className="text-xs text-white/85 mt-1.5">
        ROI-1 trung bình {w6.roi1Avg == null ? '—' : `${w6.roi1Avg.toFixed(2)}x`}
        {' · '}
        {fmtPctSigned(w6.delta30dPct)} vs 30d
      </div>
      {showCompare ? (
        <div className="text-[11px] text-white/85 mt-1 tabular-nums">
          {(delta ?? 0) >= 0 ? '↑' : '↓'} {fmtUsd(Math.abs(delta ?? 0))}
          {pct != null ? ` (${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%)` : ''}
          {' vs kỳ trước ('}{fmtUsd(comparePrev)}{')'}
        </div>
      ) : null}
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
