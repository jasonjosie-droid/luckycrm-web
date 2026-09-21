'use client';

// K-MONEY-HF-δ-2 · S2 Verdict · canonical Analytics-Hub-v8-canonical.dc.html §S2 (line 114-163)
// + renderVals line 792-825 (chips · whyParts) + line 926-932 (badge · net · sub-line).
// Anatomy: MTD warning banner (guarded isMtd) → badge card LEFT + net panel RIGHT → why-parts
// pill mix → 4-chip icon grid. Chip labels / icons / captions are canonical constants (line
// 811-814); only values come from data. Mode-dependent (net · Δ chip · whyParts · modeLabel):
// reads mode + period from <AhubControlsProvider>, falls back to props outside the provider.

import { MSIcon, type MSIconName } from '@/components/shell/icons';
import {
  AHUB_MODE_LABEL,
  useAhubControls,
  type AhubMode,
} from '@/app/(dash)/analytics-hub/_components/CashAccrualToggle';
import type { AhubVariant } from './AnalyticsHubShell';
import { ahubMoney, ahubSignedMoney } from '@/lib/analytics-hub/money-format';

export type HealthBucket = 'SAFE' | 'ILLUSION' | 'IMPOSSIBLE' | 'DEAD';
export type RunwayBucket = '<1m' | '1-3m' | '3-6m' | '6-12m' | '>12m';

export type WhyPart = {
  kind: 'pR' | 'pG' | 'pA' | 'wtxt';   // Red-pill · Green-pill · Amber-pill · plain wtxt (canonical line 817-818)
  text: string;
};

/** Per-mode verdict data (canonical DATA.<mode>.pnl/.delta line 584-599 + whyParts line 819-825). */
export type VerdictModeData = {
  pnl: number;                       // Net kỳ này (mode)
  delta: number;                     // Net Δ so kỳ trước (mode)
  whyParts: WhyPart[];               // 5 parts · verbatim canonical
};

// canonical badgeLabel/badgeCode/badgeDesc line 928 (ILLUSION is the only bucket the mockup renders;
// the other three follow the same "<cash sign> · <accrual sign>" pattern from bucketOf()).
const BUCKET_META: Record<HealthBucket, { word: string; desc: string }> = {
  SAFE:       { word: 'AN TOÀN',   desc: 'Thực thu dương · Dồn tích dương' },
  ILLUSION:   { word: 'LÃI ẢO',    desc: 'Thực thu dương · Dồn tích âm' },
  IMPOSSIBLE: { word: 'BẤT KHẢ',   desc: 'Thực thu âm · Dồn tích dương' },
  DEAD:       { word: 'KIỆT QUỆ',  desc: 'Thực thu âm · Dồn tích âm' },
};

/** canonical runwayBucket line 699 */
const RUNWAY_LABEL: Record<RunwayBucket, string> = {
  '<1m': '< 1 tháng',
  '1-3m': '1–3 tháng',
  '3-6m': '3–6 tháng',
  '6-12m': '6–12 tháng',
  '>12m': '> 12 tháng',
};

export type VerdictChipClusterProps = {
  variant: AhubVariant;
  healthBucket: HealthBucket;
  runway: RunwayBucket;
  cashPnl: number;                   // canonical DATA.cash.pnl (+46,430)
  accrualPnl: number;                // canonical DATA.accrual.pnl (−24,570)
  burn: number;                      // max(0, −accrualPnl) · canonical line 793
  netPos: number;                    // Vị thế ròng · canonical line 813 (+23,400)
  byMode: Record<AhubMode, VerdictModeData>;
  // Fallbacks when rendered outside <AhubControlsProvider>
  mode?: AhubMode;
  periodLabel?: string;
  isMtd?: boolean;
};

type ChipKey = 'runway' | 'burn' | 'netpos' | 'delta';

type Chip = {
  key: ChipKey;
  icon: MSIconName;
  label: string;
  value: string;
  caption: string;
  sign?: 'up' | 'down';              // delta chip only
};

export function VerdictChipCluster(props: VerdictChipClusterProps) {
  const ctl = useAhubControls();
  const mode: AhubMode = ctl?.mode ?? props.mode ?? 'accrual';
  const periodLabel = ctl?.period.label ?? props.periodLabel ?? '';
  const isMtd = ctl ? ctl.period.mtd : Boolean(props.isMtd);
  const meta = BUCKET_META[props.healthBucket];
  const d = props.byMode[mode];

  // canonical chips line 811-814 (labels · icons · captions are constants; values from data)
  const chips: Chip[] = [
    { key: 'runway', icon: 'hourglass_top', label: 'Trụ được', value: RUNWAY_LABEL[props.runway], caption: 'Chưa nối nguồn số dư tiền mặt — xem Treasury' },
    { key: 'burn', icon: 'local_fire_department', label: 'Đốt/tháng', value: ahubMoney(props.burn), caption: 'theo Net dồn tích kỳ này' },
    { key: 'netpos', icon: 'account_balance', label: 'Vị thế ròng', value: ahubSignedMoney(props.netPos), caption: 'chờ về − chưa trả' },
    {
      key: 'delta',
      icon: d.delta >= 0 ? 'trending_up' : 'trending_down',
      label: 'Δ so kỳ trước',
      value: ahubSignedMoney(d.delta),
      caption: 'Net so kỳ trước',
      sign: d.delta >= 0 ? 'up' : 'down',
    },
  ];

  return (
    <>
      {isMtd ? (
        <div className="ahub-mtd-banner" role="note">
          <MSIcon name="warning" size={16} />
          Kỳ chưa đóng sổ — dữ liệu ngắn, so sánh chỉ định hướng (Q2)
        </div>
      ) : null}
      <div className="ahub-verdict-top">
        <div className="ahub-health-badge" data-bucket={props.healthBucket}>
          <div className="ahub-health-eyebrow">SỨC KHỎE</div>
          <div className="ahub-health-word">{meta.word}</div>
          <div className="ahub-health-code" data-comment-anchor="4edc29f44c-div">mã: {props.healthBucket}</div>
          <div className="ahub-health-desc">{meta.desc}</div>
        </div>
        <div className="ahub-verdict-hero">
          <div className="ahub-verdict-eyebrow" data-comment-anchor="50fc049b00-div">
            Net · {AHUB_MODE_LABEL[mode]} · {periodLabel}
          </div>
          <div className="ahub-net-hero" data-sign={d.pnl < 0 ? 'neg' : 'pos'}>{ahubMoney(d.pnl)}</div>
          <div className="ahub-cash-accrual" data-comment-anchor="070f826140-div">
            Thực thu {ahubSignedMoney(props.cashPnl)} · Dồn tích {ahubSignedMoney(props.accrualPnl)}
          </div>
          <div className="ahub-why-parts">
            {d.whyParts.map((wp, i) => (
              <span key={i} className={wp.kind === 'wtxt' ? 'ahub-why-text' : 'ahub-why-pill'} data-kind={wp.kind}>
                {wp.text}
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className="ahub-chip-cluster">
        {chips.map((c) => (
          <div key={c.key} className="ahub-chip" data-chip={c.key} data-sign={c.sign}>
            <div className="ahub-chip-head">
              <span className="ahub-chip-icon">
                <MSIcon name={c.icon} size={15} />
              </span>
              <span className="ahub-chip-label">{c.label}</span>
            </div>
            <div className="ahub-chip-value">{c.value}</div>
            <div className="ahub-chip-caption">{c.caption}</div>
          </div>
        ))}
      </div>
    </>
  );
}
