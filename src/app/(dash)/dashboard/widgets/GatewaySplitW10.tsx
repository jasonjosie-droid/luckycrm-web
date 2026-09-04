// W10 · Commission by gateway. Horizontal bars via SVG (attribute-driven
// widths — no inline style). Passes Rule D grep gate.

import type { GatewaySplitRow, DataHealth } from '@/lib/dashboard/types';
import { fmtUsd } from '../format';
import DataHealthChip from './DataHealthChip';
import { Icon } from '@/components/shell/icons';

const GATEWAY_COLOR: Record<GatewaySplitRow['gateway'], string> = {
  PAYPAL:   'var(--chart-series-2)',
  WISE:     'var(--chart-series-4)',
  PAYONEER: 'var(--badge-warn-bg)',
  CRYPTO:   'var(--chart-series-8)',
  UNKNOWN:  'var(--border-strong)',
};

export default function GatewaySplitW10({
  rows,
  dataHealth,
}: {
  rows: GatewaySplitRow[];
  dataHealth: DataHealth;
}) {
  // L-2b · grossUsd nullable → coalesce to 0 in aggregate (widget still renders
  // '—' per row via fmtUsd when the individual value is null).
  const total = rows.reduce((s, r) => s + (r.grossUsd ?? 0), 0);
  const showChip = total === 0 && dataHealth.commissionEntriesNonUsd > 0;
  return (
    <section
      aria-labelledby="w10-title"
      className="bg-surface-panel border border-decorative rounded-box p-4 mb-4"
    >
      <header className="flex justify-between items-center gap-2 mb-3 flex-wrap">
        <h2 id="w10-title" className="text-sm font-semibold text-primary inline-flex items-center gap-1.5">
          <Icon name="attach_money" size={14} /> Commission by Gateway
        </h2>
        <span className="text-[11px] text-secondary">Nguồn thu theo cổng thanh toán</span>
      </header>
      {rows.length === 0 ? (
        <div className="text-sm text-secondary italic py-3">Chưa có commission entry trong kỳ.</div>
      ) : (
        <ul className="flex flex-col gap-3 list-none">
          {rows.map((r) => {
            const color = GATEWAY_COLOR[r.gateway];
            return (
              <li key={r.gateway} className="text-[13px]">
                <div className="flex justify-between items-baseline gap-2">
                  <b className="min-w-[80px] text-primary">{r.gateway}</b>
                  <span className="text-secondary tabular-nums">
                    <b className="text-primary">{fmtUsd(r.grossUsd)}</b>
                    <span className="ml-1">· {r.sharePct.toFixed(1)}%</span>
                    <span className="ml-1 text-[11px]">· fee {fmtUsd(r.feeUsd)}</span>
                    <span className="ml-1 text-[11px]">· net {fmtUsd(r.netUsd)}</span>
                  </span>
                </div>
                <svg
                  role="img"
                  aria-label={`${r.gateway} ${r.sharePct.toFixed(1)} percent of gross`}
                  viewBox="0 0 100 4"
                  preserveAspectRatio="none"
                  className="block w-full h-2 mt-1"
                >
                  <rect x="0" y="0" width="100" height="4" fill="var(--surface-sunken)" rx="2" />
                  <rect x="0" y="0" width={Math.max(0.5, r.sharePct)} height="4" fill={color} rx="2" />
                </svg>
              </li>
            );
          })}
        </ul>
      )}
      {showChip && (
        <DataHealthChip
          nonUsdCount={dataHealth.commissionEntriesNonUsd}
          entity="commission"
          href="/commission"
        />
      )}
    </section>
  );
}
