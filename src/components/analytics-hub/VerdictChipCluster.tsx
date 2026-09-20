// K-MONEY-GRAIN kỳ 4 · δ · Analytics Hub v8 · S2 Verdict hero + 4-chip cluster
// Patch A: bucketOf(cashPnl, accrualPnl) → SAFE/ILLUSION/IMPOSSIBLE/DEAD + always render
// "Cash $X · Accrual $Y" below headline.
// Patch B: Runway = month bucket string.
// Patch G: 4 chips (Runway · Đốt/tháng · Position ròng · Δ so kỳ trước).

import type { AhubVariant } from './AnalyticsHubShell';

export type HealthBucket = 'SAFE' | 'ILLUSION' | 'IMPOSSIBLE' | 'DEAD';

export type RunwayBucket = '<1m' | '1-3m' | '3-6m' | '6-12m' | '>12m';

const RUNWAY_LABEL: Record<RunwayBucket, string> = {
  '<1m': '< 1 tháng',
  '1-3m': '1–3 tháng',
  '3-6m': '3–6 tháng',
  '6-12m': '6–12 tháng',
  '>12m': '> 12 tháng',
};

const HEALTH_LABEL: Record<HealthBucket, string> = {
  SAFE: 'SAFE',
  ILLUSION: 'ILLUSION',
  IMPOSSIBLE: 'IMPOSSIBLE',
  DEAD: 'DEAD',
};

export type VerdictChipClusterProps = {
  variant: AhubVariant;
  healthBucket: HealthBucket;
  whySentence: string;                    // 1 dòng · "Net -$12K vì Ads +40% át Commission +8%"
  netProfitLabel: string;                 // "-$12,450" · formatted
  cashPnlLabel: string;                   // "Cash $84,200"
  accrualPnlLabel: string;                // "Accrual $92,700"
  runway: RunwayBucket;
  burnPerMonthLabel: string;              // "Đốt $18.5K/tháng"
  netPositionLabel: string;               // "Position ròng $42.1K"
  deltaVsPriorLabel: string;              // "Δ −$8.3K so với kỳ trước"
  bonusChipInline?: string;               // Q3 verdict b · inline chip · optional (identifier is code-level bonus marker · display label kept in UI copy)
};

export function VerdictChipCluster(props: VerdictChipClusterProps) {
  return (
    <div className="ahub-verdict">
      <div className="ahub-verdict-hero">
        <span
          className="ahub-health-badge"
          data-bucket={props.healthBucket}
          aria-label={`Trạng thái tháng: ${HEALTH_LABEL[props.healthBucket]}`}
        >
          {HEALTH_LABEL[props.healthBucket]}
        </span>
        <span className="ahub-net-hero">{props.netProfitLabel}</span>
        {props.bonusChipInline ? (
          <span className="ahub-verdict-inline-chip" data-role="bonus-marker">
            {props.bonusChipInline}
          </span>
        ) : null}
      </div>
      <p className="ahub-why">{props.whySentence}</p>
      <p className="ahub-cash-accrual">
        <span>{props.cashPnlLabel}</span>
        <span className="ahub-verdict-sep" aria-hidden="true">·</span>
        <span>{props.accrualPnlLabel}</span>
      </p>
      <dl className="ahub-chip-cluster" aria-label="Chỉ số trụ được">
        <div className="ahub-chip" data-chip="runway">
          <dt className="ahub-chip-label">Trụ được</dt>
          <dd className="ahub-chip-value">{RUNWAY_LABEL[props.runway]}</dd>
        </div>
        <div className="ahub-chip" data-chip="burn">
          <dt className="ahub-chip-label">Đốt / tháng</dt>
          <dd className="ahub-chip-value">{props.burnPerMonthLabel}</dd>
        </div>
        <div className="ahub-chip" data-chip="net-position">
          <dt className="ahub-chip-label">Position ròng</dt>
          <dd className="ahub-chip-value">{props.netPositionLabel}</dd>
        </div>
        <div className="ahub-chip" data-chip="delta">
          <dt className="ahub-chip-label">Δ so kỳ trước</dt>
          <dd className="ahub-chip-value">{props.deltaVsPriorLabel}</dd>
        </div>
      </dl>
    </div>
  );
}
