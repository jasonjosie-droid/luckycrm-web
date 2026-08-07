// W3-sub · Total Pay mini tile.
//
// Phase E (2026-08-07 · dọn Δ · S3) · `delta30dPct` nới `number → number | null`.
// Cùng lý do SubTileW2: nguồn paymentsTotalUsd LUỸ KẾ, không có bin theo kỳ.

import { fmtUsd, fmtPctSigned } from '../format';

const SOURCE_LABEL: Record<string, string> = {
  PO_CARDS: 'via PO cards',
  INVOICE: 'via Invoice',
  MIXED: 'mixed source',
};

export default function SubTileW3({
  totalPayUsd,
  delta30dPct,
  source,
}: {
  totalPayUsd: number;
  delta30dPct: number | null;
  source: 'PO_CARDS' | 'INVOICE' | 'MIXED';
}) {
  const deltaClass =
    delta30dPct == null
      ? 'text-dash-muted'
      : delta30dPct >= 0 ? 'text-dash-good' : 'text-dash-bad';
  return (
    <article className="bg-dash-panel border border-dash-border rounded-xl p-4 min-h-[110px] flex flex-col gap-1.5">
      <div className="text-[11px] uppercase tracking-wide text-dash-muted flex items-center gap-1.5">
        <span aria-hidden>💳</span> Total Pay
      </div>
      <div className="text-[22px] font-semibold text-dash-ink-strong tabular-nums">{fmtUsd(totalPayUsd)}</div>
      <div className={`text-[11px] ${deltaClass}`}>
        {delta30dPct == null ? '—' : fmtPctSigned(delta30dPct)} vs kỳ trước · {SOURCE_LABEL[source] ?? source}
      </div>
    </article>
  );
}
