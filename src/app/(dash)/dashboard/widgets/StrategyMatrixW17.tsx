// W17 · Scale strategy heatmap · bidStrategy × audience → ROI-1 avg.
// Null payload = MEMBER role per Phase B fetch-data.ts:557 (D17). Widget
// hides itself in that case.

import type { StrategyMatrixBlock } from '@/lib/dashboard/types';

function cellClass(roi: number): string {
  if (roi >= 2.5) return 'bg-emerald-200 text-emerald-900 font-bold';
  if (roi >= 1.5) return 'bg-emerald-50 text-emerald-800';
  if (roi >= 1)   return 'bg-amber-50 text-amber-800';
  return 'bg-rose-100 text-rose-800';
}

export default function StrategyMatrixW17({ matrix }: { matrix: StrategyMatrixBlock }) {
  if (matrix === null) return null; // MEMBER role → hidden per D17

  if (matrix.dataAvailability.lowDataWarning || matrix.rows.length === 0) {
    return (
      <section
        aria-labelledby="w17-title"
        className="bg-dash-panel border border-dash-border rounded-xl p-4 mb-4"
      >
        <h2 id="w17-title" className="text-sm font-semibold text-dash-ink-strong mb-2">
          <span aria-hidden>🎯</span> Scale-Ngang · Strategy Winners
        </h2>
        <div className="text-sm text-dash-muted italic">
          Chưa đủ dữ liệu để dựng heatmap ({matrix.dataAvailability.totalCampaignsWithProfile} offer có setupProfile).
          Cần ≥30 campaign trải rộng strategy × audience để win-signal đáng tin.
        </div>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="w17-title"
      className="bg-dash-panel border border-dash-border rounded-xl p-4 mb-4"
    >
      <header className="flex justify-between items-center gap-2 flex-wrap mb-3">
        <h2 id="w17-title" className="text-sm font-semibold text-dash-ink-strong">
          <span aria-hidden>🎯</span> Scale-Ngang · Strategy Winners
        </h2>
        <span className="text-[11px] text-dash-muted">bidStrategy × audience → ROI-1 heatmap</span>
      </header>
      <div className="mb-3 p-3 bg-dash-highlight rounded-md text-xs text-dash-muted-2">
        <b>💡 Cách đọc:</b> Ô xanh đậm = ROI cao. Clone setup combo win cho ref tiếp theo, giảm test mù.
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs border-collapse min-w-[600px]">
          <caption className="sr-only">Strategy × audience ROI heatmap</caption>
          <thead>
            <tr>
              <th scope="col" className="bg-dash-highlight p-2.5 text-dash-muted-2 font-semibold border border-dash-border text-left">
                Strategy ↓ · Audience →
              </th>
              {matrix.cols.map((c) => (
                <th key={c} scope="col" className="bg-dash-highlight p-2.5 text-dash-muted-2 font-semibold border border-dash-border text-center">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matrix.rows.map((rowStrat, ri) => (
              <tr key={rowStrat}>
                <th scope="row" className="p-2.5 border border-dash-border text-left font-medium bg-dash-highlight text-dash-ink-strong">
                  {rowStrat}
                </th>
                {matrix.cols.map((colAud, ci) => {
                  const roi = matrix.cells[ri]?.[ci] ?? 0;
                  return (
                    <td key={colAud} className={`p-2.5 border border-dash-border text-center tabular-nums ${cellClass(roi)}`}>
                      {roi > 0 ? `${roi.toFixed(2)}x` : '—'}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {matrix.winners.length > 0 && (
        <div className="mt-3 text-xs text-dash-muted-2 bg-dash-highlight p-3 rounded-md">
          {matrix.winners.map((w, i) => (
            <span key={`${w.strategy}-${w.audience}`}>
              {i > 0 && <span aria-hidden> · </span>}
              {w.rank === 1 ? '🥇' : w.rank === 2 ? '🥈' : '🥉'}{' '}
              <b className="text-dash-good-2">{w.strategy} × {w.audience}</b>{' '}
              <span className="tabular-nums">({w.roi.toFixed(2)}x)</span>
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
