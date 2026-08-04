// W5-sub · Net Profit mini tile (duplicates hero per Jason D16 intent).

import { fmtUsd } from '../format';

export default function SubTileW5({
  netProfitUsd,
  marginPct,
}: {
  netProfitUsd: number;
  marginPct: number;
}) {
  return (
    <article className="bg-dash-panel border border-dash-border rounded-xl p-4 min-h-[110px] flex flex-col gap-1.5">
      <div className="text-[11px] uppercase tracking-wide text-dash-muted flex items-center gap-1.5">
        <span aria-hidden>📈</span> Net Profit (ROI-3)
      </div>
      <div className="text-[22px] font-semibold text-dash-ink-strong tabular-nums">{fmtUsd(netProfitUsd)}</div>
      <div className="text-[11px] text-dash-good">↑ Margin {marginPct.toFixed(2)}%</div>
    </article>
  );
}
