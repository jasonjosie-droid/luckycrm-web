// K-MONEY-HF-δ-2 · S2 Verdict · canonical line 134-163
// Badge (bucket · large word) LEFT · net hero + why-parts CENTER · 4-chip cluster BOTTOM

import type { AhubVariant } from './AnalyticsHubShell';

export type HealthBucket = 'SAFE' | 'ILLUSION' | 'IMPOSSIBLE' | 'DEAD';
export type RunwayBucket = '<1m' | '1-3m' | '3-6m' | '6-12m' | '>12m';

const HEALTH_WORD: Record<HealthBucket, { word: string; desc: string }> = {
  SAFE:       { word: 'SAFE',       desc: 'Tiền vào lớn hơn tiền ra · vững' },
  ILLUSION:   { word: 'ILLUSION',   desc: 'Cash P&L khoẻ · Accrual đuối · dễ ảo' },
  IMPOSSIBLE: { word: 'IMPOSSIBLE', desc: 'Cash P&L yếu · Accrual mạnh · treo cạn' },
  DEAD:       { word: 'DEAD',       desc: 'Cả hai âm · cạn kiệt' },
};

export type VerdictChipClusterProps = {
  variant: AhubVariant;
  healthBucket: HealthBucket;
  netProfitLabel: string;       // "-$12,450"
  modeLabel: string;            // "Accrual" or "Cash" (S1 segmented)
  periodLabel: string;          // "Tháng 08/2026"
  whySentence: string;          // "Net −$12K vì Ads +40% át Commission +8%."
  cashPnlLabel: string;         // "Cash $84,200"
  accrualPnlLabel: string;      // "Accrual $92,700"
  runway: RunwayBucket;
  burnPerMonthLabel: string;    // "$18.5K"
  netPositionLabel: string;     // "$42.1K"
  deltaVsPriorLabel: string;    // "−$8.3K"
  bonusChipInline?: string;     // Q3 verdict b · inline chip · optional
};

const RUNWAY_LABEL: Record<RunwayBucket, string> = {
  '<1m': '< 1 tháng',
  '1-3m': '1–3 tháng',
  '3-6m': '3–6 tháng',
  '6-12m': '6–12 tháng',
  '>12m': '> 12 tháng',
};

export function VerdictChipCluster(props: VerdictChipClusterProps) {
  const meta = HEALTH_WORD[props.healthBucket];
  return (
    <>
      <div className="ahub-verdict-top">
        <div className="ahub-health-badge" data-bucket={props.healthBucket}>
          <span className="ahub-health-eyebrow">SỨC KHOẺ</span>
          <span className="ahub-health-word">{meta.word}</span>
          <span className="ahub-health-desc">{meta.desc}</span>
        </div>
        <div className="ahub-verdict-hero">
          <div className="ahub-verdict-eyebrow">Net · {props.modeLabel} · {props.periodLabel}</div>
          <div className="ahub-net-hero">
            {props.netProfitLabel}
            {props.bonusChipInline ? (
              <span className="ahub-verdict-inline-chip" data-role="bonus-marker">
                {props.bonusChipInline}
              </span>
            ) : null}
          </div>
          <div className="ahub-cash-accrual">
            Thực thu {props.cashPnlLabel} · Dồn tích {props.accrualPnlLabel}
          </div>
          <p className="ahub-why">{props.whySentence}</p>
        </div>
      </div>
      <dl className="ahub-chip-cluster" aria-label="Chỉ số sức bền dòng tiền">
        <div className="ahub-chip" data-chip="runway">
          <dt className="ahub-chip-label">Trụ được</dt>
          <dd className="ahub-chip-value">{RUNWAY_LABEL[props.runway]}</dd>
        </div>
        <div className="ahub-chip" data-chip="burn">
          <dt className="ahub-chip-label">Đốt / tháng</dt>
          <dd className="ahub-chip-value">{props.burnPerMonthLabel}</dd>
        </div>
        <div className="ahub-chip" data-chip="net-position">
          <dt className="ahub-chip-label">Vị thế ròng</dt>
          <dd className="ahub-chip-value">{props.netPositionLabel}</dd>
        </div>
        <div className="ahub-chip" data-chip="delta">
          <dt className="ahub-chip-label">Δ so kỳ trước</dt>
          <dd className="ahub-chip-value">{props.deltaVsPriorLabel}</dd>
        </div>
      </dl>
    </>
  );
}
