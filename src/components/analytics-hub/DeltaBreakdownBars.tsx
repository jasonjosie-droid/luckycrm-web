'use client';

// K-MONEY-HF-δ-2 · S3 Phân rã Δ (Biến động theo khoản mục)
// Canonical §S3 line 166-206 + renderVals line 827-851 · Analytics-Hub-v8-canonical.dc.html
// Anatomy: card wrapper (border+radius+padding · data-comment-anchor 9e2249be45-div) · header row
// (3-col grid) · one row per term sorted |Δ| desc · signed bars around zero axis · 30×30 icon
// column tinted by impact-on-Net · 2-line label · asymmetric radius (open away from zero) ·
// Δ text + pct pill · Net row appended last (dashed top · `functions` icon on ink).
// Mode-dependent: reads mode from <AhubControlsProvider> (S1 Cash|Accrual toggle) and falls
// back to props.mode ?? 'accrual' outside the provider.

import { MSIcon, type MSIconName } from '@/components/shell/icons';
import { useAhubControls, type AhubMode } from '@/app/(dash)/analytics-hub/_components/CashAccrualToggle';
import type { AhubVariant } from './AnalyticsHubShell';

/** canonical money() line 687 · U+2212 minus · en-US grouping · no decimals */
export function ahubMoney(v: number): string {
  if (!Number.isFinite(v)) return '—';
  return (v < 0 ? '−' : '') + '$' + Math.abs(Math.round(v)).toLocaleString('en-US');
}

/** canonical signedMoney() line 695 · always carries + or − (U+2212) */
export function ahubSignedMoney(v: number): string {
  return (v >= 0 ? '+' : '−') + '$' + Math.abs(Math.round(v)).toLocaleString('en-US');
}

export type DeltaTermKey = 'ads' | 'comm' | 'pay' | 'opcost' | 'tax';

/** canonical DATA.<mode>.terms row (line 584-599) */
export type DeltaTerm = {
  key: DeltaTermKey;
  label: string;                    // 'Total Ads' · 'Hoa hồng (dồn tích)' · …
  dir: 'income' | 'cost';
  value: number;                    // kỳ này
  delta: number;                    // Δ so kỳ trước (signed)
  pct: number;                      // Δ % (signed · 1 decimal)
};

/** canonical DATA.<mode> (line 584-599) */
export type DeltaModeData = {
  pnl: number;                      // Net kỳ này
  delta: number;                    // Net Δ so kỳ trước
  terms: DeltaTerm[];
};

/** Rendered row shape (kept exported for the barrel · derived from DeltaTerm, never hand-written). */
export type DeltaBar = {
  key: string;
  label: string;
  icon: MSIconName;
  valueStr: string;
  delta: number;
  deltaStr: string;
  pctStr: string | null;
  impact: 'positive' | 'negative';
  isNet: boolean;
};

export type DeltaBreakdownBarsProps = {
  variant: AhubVariant;
  byMode: Record<AhubMode, DeltaModeData>;
  mode?: AhubMode;                  // fallback when rendered outside <AhubControlsProvider>
};

/** canonical ICONS line 571 */
const TERM_ICON: Record<DeltaTermKey, MSIconName> = {
  ads: 'ads_click',
  comm: 'payments',
  pay: 'account_balance_wallet',
  opcost: 'home_work',
  tax: 'receipt_long',
};

/** canonical impactColor line 698: income ? (Δ>=0 → G : R) : (Δ>0 → R : G) */
function impactOf(t: Pick<DeltaTerm, 'dir' | 'delta'>): 'positive' | 'negative' {
  if (t.dir === 'income') return t.delta >= 0 ? 'positive' : 'negative';
  return t.delta > 0 ? 'negative' : 'positive';
}

/** canonical line 841: (pct>=0?'+':'−') + |pct|.toFixed(1) + '%' */
function pctStr(pct: number): string {
  return (pct >= 0 ? '+' : '−') + Math.abs(pct).toFixed(1) + '%';
}

/** canonical line 828-851: sort |Δ| desc, then append Net row. */
export function buildDeltaBars(d: DeltaModeData, mode: AhubMode): DeltaBar[] {
  const sorted = [...d.terms].sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  const rows: DeltaBar[] = sorted.map((t) => ({
    key: t.key,
    label: t.label,
    icon: TERM_ICON[t.key],
    valueStr: ahubMoney(t.value),
    delta: t.delta,
    deltaStr: ahubSignedMoney(t.delta),
    pctStr: pctStr(t.pct),
    impact: impactOf(t),
    isNet: false,
  }));
  rows.push({
    key: 'net',
    label: 'Net (' + (mode === 'cash' ? 'thực thu' : 'dồn tích') + ')',
    icon: 'functions',
    valueStr: ahubMoney(d.pnl),
    delta: d.delta,
    deltaStr: ahubSignedMoney(d.delta),
    pctStr: null,
    impact: d.delta >= 0 ? 'positive' : 'negative',
    isNet: true,
  });
  return rows;
}

export function DeltaBreakdownBars(props: DeltaBreakdownBarsProps) {
  const ctl = useAhubControls();
  const mode: AhubMode = ctl?.mode ?? props.mode ?? 'accrual';
  const d = props.byMode[mode];
  const bars = buildDeltaBars(d, mode);
  // canonical line 829: maxAbs over terms AND Net Δ (Net bar shares the same scale)
  const maxAbs = Math.max(...d.terms.map((t) => Math.abs(t.delta)), Math.abs(d.delta)) || 1;
  return (
    <div className="ahub-delta-card" data-comment-anchor="9e2249be45-div">
      <div className="ahub-delta-head">
        <div>KHOẢN MỤC</div>
        <div className="ahub-delta-head-center">
          <span>← kéo Net xuống</span>
          <span>đẩy Net lên →</span>
        </div>
        <div className="ahub-delta-head-right">Δ SO KỲ TRƯỚC</div>
      </div>
      {bars.map((b) => {
        // canonical barFor line 834: w = max(|Δ|/maxAbs*46, 1) · left 50% (pos) or (50-w)% (neg)
        const w = Math.max((Math.abs(b.delta) / maxAbs) * 46, 1);
        const side: 'pos' | 'neg' = b.delta >= 0 ? 'pos' : 'neg';
        return (
          <div
            key={b.key}
            className="ahub-delta-row"
            data-impact={b.impact}
            data-side={side}
            data-net={b.isNet ? 'true' : 'false'}
          >
            <div className="ahub-delta-name">
              <span className="ahub-delta-icon" data-impact={b.impact} data-net={b.isNet ? 'true' : 'false'}>
                <MSIcon name={b.icon} size={16} />
              </span>
              <div className="ahub-delta-name-body">
                <div className="ahub-delta-name-text">{b.label}</div>
                <div className="ahub-delta-kythis">kỳ này {b.valueStr}</div>
              </div>
            </div>
            <div className="ahub-delta-track" aria-hidden="true">
              <div className="ahub-delta-zero" />
              <div
                className="ahub-delta-bar"
                data-side={side}
                style={{
                  width: `${w}%`,
                  left: side === 'pos' ? '50%' : `${50 - w}%`,
                }}
              />
            </div>
            <div className="ahub-delta-value">
              <span>{b.deltaStr}</span>
              {b.pctStr ? (
                <span className="ahub-delta-pct" data-impact={b.impact}>{b.pctStr}</span>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}
