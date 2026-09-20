// K-MONEY-HF-δ-2 · S5 Vị thế dòng tiền · Canonical §S5 (line 271-301)
// 3 tiles: (1) Chờ về (đã ghi nhận · chưa thu) · (2) Chưa trả (còn treo) · (3) Vị thế ròng (chờ về − chưa trả).
// NOT runway/cash/burn (those live in S2 chip cluster). Each tile: label + Treasury deep-link +
// value 24px/800 tabular · delta line "▲ +$..." / "▼ −$..." + subtitle mute.

import { MSIcon } from '@/components/shell/icons';
import type { AhubVariant } from './AnalyticsHubShell';

export type CashflowTileKey = 'incoming' | 'outstanding' | 'netPosition';

export type CashflowTile = {
  key: CashflowTileKey;
  valueLabel: string;              // "$31,600" · "$8,200" · "+$23,400"
  deltaLabel?: string;             // "▲ +$6,100" · "▼ +$1,450"
  deltaDirection?: 'up' | 'down';
  subLabel?: string;               // "so kỳ trước" or "AR - AP"
  positive?: boolean;              // net-position tile · true → green ink
};

export type CashflowTileTripleProps = {
  variant: AhubVariant;
  tiles: readonly CashflowTile[];  // 3 canonical tiles
};

const TILE_LABEL: Record<CashflowTileKey, string> = {
  incoming: 'Chờ về (đã ghi nhận · chưa thu)',
  outstanding: 'Chưa trả (còn treo)',
  netPosition: 'Vị thế ròng (chờ về − chưa trả)',
};

const TREASURY_HREF = '/treasury';

export function CashflowTileTriple(props: CashflowTileTripleProps) {
  return (
    <div className="ahub-cashflow-triple" role="list">
      {props.tiles.map((t) => (
        <div key={t.key} role="listitem" className="ahub-cashflow-tile" data-tile={t.key} data-positive={t.positive ? 'true' : 'false'}>
          <div className="ahub-cashflow-tile-head">
            <div className="ahub-cashflow-tile-label">{TILE_LABEL[t.key]}</div>
            <a href={TREASURY_HREF} className="ahub-cashflow-tile-link" title="Mở Treasury">
              Treasury <MSIcon name="open_in_new" size={12} />
            </a>
          </div>
          <div className="ahub-cashflow-tile-value">{t.valueLabel}</div>
          {(t.deltaLabel || t.subLabel) ? (
            <div className="ahub-cashflow-tile-delta-row">
              {t.deltaLabel ? (
                <span className="ahub-cashflow-tile-delta" data-direction={t.deltaDirection ?? ''}>
                  {t.deltaLabel}
                </span>
              ) : null}
              {t.subLabel ? <span className="ahub-cashflow-tile-sub">{t.subLabel}</span> : null}
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
