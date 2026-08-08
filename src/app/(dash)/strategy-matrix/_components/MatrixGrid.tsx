// Analytics Hub · Phase C · Strategy Matrix heatmap (RSC-friendly · no client JS).
// FIX-W2 · SVG a11y — <title> + <desc> + role="img" + aria-label per cell.
// Renders bidStrategy (rows) × audience (cols) with color intensity by ROI.
// Cell click → CellDrillDrawer receives (strategy, audience) via URL params.

import Link from 'next/link';
import type { StrategyMatrixBlock } from '@/lib/dashboard/types';

const CELL_W = 84;
const CELL_H = 44;
const ROW_LABEL_W = 168;
const COL_LABEL_H = 40;
const PAD = 12;

type NotNull<T> = Exclude<T, null>;

type Props = {
  matrix: NotNull<StrategyMatrixBlock>;
};

// Green scale for ROI ≥ 1 (profitable), rose scale for < 1 (unprofitable).
// Interpolate lightness so hot cells stay legible against surface-panel bg.
function cellFill(roi: number): { bg: string; fg: string } {
  if (!Number.isFinite(roi) || roi <= 0) return { bg: 'var(--surface-raised)', fg: 'var(--text-secondary)' };
  if (roi >= 1) {
    const t = Math.min(1, (roi - 1) / 1.5); // 1 → light, 2.5+ → deep
    const l = 82 - 32 * t;
    return { bg: `hsl(152 60% ${l}%)`, fg: l < 60 ? 'var(--surface-panel)' : 'var(--status-good-fg)' };
  }
  // 0..1 → rose
  const t = 1 - roi;
  const l = 88 - 24 * t;
  return { bg: `hsl(0 70% ${l}%)`, fg: l < 65 ? 'var(--surface-panel)' : 'var(--status-bad-fg)' };
}

function fmtRoi(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—';
  return `${v.toFixed(2)}×`;
}

export default function MatrixGrid({ matrix }: Props) {
  const rows = matrix.rows;
  const cols = matrix.cols;
  if (rows.length === 0 || cols.length === 0) {
    return (
      <div className="rounded-xl border border-decorative bg-surface-panel p-8 text-center text-sm text-secondary">
        Chưa có combination bidStrategy × audience nào đủ 3 sample. Bật thêm setupProfile trong campaign để mở heatmap.
      </div>
    );
  }

  const width = ROW_LABEL_W + cols.length * CELL_W + PAD * 2;
  const height = COL_LABEL_H + rows.length * CELL_H + PAD * 2;

  const winnerKey = new Set(matrix.winners.map((w) => `${w.strategy}||${w.audience}`));

  return (
    <div className="rounded-xl border border-decorative bg-surface-panel p-4 overflow-x-auto">
      <svg
        role="img"
        aria-label={`Strategy heatmap · ${rows.length} bid strategies × ${cols.length} audiences`}
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="max-w-full h-auto"
      >
        <title>Strategy Matrix heatmap</title>
        <desc>
          Mỗi ô hiển thị ROI trung bình của tổ hợp bidStrategy (hàng) và audience (cột).
          Xanh lá đậm = ROI cao, đỏ = ROI thấp, xám = không đủ dữ liệu.
        </desc>

        {/* Column headers */}
        {cols.map((col, ci) => (
          <text
            key={`col-${col}`}
            x={ROW_LABEL_W + PAD + ci * CELL_W + CELL_W / 2}
            y={PAD + COL_LABEL_H - 14}
            textAnchor="middle"
            fontSize="11"
            fontWeight="600"
            fill='var(--text-secondary)'
          >
            {col.length > 14 ? col.slice(0, 12) + '…' : col}
          </text>
        ))}

        {/* Row header + cells */}
        {rows.map((row, ri) => (
          <g key={`row-${row}`}>
            <text
              x={PAD}
              y={PAD + COL_LABEL_H + ri * CELL_H + CELL_H / 2 + 4}
              fontSize="12"
              fontWeight="600"
              fill='var(--text-secondary)'
            >
              {row.length > 22 ? row.slice(0, 20) + '…' : row}
            </text>
            {cols.map((col, ci) => {
              const roi = matrix.cells[ri]?.[ci] ?? 0;
              const { bg, fg } = cellFill(roi);
              const key = `${row}||${col}`;
              const winner = winnerKey.has(key);
              const href = `/strategy-matrix?strategy=${encodeURIComponent(row)}&audience=${encodeURIComponent(col)}`;
              const label = `${row} × ${col}: ROI ${fmtRoi(roi)}${winner ? ' (winner)' : ''}`;
              return (
                <Link
                  key={`cell-${ri}-${ci}`}
                  href={href}
                  aria-label={label}
                  scroll={false}
                >
                  <g>
                    <rect
                      x={ROW_LABEL_W + PAD + ci * CELL_W + 2}
                      y={PAD + COL_LABEL_H + ri * CELL_H + 2}
                      width={CELL_W - 4}
                      height={CELL_H - 4}
                      rx={6}
                      fill={bg}
                      stroke={winner ? 'var(--badge-warn-bg)' : 'transparent'}
                      strokeWidth={winner ? 2 : 0}
                    />
                    <text
                      x={ROW_LABEL_W + PAD + ci * CELL_W + CELL_W / 2}
                      y={PAD + COL_LABEL_H + ri * CELL_H + CELL_H / 2 + 4}
                      textAnchor="middle"
                      fontSize="12"
                      fontWeight="600"
                      fill={fg}
                    >
                      {fmtRoi(roi)}
                    </text>
                  </g>
                </Link>
              );
            })}
          </g>
        ))}
      </svg>

      {matrix.winners.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          <span className="text-secondary">Top:</span>
          {matrix.winners.map((w) => (
            <span
              key={`${w.strategy}-${w.audience}-${w.rank}`}
              className="inline-flex items-center gap-1 rounded-md border border-status-warn-line bg-status-warn-bg px-2 py-0.5 text-status-warn-fg"
            >
              #{w.rank} · {w.strategy} × {w.audience} · {fmtRoi(w.roi)}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
