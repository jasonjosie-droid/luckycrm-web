// Analytics Hub · Phase B · Net Profit waterfall (server SVG).
// commission → -totalPay/totalAds → -taxFee → -opCost → netProfit.
// H2 · aggregate luôn USD (D13). Rendered inline SVG so no client bundle
// cost, no external chart lib.

import { fmtUsdCompact } from '../../_components/format';

type Props = {
  commissionUsd: number;
  totalPayUsd: number;
  totalAdsUsd: number;
  taxFeeUsd: number;
  opCostUsd: number;
  cashPnlUsd: number;
  accrualPnlUsd: number;
};

type Step = { label: string; delta: number; kind: 'start' | 'sub' | 'end' };

export default function WaterfallChart(props: Props) {
  const cash: Step[] = [
    { label: 'Commission', delta: props.commissionUsd, kind: 'start' },
    { label: '- Total Pay', delta: -props.totalPayUsd, kind: 'sub' },
    { label: '- Tax + Fee', delta: -props.taxFeeUsd, kind: 'sub' },
    { label: '- OpCost', delta: -props.opCostUsd, kind: 'sub' },
    { label: 'Cash P&L', delta: props.cashPnlUsd, kind: 'end' },
  ];
  const accrual: Step[] = [
    { label: 'Commission', delta: props.commissionUsd, kind: 'start' },
    { label: '- Total Ads', delta: -props.totalAdsUsd, kind: 'sub' },
    { label: '- Tax + Fee', delta: -props.taxFeeUsd, kind: 'sub' },
    { label: '- OpCost', delta: -props.opCostUsd, kind: 'sub' },
    { label: 'Accrual P&L', delta: props.accrualPnlUsd, kind: 'end' },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
      <WaterfallBlock title="Cash P&L breakdown" steps={cash} />
      <WaterfallBlock title="Accrual P&L breakdown" steps={accrual} />
    </div>
  );
}

function WaterfallBlock({ title, steps }: { title: string; steps: readonly Step[] }) {
  const maxAbs = Math.max(1, ...steps.map((s) => Math.abs(s.delta)));
  const w = 480, h = 200;
  const gap = 8;
  const barW = (w - gap * (steps.length + 1)) / steps.length;
  const midY = h / 2;
  const scale = (midY - 20) / maxAbs;

  return (
    <div className="rounded-xl border border-dash-border bg-dash-panel p-4 overflow-x-auto">
      <div className="text-sm font-semibold text-dash-ink-strong mb-2">{title}</div>
      <div className="min-w-[480px]">
        <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`${title} waterfall chart`} className="w-full h-auto">
          <title>{title}</title>
          <desc>Waterfall chart broken down into commission and subtractions.</desc>
          <line x1={0} x2={w} y1={midY} y2={midY} stroke="currentColor" className="text-dash-border" strokeDasharray="2,2" />
          {steps.map((s, i) => {
            const x = gap + i * (barW + gap);
            const barH = Math.abs(s.delta) * scale;
            const y = s.delta >= 0 ? midY - barH : midY;
            const fillClass =
              s.kind === 'end'
                ? s.delta >= 0 ? 'fill-emerald-600' : 'fill-rose-600'
                : s.kind === 'start'
                ? 'fill-sky-600'
                : 'fill-slate-400';
            return (
              <g key={s.label}>
                <rect x={x} y={y} width={barW} height={Math.max(1, barH)} className={fillClass} rx={2} />
                <text
                  x={x + barW / 2}
                  y={h - 6}
                  textAnchor="middle"
                  className="fill-dash-muted"
                  fontSize={10}
                >
                  {s.label}
                </text>
                <text
                  x={x + barW / 2}
                  y={s.delta >= 0 ? y - 4 : y + barH + 12}
                  textAnchor="middle"
                  className="fill-dash-ink-strong"
                  fontSize={10}
                  fontWeight={600}
                >
                  {fmtUsdCompact(s.delta)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
