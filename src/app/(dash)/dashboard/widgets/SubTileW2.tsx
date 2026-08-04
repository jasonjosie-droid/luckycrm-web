// W2-sub · Total Ads mini tile.

import { fmtUsd, fmtPctSigned } from '../format';

export default function SubTileW2({
  totalAdsUsd,
  delta30dPct,
  activeCid,
}: {
  totalAdsUsd: number;
  delta30dPct: number;
  activeCid: number;
}) {
  const deltaClass = delta30dPct >= 0 ? 'text-dash-good' : 'text-dash-bad';
  return (
    <article className="bg-dash-panel border border-dash-border rounded-xl p-4 min-h-[110px] flex flex-col gap-1.5">
      <div className="text-[11px] uppercase tracking-wide text-dash-muted flex items-center gap-1.5">
        <span aria-hidden>💰</span> Total Ads
      </div>
      <div className="text-[22px] font-semibold text-dash-ink-strong tabular-nums">{fmtUsd(totalAdsUsd)}</div>
      <div className={`text-[11px] ${deltaClass}`}>
        {fmtPctSigned(delta30dPct)} · {activeCid} CID active
      </div>
    </article>
  );
}
