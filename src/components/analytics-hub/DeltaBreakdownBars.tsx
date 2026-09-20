// K-MONEY-HF-δ-2 · S3 Phân rã Δ (Biến động theo khoản mục)
// Canonical §S3 line 166-206 · Analytics-Hub-v8-canonical.dc.html
// Anatomy: card wrapper (border+radius+padding) · header row (3-col grid) · signed bars
// around zero axis · icon column + 2-line label · asymmetric radius (open away from zero)
// · Δ text + pct pill · Net row appended with dashed top border + `functions` icon.

import { MSIcon, type MSIconName } from '@/components/shell/icons';
import type { AhubVariant } from './AnalyticsHubShell';

export type DeltaBar = {
  key?: string;
  label: string;
  deltaSigned: number;
  deltaLabel: string;              // "+$5,120" · "−$24,800"
  kyThisAmountLabel: string;       // "kỳ này $84,200"
  impactOnNet: 'positive' | 'negative';
  icon?: MSIconName;               // canonical icon per khoản mục
  pctLabel?: string;               // optional "+8%" pill
  isNetTotal?: boolean;
};

export type DeltaBreakdownBarsProps = {
  variant: AhubVariant;
  bars: DeltaBar[];                // caller sorts |Δ| desc within 5-term · Net last
};

const DEFAULT_ICON: Record<string, MSIconName> = {
  Ads: 'ads_click',
  Commission: 'payments',
  Pay: 'account_balance_wallet',
  OpCost: 'home_work',
  'Tax + Fee': 'receipt_long',
  Net: 'functions',
};

export function DeltaBreakdownBars(props: DeltaBreakdownBarsProps) {
  const max = Math.max(1, ...props.bars.map((b) => Math.abs(b.deltaSigned)));
  return (
    <div className="ahub-delta-card">
      <div className="ahub-delta-head">
        <div>KHOẢN MỤC</div>
        <div className="ahub-delta-head-center">
          <span>← kéo Net xuống</span>
          <span>đẩy Net lên →</span>
        </div>
        <div style={{ textAlign: 'right' }}>Δ SO KỲ TRƯỚC</div>
      </div>
      {props.bars.map((b) => {
        // Bar width proportional to |Δ| · max ~46% each side of zero axis.
        const pct = Math.max(1, Math.min(46, (Math.abs(b.deltaSigned) / max) * 46));
        const side: 'pos' | 'neg' = b.deltaSigned >= 0 ? 'pos' : 'neg';
        const icon: MSIconName = b.icon ?? DEFAULT_ICON[b.label] ?? 'functions';
        return (
          <div
            key={b.key ?? b.label}
            className="ahub-delta-row"
            data-impact={b.impactOnNet}
            data-side={side}
            data-net={b.isNetTotal ? 'true' : 'false'}
          >
            <div className="ahub-delta-name">
              <span className="ahub-delta-icon" data-impact={b.impactOnNet} data-net={b.isNetTotal ? 'true' : 'false'}>
                <MSIcon name={icon} size={16} />
              </span>
              <div className="ahub-delta-name-body">
                <div className="ahub-delta-name-text">{b.label}</div>
                <div className="ahub-delta-kythis">kỳ này {b.kyThisAmountLabel}</div>
              </div>
            </div>
            <div className="ahub-delta-track" aria-hidden="true">
              <div className="ahub-delta-zero" />
              <div
                className="ahub-delta-bar"
                data-side={side}
                style={{
                  width: `${pct}%`,
                  left: side === 'pos' ? '50%' : `${50 - pct}%`,
                }}
              />
            </div>
            <div className="ahub-delta-value">
              <span>{b.deltaLabel}</span>
              {b.pctLabel ? (
                <span className="ahub-delta-pct" data-impact={b.impactOnNet}>{b.pctLabel}</span>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}
