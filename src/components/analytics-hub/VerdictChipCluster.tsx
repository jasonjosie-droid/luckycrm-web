// K-MONEY-HF-δ-2 · S2 Verdict · canonical Analytics-Hub-v8-canonical.dc.html §S2 (line 114-163)
// Anatomy: MTD warning banner (optional) → badge card LEFT + hero panel RIGHT → why-parts pill cluster → 4-chip icon grid
// Colors per canonical S2 SPEC aside (lines 129-133): badge bucket-driven bg/border/fg
// (SAFE emerald · LÃI ẢO amber · IMPOSSIBLE red · DEAD slate) · chip icon slots minted δ.11
// Canonical Vietnamese labels: "SỨC KHỎE" · "LÃI ẢO" (bucket display name) etc.

import { MSIcon, type MSIconName } from '@/components/shell/icons';
import type { AhubVariant } from './AnalyticsHubShell';

export type HealthBucket = 'SAFE' | 'ILLUSION' | 'IMPOSSIBLE' | 'DEAD';
export type RunwayBucket = '<1m' | '1-3m' | '3-6m' | '6-12m' | '>12m';

export type WhyPart = {
  kind: 'pR' | 'pG' | 'pA' | 'wtxt';   // Red-pill · Green-pill · Amber-pill · plain wtxt (canonical §S2 chip mix)
  text: string;
};

export type VerdictChip = {
  key: 'runway' | 'burn' | 'netpos' | 'delta';
  icon: MSIconName;
  label: string;
  value: string;
  caption?: string;
  deltaDirection?: 'up' | 'down';   // Δ chip icon color hint
};

const BUCKET_META: Record<HealthBucket, { word: string; desc: string }> = {
  SAFE:       { word: 'AN TOÀN',     desc: 'Cả Thực thu và Dồn tích dương · sống được' },
  ILLUSION:   { word: 'LÃI ẢO',      desc: 'Thực thu dương · Dồn tích âm · dễ hụt' },
  IMPOSSIBLE: { word: 'BẤT KHẢ',     desc: 'Thực thu âm · Dồn tích dương · treo cạn' },
  DEAD:       { word: 'KIỆT QUỆ',    desc: 'Cả hai âm · cạn kiệt' },
};

const RUNWAY_LABEL: Record<RunwayBucket, string> = {
  '<1m': '< 1 tháng',
  '1-3m': '1–3 tháng',
  '3-6m': '3–6 tháng',
  '6-12m': '6–12 tháng',
  '>12m': '> 12 tháng',
};

export type VerdictChipClusterProps = {
  variant: AhubVariant;
  isMtd?: boolean;                     // canonical §S2 line 128 MTD banner guard
  healthBucket: HealthBucket;
  netProfitLabel: string;              // "-$12,450"
  modeLabel: string;                   // "Accrual" | "Cash"
  periodLabel: string;                 // "Tháng 08/2026"
  cashPnlLabel: string;                // "Cash $84,200"
  accrualPnlLabel: string;             // "Accrual $92,700"
  runway: RunwayBucket;
  whyParts?: WhyPart[];                // canonical pill-mix (fallback to whySentence single wtxt)
  whySentence?: string;                // legacy fallback if whyParts absent
  chips?: VerdictChip[];               // full canonical 4-chip anatomy (with icons + captions)
  // Legacy simple props (backward compat while mock migrates)
  burnPerMonthLabel?: string;
  netPositionLabel?: string;
  deltaVsPriorLabel?: string;
  bonusChipInline?: string;
};

function defaultChips(props: VerdictChipClusterProps): VerdictChip[] {
  return [
    {
      key: 'runway',
      icon: 'hourglass_top',
      label: 'Trụ được',
      value: RUNWAY_LABEL[props.runway],
      caption: 'Bucket tháng · nguồn Cash on hand chưa nối module.',
    },
    {
      key: 'burn',
      icon: 'local_fire_department',
      label: 'Đốt / tháng',
      value: props.burnPerMonthLabel ?? '—',
    },
    {
      key: 'netpos',
      icon: 'account_balance',
      label: 'Vị thế ròng',
      value: props.netPositionLabel ?? '—',
    },
    {
      key: 'delta',
      icon: 'trending_down',
      label: 'Δ so kỳ trước',
      value: props.deltaVsPriorLabel ?? '—',
      deltaDirection: 'down',
    },
  ];
}

export function VerdictChipCluster(props: VerdictChipClusterProps) {
  const meta = BUCKET_META[props.healthBucket];
  const whyParts: WhyPart[] =
    props.whyParts && props.whyParts.length
      ? props.whyParts
      : props.whySentence
        ? [{ kind: 'wtxt', text: props.whySentence }]
        : [];
  const chips = props.chips && props.chips.length ? props.chips : defaultChips(props);
  return (
    <>
      {props.isMtd ? (
        <div className="ahub-mtd-banner" role="note">
          <MSIcon name="warning" size={16} />
          <span>Kỳ chưa đóng sổ — dữ liệu ngắn, so sánh chỉ định hướng (Q2)</span>
        </div>
      ) : null}
      <div className="ahub-verdict-top">
        <div className="ahub-health-badge" data-bucket={props.healthBucket}>
          <span className="ahub-health-eyebrow">SỨC KHỎE</span>
          <span className="ahub-health-word">{meta.word}</span>
          <span className="ahub-health-code">mã: {props.healthBucket}</span>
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
          {whyParts.length ? (
            <div className="ahub-why-parts">
              {whyParts.map((wp, i) => (
                <span key={i} className="ahub-why-pill" data-kind={wp.kind}>
                  {wp.text}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      </div>
      <dl className="ahub-chip-cluster" aria-label="Chỉ số sức bền dòng tiền">
        {chips.map((c) => (
          <div key={c.key} className="ahub-chip" data-chip={c.key}>
            <div className="ahub-chip-head">
              <span className="ahub-chip-icon" data-chip-icon={c.key} data-delta={c.deltaDirection ?? ''}>
                <MSIcon name={c.icon} size={15} />
              </span>
              <dt className="ahub-chip-label">{c.label}</dt>
            </div>
            <dd className="ahub-chip-value">{c.value}</dd>
            {c.caption ? <div className="ahub-chip-caption">{c.caption}</div> : null}
          </div>
        ))}
      </dl>
    </>
  );
}
