// W2-sub · Total Ads mini tile.
//
// Phase E (2026-08-07 · dọn Δ · S3) · `delta30dPct` nới `number → number | null`.
// Trước Phase E: fetch-data.ts:1111 hard-code 0 + UI tô XANH (>=0 = good) mọi
// lần render → khẳng định "không đổi vs kỳ trước, ổn định" bịa. Nguồn
// GoogleAdsAccount.spendTotalUsd/otherCostUsd là snapshot LUỸ KẾ, không có
// bảng lịch sử theo kỳ. null = nói thật "không suy ra được". Bỏ class good/bad
// khi null (không có chiều dấu để tô); màu trung tính, render '—'.

import { fmtUsd, fmtPctSigned } from '../format';

export default function SubTileW2({
  totalAdsUsd,
  delta30dPct,
  activeCid,
}: {
  totalAdsUsd: number;
  delta30dPct: number | null;
  activeCid: number;
}) {
  const deltaClass =
    delta30dPct == null
      ? 'text-dash-muted'
      : delta30dPct >= 0 ? 'text-dash-good' : 'text-dash-bad';
  return (
    <article className="bg-dash-panel border border-dash-border rounded-xl p-4 min-h-[110px] flex flex-col gap-1.5">
      <div className="text-[11px] uppercase tracking-wide text-dash-muted flex items-center gap-1.5">
        <span aria-hidden>💰</span> Total Ads
      </div>
      <div className="text-[22px] font-semibold text-dash-ink-strong tabular-nums">{fmtUsd(totalAdsUsd)}</div>
      <div className={`text-[11px] ${deltaClass}`}>
        {delta30dPct == null ? '—' : fmtPctSigned(delta30dPct)} vs kỳ trước · {activeCid} CID active
      </div>
    </article>
  );
}
