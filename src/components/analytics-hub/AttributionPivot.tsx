// K-MONEY-HF-δ-2 · S4 Quy trách nhiệm 5×3 · Canonical §S4 (line 208-269)
// Div-based grid (not <table>) · 3-col 150px/1fr/1fr · loser col tint red · winner col tint green
// Each cell = deep-link <a> with severity dot + name + optional rec chip + Δ text + open_in_new icon.
// Placeholder empty cells rendered as muted "— chưa có mục nào" via padCells helper (3 slots per side).

import { MSIcon } from '@/components/shell/icons';
import type { AhubVariant } from './AnalyticsHubShell';

export type AttrSeverity = 'crit' | 'high' | 'med' | 'low';

export type AttrCell = {
  name: string;                    // "CID 12345"
  href?: string;                   // deep-link Chi tiết Offer
  deltaLabel: string;              // "−$9,340" or "+$3,860"
  severity?: AttrSeverity;         // dot color
  rec?: string;                    // optional rec chip "Mở rộng +20%" or "Pause -30%"
};

export type AttributionRow = {
  category: string;                // "Hoa hồng" · "Total Ads" · "Total Pay" · "Tax + Fee" · "OpCost"
  losers: AttrCell[];              // up to 3
  winners: AttrCell[];             // up to 3
  // Legacy shape (kept for backward compat while mock migrates)
  loser?: { label: string; impactOnNetLabel: string; rawLabel?: string; deepLinkHref?: string } | null;
  winner?: { label: string; impactOnNetLabel: string; rawLabel?: string; deepLinkHref?: string } | null;
};

export type AttributionPivotProps = {
  variant: AhubVariant;
  rows: AttributionRow[];
  emptyPlaceholder?: string;
};

const EMPTY_LABEL = '— chưa có mục nào';

function padCells(cells: AttrCell[] | undefined): (AttrCell | null)[] {
  const list: (AttrCell | null)[] = Array.isArray(cells) ? cells.slice(0, 3) : [];
  while (list.length < 3) list.push(null);
  return list;
}

function CellEntry({ cell, side }: { cell: AttrCell; side: 'loser' | 'winner' }) {
  const dotClass = `ahub-attr-sev-dot`;
  const inner = (
    <>
      <span className={dotClass} data-sev={cell.severity ?? 'low'} />
      <span className="ahub-attr-name">{cell.name}</span>
      {cell.rec ? <span className="ahub-attr-rec-chip">{cell.rec}</span> : null}
      <span className="ahub-attr-delta" data-side={side}>{cell.deltaLabel}</span>
      <MSIcon name="open_in_new" size={13} style={{ color: 'var(--ahub-mute)' }} />
    </>
  );
  if (cell.href) return <a href={cell.href} className="ahub-attr-cell" data-side={side}>{inner}</a>;
  return <span className="ahub-attr-cell" data-side={side}>{inner}</span>;
}

export function AttributionPivot(props: AttributionPivotProps) {
  const rows = props.rows.map((r) => {
    // Backward compat: legacy shape (loser/winner singular) → adapt to arrays
    if ((!r.losers || !r.losers.length) && r.loser) {
      return { ...r, losers: [{ name: r.loser.label, href: r.loser.deepLinkHref, deltaLabel: r.loser.impactOnNetLabel, severity: 'high' as AttrSeverity }] };
    }
    return r;
  });
  return (
    <div className="ahub-attribution">
      <div className="ahub-attr-scroll">
        <div className="ahub-attr-inner">
          <div className="ahub-attr-head">
            <div className="ahub-attr-th">KHOẢN MỤC</div>
            <div className="ahub-attr-th-loser">TOP LOSER 1–3 (TÁC ĐỘNG NET)</div>
            <div className="ahub-attr-th-winner">TOP WINNER 1–3 (TÁC ĐỘNG NET)</div>
          </div>
          {rows.map((r) => {
            const losers = padCells(r.losers);
            const winners = padCells(
              (!r.winners || !r.winners.length) && r.winner
                ? [{ name: r.winner.label, href: r.winner.deepLinkHref, deltaLabel: r.winner.impactOnNetLabel, severity: 'low' as AttrSeverity }]
                : r.winners,
            );
            return (
              <div key={r.category} className="ahub-attr-row" data-category={r.category}>
                <div className="ahub-attr-td-category">{r.category}</div>
                <div className="ahub-attr-td-loser">
                  {losers.map((c, i) =>
                    c ? <CellEntry key={i} cell={c} side="loser" /> : <div key={i} className="ahub-attr-empty">{props.emptyPlaceholder ?? EMPTY_LABEL}</div>,
                  )}
                </div>
                <div className="ahub-attr-td-winner">
                  {winners.map((c, i) =>
                    c ? <CellEntry key={i} cell={c} side="winner" /> : <div key={i} className="ahub-attr-empty">{props.emptyPlaceholder ?? EMPTY_LABEL}</div>,
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
