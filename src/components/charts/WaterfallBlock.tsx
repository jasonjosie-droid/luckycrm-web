// Shared waterfall chart block (server-safe SVG · no client bundle).
//
// K9a · V3-FIX-1 (D133b · §0.1e): dời ra `src/components/charts/` để nhiều tuyến
// cùng dùng · CẤM import chéo giữa `_components/` của route này với `_components/`
// của route khác (§0.1e vế 3 — dời một trang không được làm gãy trang khác).
//
// Trước: `analytics-hub/net-profit/_components/WaterfallChart.tsx` khai
// `function WaterfallBlock`, `treasury/reconciliation` import chéo vào private
// path. Nay: cả HAI import từ đây · analytics-hub tuỳ chọn `fmtUsdCompact`,
// reconciliation tuỳ chọn `fmtVndCompact` — MỘT nguồn khối SVG, hai bộ format.
//
// Default `fmtValue`: `nfDefault` (số phân cách nghìn, KHÔNG ký hiệu tiền) —
// trung lập, caller có `fmtValue?` prop để đặt ký hiệu $/₫/€ (giữ RULE-3 · các
// helper format tồn tại trong route riêng, không kéo về đây).

export type Step = { label: string; delta: number; kind: 'start' | 'sub' | 'end' };

const nfDefault = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
function fmtNumber(v: number): string {
  const sign = v < 0 ? '-' : '';
  return `${sign}${nfDefault.format(Math.abs(v))}`;
}

export function WaterfallBlock({
  title,
  steps,
  fmtValue = fmtNumber,
}: {
  title: string;
  steps: readonly Step[];
  fmtValue?: (v: number) => string;
}) {
  const maxAbs = Math.max(1, ...steps.map((s) => Math.abs(s.delta)));
  const w = 480, h = 200;
  const gap = 8;
  const barW = (w - gap * (steps.length + 1)) / steps.length;
  const midY = h / 2;
  const scale = (midY - 20) / maxAbs;

  return (
    <div className="rounded-box border border-decorative bg-surface-panel p-4 overflow-x-auto">
      <div className="text-sm font-semibold text-primary mb-2">{title}</div>
      <div className="min-w-[480px]">
        <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`${title} waterfall chart`} className="w-full h-auto">
          <title>{title}</title>
          <desc>Waterfall chart broken down into a starting bar, subtractions, and an ending bar.</desc>
          <line x1={0} x2={w} y1={midY} y2={midY} stroke="currentColor" className="text-decorative" strokeDasharray="2,2" />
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
                  className="fill-secondary"
                  fontSize={10}
                >
                  {s.label}
                </text>
                <text
                  x={x + barW / 2}
                  y={s.delta >= 0 ? y - 4 : y + barH + 12}
                  textAnchor="middle"
                  className="fill-primary"
                  fontSize={10}
                  fontWeight={600}
                >
                  {fmtValue(s.delta)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
