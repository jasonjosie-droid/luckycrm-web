// W5-sub · Net Profit mini tile (duplicates hero per Jason D16 intent).
// L-2b · props nullable; widget is hidden at shell level when !moneyVisible
// but keep null-safe rendering for defense-in-depth.

import { fmtUsd } from '../format';
import { Icon } from '@/components/shell/icons';

export default function SubTileW5({
  netProfitUsd,
  marginPct,
}: {
  netProfitUsd: number | null;
  marginPct: number | null;
}) {
  return (
    <article className="bg-surface-panel border border-decorative rounded-xl p-4 min-h-[110px] flex flex-col gap-1.5">
      <div className="text-[11px] uppercase tracking-wide text-secondary flex items-center gap-1.5">
        <Icon name="trending_up" size={12} /> Net Profit (ROI-3)
      </div>
      <div className="text-[22px] font-semibold text-primary tabular-nums">{fmtUsd(netProfitUsd)}</div>
      <div className="text-[11px] text-data-pos">↑ Margin {marginPct == null ? '—' : `${marginPct.toFixed(2)}%`}</div>
    </article>
  );
}
