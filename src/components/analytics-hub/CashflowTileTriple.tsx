// K-MONEY-GRAIN kỳ 4 · δ · Analytics Hub v8 · S5 Cashflow 3-tile (Patch B)
// Runway tile shows month bucket · caption "Nguồn Cash on hand chưa nối module · Xem /treasury".

import type { AhubVariant } from './AnalyticsHubShell';

export type CashflowTile =
  | {
      key: 'runway';
      bucketLabel: string;          // "3–6 tháng"
      caption: string;              // "Nguồn Cash on hand chưa nối module. Xem /treasury để cập nhật."
      href?: string;
    }
  | {
      key: 'cashOnHand';
      valueLabel: string;           // "$182,450"
      deltaLabel?: string;          // "Δ +$12.1K"
      caption?: string;
      href?: string;
    }
  | {
      key: 'monthlyBurn';
      valueLabel: string;
      deltaLabel?: string;
      caption?: string;
      href?: string;
    };

export type CashflowTileTripleProps = {
  variant: AhubVariant;
  tiles: [CashflowTile, CashflowTile, CashflowTile];
};

const TILE_LABEL: Record<'runway' | 'cashOnHand' | 'monthlyBurn', string> = {
  runway: 'Trụ được',
  cashOnHand: 'Cash on hand',
  monthlyBurn: 'Đốt / tháng',
};

export function CashflowTileTriple(props: CashflowTileTripleProps) {
  return (
    <div className="ahub-cashflow-triple" role="list">
      {props.tiles.map((t) => (
        <div key={t.key} role="listitem" className="ahub-cashflow-tile" data-tile={t.key}>
          <div className="ahub-cashflow-tile-label">{TILE_LABEL[t.key]}</div>
          <div className="ahub-cashflow-tile-value">
            {t.key === 'runway' ? t.bucketLabel : t.valueLabel}
          </div>
          {'deltaLabel' in t && t.deltaLabel ? (
            <div className="ahub-cashflow-tile-delta">{t.deltaLabel}</div>
          ) : null}
          {t.caption ? <div className="ahub-cashflow-tile-caption">{t.caption}</div> : null}
          {t.href ? (
            <a className="ahub-cashflow-tile-link" href={t.href}>
              → Treasury
            </a>
          ) : null}
        </div>
      ))}
    </div>
  );
}
