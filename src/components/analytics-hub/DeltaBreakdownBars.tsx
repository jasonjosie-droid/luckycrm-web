// K-MONEY-GRAIN kỳ 4 · δ · Analytics Hub v8 · S3 Phân rã Δ (Patch C + L)
// Signed Δ vs prior · positive right / negative left of zero · impact-on-Net color.
// Net bar red/green (Patch L) not near-black. Bar order |Δ| desc within 5-term.

import type { AhubVariant } from './AnalyticsHubShell';

export type DeltaBar = {
  label: string;                    // "Commission", "Ads", "Pay", "Tax", "OpCost", "Net"
  deltaSigned: number;              // + right, − left
  deltaLabel: string;               // formatted · "+$5,120"
  kyThisAmountLabel: string;        // muted · "kỳ này $84,200"
  impactOnNet: 'positive' | 'negative';
  isNetTotal?: boolean;             // Net bar rendered with red/green per Patch L
};

export type DeltaBreakdownBarsProps = {
  variant: AhubVariant;
  bars: DeltaBar[];                 // caller sorted |Δ| desc within 5-term · Net appended last
};

export function DeltaBreakdownBars(props: DeltaBreakdownBarsProps) {
  const max = Math.max(1, ...props.bars.map((b) => Math.abs(b.deltaSigned)));
  return (
    <div className="ahub-delta-bars" role="list">
      {props.bars.map((b) => {
        const pct = Math.min(100, (Math.abs(b.deltaSigned) / max) * 100);
        const side = b.deltaSigned >= 0 ? 'pos' : 'neg';
        return (
          <div
            key={b.label}
            role="listitem"
            className="ahub-delta-row"
            data-impact={b.impactOnNet}
            data-side={side}
            data-net={b.isNetTotal ? 'true' : 'false'}
          >
            <span className="ahub-delta-name">{b.label}</span>
            <div className="ahub-delta-track" aria-hidden="true">
              <div
                className="ahub-delta-bar"
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="ahub-delta-value">{b.deltaLabel}</span>
            <span className="ahub-delta-kythis">{b.kyThisAmountLabel}</span>
          </div>
        );
      })}
    </div>
  );
}
