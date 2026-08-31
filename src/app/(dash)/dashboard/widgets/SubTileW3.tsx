// W3-sub · Total Pay headline card (row 2 · nền giấy + viền tóc rose).
// K-DASH-HEADLINE · D324 same-card-style as row 1 hero · D327 category triple
// (rose stroke + rose -text numerals). Adjacency S-17: rose ↔ orange 20.9° so
// rose sits on row 2 opposite Commission Received, not next to it — Total Ads
// (violet) between preserves the safe gap in the visible grid order.
//
// Phase E (2026-08-07 · dọn Δ · S3) · `delta30dPct` nới `number → number | null`.
// Cùng lý do SubTileW2: nguồn paymentsTotalUsd LUỸ KẾ, không có bin theo kỳ.

import { fmtUsd, fmtPctSigned } from '../format';
import { Icon } from '@/components/shell/icons';
import { MONEY_LABELS } from '@/lib/field-registry';

const SOURCE_LABEL: Record<string, string> = {
  PO_CARDS: 'từ PO cards',
  INVOICE: 'từ hoá đơn',
  MIXED: 'hỗn hợp',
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
      ? 'text-secondary'
      : delta30dPct >= 0 ? 'text-data-pos' : 'text-data-neg';
  return (
    <article className="rounded-lg p-5 min-h-[150px] bg-surface-panel border border-cat-rose-stroke flex flex-col gap-1.5">
      <div className="text-[11px] uppercase tracking-wider text-secondary flex items-center gap-1.5">
        <Icon name="credit_card" size={12} /> {MONEY_LABELS.totalPay.label}
      </div>
      <div className="text-[34px] leading-tight font-semibold text-cat-rose-text tabular-nums">{fmtUsd(totalPayUsd)}</div>
      <div className={`text-xs ${deltaClass}`}>
        {delta30dPct == null ? '—' : fmtPctSigned(delta30dPct)} vs kỳ trước · {SOURCE_LABEL[source] ?? source}
      </div>
    </article>
  );
}
