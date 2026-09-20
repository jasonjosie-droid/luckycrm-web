// K-MONEY-HF-δ-2 · S4 Quy trách nhiệm 5×3 · Canonical §S4 (dc.html line 208-269 · ATTR 602-630)
// Div-based grid (not <table>) · 3-col 150px/1fr/1fr · loser col tint red · winner col tint green
// Each cell = deep-link <a> with severity dot + name + optional rec chip + Δ text + open_in_new icon.
// padCells (canonical line 777-779): each side padded to 3 slots · pad slot = "—" ·
// when the side is empty slot 0 reads "— chưa có mục nào".

import { MSIcon } from '@/components/shell/icons';
import type { AhubVariant } from './AnalyticsHubShell';

export type AttrSeverity = 'crit' | 'high' | 'med' | 'low';

export type AttrCell = {
  name: string;                    // "CID 12345"
  href?: string;                   // deep-link Chi tiết Offer / Treasury
  deltaLabel: string;              // signedMoney · "−$3,120" (U+2212) or "+$5,480"
  severity?: AttrSeverity;         // dot color · default low
  rec?: string;                    // optional rec chip "Mở rộng +20%" · "Tạm dừng CID"
};

export type AttributionRow = {
  category: string;                // "Hoa hồng" · "Total Ads" · "Total Pay" · "Tax + Fee" · "OpCost"
  losers: AttrCell[];              // up to 3
  winners: AttrCell[];             // up to 3
};

export type AttributionPivotProps = {
  variant: AhubVariant;
  rows: AttributionRow[];
};

const EMPTY_SIDE_LABEL = '— chưa có mục nào';
const PAD_LABEL = '—';

type Slot = { kind: 'cell'; cell: AttrCell } | { kind: 'ph'; label: string };

/** Canonical padCells · pad each side to 3 · "—" pads · empty side ⇒ slot0 "— chưa có mục nào". */
function padCells(cells: AttrCell[] | undefined): Slot[] {
  const list = Array.isArray(cells) ? cells.slice(0, 3) : [];
  const out: Slot[] = list.map((cell) => ({ kind: 'cell', cell }));
  while (out.length < 3) out.push({ kind: 'ph', label: PAD_LABEL });
  if (list.length === 0) out[0] = { kind: 'ph', label: EMPTY_SIDE_LABEL };
  return out;
}

function CellEntry({ cell, side }: { cell: AttrCell; side: 'loser' | 'winner' }) {
  const inner = (
    <>
      <span className="ahub-attr-sev-dot" data-sev={cell.severity ?? 'low'} />
      <span className="ahub-attr-name">{cell.name}</span>
      {cell.rec ? <span className="ahub-attr-rec-chip">{cell.rec}</span> : null}
      <span className="ahub-attr-delta">{cell.deltaLabel}</span>
      <MSIcon name="open_in_new" size={13} style={{ color: 'var(--ahub-mute)' }} />
    </>
  );
  if (cell.href) return <a href={cell.href} className="ahub-attr-cell" data-side={side}>{inner}</a>;
  return <span className="ahub-attr-cell" data-side={side}>{inner}</span>;
}

function Side({ cells, side }: { cells: AttrCell[]; side: 'loser' | 'winner' }) {
  return (
    <div className={side === 'loser' ? 'ahub-attr-td-loser' : 'ahub-attr-td-winner'}>
      {padCells(cells).map((slot, i) =>
        slot.kind === 'cell'
          ? <CellEntry key={i} cell={slot.cell} side={side} />
          : <div key={i} className="ahub-attr-empty">{slot.label}</div>,
      )}
    </div>
  );
}

export function AttributionPivot(props: AttributionPivotProps) {
  return (
    <div className="ahub-attribution">
      <div className="ahub-attr-scroll">
        <div className="ahub-attr-inner">
          <div className="ahub-attr-head">
            <div className="ahub-attr-th">KHOẢN MỤC</div>
            <div className="ahub-attr-th-loser">TOP LOSER 1–3 (TÁC ĐỘNG NET)</div>
            <div className="ahub-attr-th-winner">TOP WINNER 1–3 (TÁC ĐỘNG NET)</div>
          </div>
          {props.rows.map((r) => (
            <div key={r.category} className="ahub-attr-row" data-category={r.category}>
              <div className="ahub-attr-td-category">{r.category}</div>
              <Side cells={r.losers} side="loser" />
              <Side cells={r.winners} side="winner" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
