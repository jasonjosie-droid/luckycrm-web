// W2-sub · Total Ads mini tile.
//
// Phase E (2026-08-07 · dọn Δ · S3) · `delta30dPct` nới `number → number | null`.
// Trước Phase E: fetch-data.ts:1111 hard-code 0 + UI tô XANH (>=0 = good) mọi
// lần render → khẳng định "không đổi vs kỳ trước, ổn định" bịa. Nguồn
// GoogleAdsAccount.spendTotalUsd/otherCostUsd là snapshot LUỸ KẾ, không có
// bảng lịch sử theo kỳ. null = nói thật "không suy ra được". Bỏ class good/bad
// khi null (không có chiều dấu để tô); màu trung tính, render '—'.

import { fmtUsd, fmtPctSigned } from '../format';
import { Icon } from '@/components/shell/icons';
import { MONEY_LABELS } from '@/lib/field-registry';

export default function SubTileW2({
  netCostWorkspaceUsd,
  delta30dPct,
  activeCid,
}: {
  netCostWorkspaceUsd: number;
  delta30dPct: number | null;
  activeCid: number;
}) {
  const deltaClass =
    delta30dPct == null
      ? 'text-secondary'
      : delta30dPct >= 0 ? 'text-data-pos' : 'text-data-neg';
  return (
    <article className="bg-surface-panel border border-decorative rounded-xl p-4 min-h-[110px] flex flex-col gap-1.5">
      <div className="text-[11px] uppercase tracking-wide text-secondary flex items-center gap-1.5">
        <Icon name="attach_money" size={12} /> {MONEY_LABELS.totalAds.label}
      </div>
      <div className="text-[22px] font-semibold text-primary tabular-nums">{fmtUsd(netCostWorkspaceUsd)}</div>
      <div className={`text-[11px] ${deltaClass}`}>
        {delta30dPct == null ? '—' : fmtPctSigned(delta30dPct)} vs kỳ trước · {activeCid} CID active
      </div>
    </article>
  );
}
