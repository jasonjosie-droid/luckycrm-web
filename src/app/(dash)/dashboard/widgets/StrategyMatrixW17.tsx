// W17 · Scale strategy heatmap · bidStrategy × audience → ROI-1 avg.
// Null payload = MEMBER role per Phase B fetch-data.ts:557 (D17). Widget
// hides itself in that case.

import type { StrategyMatrixBlock } from '@/lib/dashboard/types';
import { Icon } from '@/components/shell/icons';

function cellClass(roi: number): string {
  if (roi >= 2.5) return 'bg-status-good-bg text-status-good-fg font-bold';
  if (roi >= 1.5) return 'bg-status-good-bg text-status-good-fg';
  if (roi >= 1)   return 'bg-status-warn-bg text-status-warn-fg';
  return 'bg-status-bad-bg text-status-bad-fg';
}

export default function StrategyMatrixW17({ matrix }: { matrix: StrategyMatrixBlock }) {
  if (matrix === null) return null; // MEMBER role → hidden per D17

  if (matrix.dataAvailability.lowDataWarning || matrix.rows.length === 0) {
    return (
      <section
        aria-labelledby="w17-title"
        className="bg-surface-panel border border-decorative rounded-xl p-4 mb-4"
      >
        <h2 id="w17-title" className="text-sm font-semibold text-primary mb-2">
          <Icon name="target" size={14} className="inline-block mr-1.5 align-[-2px]" /> Scale-Ngang · Strategy Winners
        </h2>
        <div className="text-sm text-secondary italic">
          Chưa đủ dữ liệu để dựng heatmap ({matrix.dataAvailability.totalCampaignsWithProfile} offer có setupProfile).
          Cần ≥30 campaign trải rộng strategy × audience để win-signal đáng tin.
        </div>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="w17-title"
      className="bg-surface-panel border border-decorative rounded-xl p-4 mb-4"
    >
      <header className="flex justify-between items-center gap-2 flex-wrap mb-3">
        <h2 id="w17-title" className="text-sm font-semibold text-primary">
          <Icon name="target" size={14} className="inline-block mr-1.5 align-[-2px]" /> Scale-Ngang · Strategy Winners
        </h2>
        <span className="text-[11px] text-secondary">bidStrategy × audience → ROI-1 heatmap</span>
      </header>
      <div className="mb-3 p-3 bg-surface-raised rounded-md text-xs text-secondary">
        <span className="inline-flex items-center gap-1"><Icon name="lightbulb" size={12} /><b>Cách đọc:</b></span> Ô xanh đậm = ROI cao. Clone setup combo win cho ref tiếp theo, giảm test mù.
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs border-collapse min-w-[600px]">
          <caption className="sr-only">Strategy × audience ROI heatmap</caption>
          <thead>
            <tr>
              <th scope="col" className="bg-surface-raised p-2.5 text-secondary font-semibold border border-decorative text-left">
                Strategy ↓ · Audience →
              </th>
              {matrix.cols.map((c) => (
                <th key={c} scope="col" className="bg-surface-raised p-2.5 text-secondary font-semibold border border-decorative text-center">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matrix.rows.map((rowStrat, ri) => (
              <tr key={rowStrat}>
                <th scope="row" className="p-2.5 border border-decorative text-left font-medium bg-surface-raised text-primary">
                  {rowStrat}
                </th>
                {matrix.cols.map((colAud, ci) => {
                  const roi = matrix.cells[ri]?.[ci] ?? 0;
                  return (
                    <td key={colAud} className={`p-2.5 border border-decorative text-center tabular-nums ${cellClass(roi)}`}>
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
        <div className="mt-3 text-xs text-secondary bg-surface-raised p-3 rounded-md">
          {matrix.winners.map((w, i) => (
            <span key={`${w.strategy}-${w.audience}`}>
              {i > 0 && <span aria-hidden> · </span>}
              <span className="font-mono text-status-good-fg">#{w.rank}</span>{' '}
              <b className="text-status-good-fg">{w.strategy} × {w.audience}</b>{' '}
              <span className="tabular-nums">({w.roi.toFixed(2)}x)</span>
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
