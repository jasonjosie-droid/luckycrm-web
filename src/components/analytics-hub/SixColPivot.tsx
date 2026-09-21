'use client';

// K-MONEY-GRAIN kỳ 4 · δ · Analytics Hub v8 · S6 Xếp hạng nhiều chiều (Patch H + J)
// K-MONEY-HF-δ-2 group B · canonical dc.html §S6 (line 303-379 · AXES 632 · PIVOT 634-666 ·
// moneyS6 689-694 · badgeChip 767-772 · detailFor 780-783 · pivotRows 865-892).
// Div grid (not <table>) · default 8-col · CID axis collapses to 4-col (TÊN/CHI/Δ/MỞ) ·
// USD|Native toggle scoped to this table only (D13) · row expand → 4 weekly detail lines.

import { useState } from 'react';
import { MSIcon } from '@/components/shell/icons';
import { MONEY_LABELS } from '@/lib/field-registry';
import { deltaArrowPrefix } from '@/lib/analytics-hub/delta-arrow.mjs';
import type { AhubVariant } from './AnalyticsHubShell';

export type PivotAxis = 'offer' | 'cid' | 'gateway' | 'month' | 'cat';
export type CurrencyMode = 'native' | 'usd';
export type PivotBadge = 'SAFE' | 'ILLUSION' | 'IMPOSSIBLE' | 'DEAD';

export type PivotRow = {
  id: string;
  name: string;
  spend: number | null;      // USD · null ⇒ "—"
  rev: number | null;        // USD · null on CID axis
  net: number | null;        // USD · null on CID axis
  delta: number;             // USD · Δ so kỳ trước (raw spend Δ on CID axis)
  badge: PivotBadge | null;  // SỨC KHỎE chip · null ⇒ "—"
  href: string | null;       // deep-link Chi tiết Offer · null ⇒ "—"
};

export type SixColPivotProps = {
  variant: AhubVariant;
  axes: readonly PivotAxis[];
  axis: PivotAxis;
  onAxisChange(axis: PivotAxis): void;
  currencyMode: CurrencyMode;
  onCurrencyModeChange(mode: CurrencyMode): void;
  rows: PivotRow[];
  cidNaFootnote?: string;   // Q1 notice · rendered only when axis === 'cid'
};

/** Canonical RATE (dc.html line 563) · VND/USD lock. */
export const PIVOT_NATIVE_RATE = 25400;

const AXIS_LABEL: Record<PivotAxis, string> = {
  offer: 'Offer',
  cid: 'CID',
  gateway: 'Gateway',
  month: 'Tháng',
  cat: 'Category',
};

// canonical line 322 carries the D-record id inside the tooltip; X-11(a) (kt-ux-decruft) forbids D-ids on the
// user surface, so the id stays here in the comment (D13 · USD|Native scoped to this table only).
const CURRENCY_TITLE = 'Chỉ ảnh hưởng bảng dưới đây. Hero + tổng luôn USD.';
const DETAIL_WEIGHTS = [0.22, 0.27, 0.24, 0.27] as const;
const DETAIL_WEEKS = ['Tuần 1 (01–07/08)', 'Tuần 2 (08–14/08)', 'Tuần 3 (15–21/08)', 'Tuần 4 (22–31/08)'] as const;
const DETAIL_FOOTER = 'Neo theo refLinkId (Q5) · chi tiết theo CID hoặc mẫu → Chi tiết Offer';
const MINUS = '−'; // U+2212 · canonical money()/signedMoney()

/** Canonical money(v) · dc.html 687-688. */
export function moneyUsd(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—';
  return (v < 0 ? MINUS : '') + '$' + Math.abs(Math.round(v)).toLocaleString('en-US');
}

/** Canonical moneyS6(v) · dc.html 689-694 · Native = abs×RATE with ₫B / ₫M / ₫K suffix. */
export function moneyS6(v: number | null | undefined, mode: CurrencyMode): string {
  if (v == null || !Number.isFinite(v)) return '—';
  if (mode === 'native') {
    const n = Math.abs(v) * PIVOT_NATIVE_RATE;
    const s = v < 0 ? MINUS : '';
    if (n >= 1e9) return s + '₫' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return s + '₫' + Math.round(n / 1e6) + 'M';
    return s + '₫' + Math.round(n / 1e3) + 'K';
  }
  return moneyUsd(v);
}

type Detail = { label: string; spend: string; rev: string };

/** Canonical detailFor(row) · dc.html 780-783. */
function detailFor(row: PivotRow, mode: CurrencyMode): Detail[] {
  return DETAIL_WEIGHTS.map((f, i) => ({
    label: DETAIL_WEEKS[i],
    spend: row.spend != null ? moneyS6(Math.round(row.spend * f), mode) : '—',
    rev: row.rev != null ? moneyS6(Math.round(row.rev * f), mode) : '—',
  }));
}

function roiOf(row: PivotRow): number | null {
  return row.net != null && row.spend ? (row.net / row.spend) * 100 : null;
}

function roiStr(roi: number | null): string {
  if (roi == null) return '—';
  return (roi >= 0 ? '+' : MINUS) + Math.abs(roi).toFixed(0) + '%';
}

function signOf(v: number | null): 'pos' | 'neg' | 'none' {
  if (v == null) return 'none';
  return v >= 0 ? 'pos' : 'neg';
}

export function SixColPivot(props: SixColPivotProps) {
  // Canonical setAxis resets openRow · store the axis alongside the id so a switch collapses.
  const [expanded, setExpanded] = useState<{ axis: PivotAxis; id: string } | null>(null);
  const isCid = props.axis === 'cid';
  const mode = props.currencyMode;
  const openId = expanded && expanded.axis === props.axis ? expanded.id : null;
  const toggleRow = (id: string) =>
    setExpanded((cur) => (cur && cur.axis === props.axis && cur.id === id ? null : { axis: props.axis, id }));

  return (
    <div className="ahub-pivot">
      {/* δ.8.4 · canonical 318-325: 5 axis chips + USD|Native toggle are DIRECT siblings in ONE flex
          row (.ahub-pivot-header). No .ahub-pivot-axis-chips wrapper; chips are plain buttons
          (canonical has no role=tablist/tab — orphan role=tab without a tablist parent is invalid ARIA). */}
      <div className="ahub-pivot-header" data-noprint="1">
        {props.axes.map((a) => (
          <button
            key={a}
            type="button"
            className="ahub-axis-chip"
            data-id={a}
            data-active={a === props.axis ? 'true' : 'false'}
            onClick={() => props.onAxisChange(a)}
          >
            theo {AXIS_LABEL[a]}
          </button>
        ))}
        <div className="ahub-pivot-currency-toggle" role="group" aria-label="USD / Native" title={CURRENCY_TITLE}>
          <button
            type="button"
            className="ahub-pivot-currency-btn"
            data-active={mode === 'usd' ? 'true' : 'false'}
            onClick={() => props.onCurrencyModeChange('usd')}
          >
            USD
          </button>
          <button
            type="button"
            className="ahub-pivot-currency-btn"
            data-active={mode === 'native' ? 'true' : 'false'}
            onClick={() => props.onCurrencyModeChange('native')}
          >
            Native
          </button>
        </div>
      </div>

      {isCid && props.cidNaFootnote ? (
        <div className="ahub-pivot-cid-footnote">{props.cidNaFootnote}</div>
      ) : null}

      <div className="ahub-pivot-table-wrap">
        <div className="ahub-pivot-table-scroll">
          <div className="ahub-pivot-table" data-cid={isCid ? 'true' : 'false'}>
            <div className="ahub-pivot-head">
              <div className="ahub-pivot-th">TÊN</div>
              <div className="ahub-pivot-th" data-align="right">CHI</div>
              {isCid ? null : <div className="ahub-pivot-th" data-align="right">THU</div>}
              {isCid ? null : <div className="ahub-pivot-th" data-align="right">NET</div>}
              {isCid ? null : <div className="ahub-pivot-th" data-align="right">{MONEY_LABELS.roi.label}</div>}
              <div className="ahub-pivot-th" data-align="right">Δ SO KỲ TRƯỚC</div>
              {isCid ? null : <div className="ahub-pivot-th">SỨC KHỎE</div>}
              <div className="ahub-pivot-th">MỞ</div>
            </div>

            {props.rows.map((r) => {
              const open = openId === r.id;
              const roi = roiOf(r);
              const deltaGood = isCid ? r.delta < 0 : r.delta >= 0;
              return (
                <div key={r.id} className="ahub-pivot-row-wrap">
                  <div
                    className="ahub-pivot-row"
                    role="button"
                    tabIndex={0}
                    data-id={r.id}
                    data-badge={r.badge ?? 'none'}
                    data-delta-good={deltaGood ? 'true' : 'false'}
                    data-expanded={open ? 'true' : 'false'}
                    onClick={() => toggleRow(r.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleRow(r.id);
                      }
                    }}
                  >
                    <div className="ahub-pivot-name">
                      <span className="ahub-pivot-caret" data-open={open ? 'true' : 'false'}>
                        <MSIcon name="chevron_right" size={16} />
                      </span>
                      {r.name}
                    </div>
                    <div className="ahub-pivot-num">{moneyS6(r.spend, mode)}</div>
                    {isCid ? null : (
                      <div className="ahub-pivot-num">{r.rev != null ? moneyS6(r.rev, mode) : '—'}</div>
                    )}
                    {isCid ? null : (
                      <div className="ahub-pivot-num ahub-pivot-net" data-sign={signOf(r.net)}>
                        {r.net != null ? moneyS6(r.net, mode) : '—'}
                      </div>
                    )}
                    {isCid ? null : (
                      <div className="ahub-pivot-num ahub-pivot-roi" data-sign={signOf(roi)}>
                        {roiStr(roi)}
                      </div>
                    )}
                    <div className="ahub-pivot-num ahub-pivot-delta" data-good={deltaGood ? 'true' : 'false'}>
                      {deltaArrowPrefix(r.delta) + moneyS6(Math.abs(r.delta), mode)}
                    </div>
                    {isCid ? null : (
                      <div className="ahub-pivot-badge-cell">
                        <span className="ahub-pivot-badge" data-badge={r.badge ?? 'none'}>{r.badge ?? '—'}</span>
                      </div>
                    )}
                    <div className="ahub-pivot-open-cell">
                      {r.href ? (
                        <a
                          href={r.href}
                          className="ahub-pivot-open"
                          title="Mở Chi tiết Offer"
                          onClick={(e) => e.stopPropagation()}
                        >
                          Mở <MSIcon name="open_in_new" size={13} />
                        </a>
                      ) : (
                        <span className="ahub-pivot-nohref">—</span>
                      )}
                    </div>
                  </div>
                  {open ? (
                    <div className="ahub-pivot-detail">
                      {detailFor(r, mode).map((d) => (
                        <div key={d.label} className="ahub-pivot-detail-row">
                          <span className="ahub-pivot-detail-label">{d.label}</span>
                          <span className="ahub-pivot-detail-num">chi {d.spend}</span>
                          <span className="ahub-pivot-detail-num">thu {d.rev}</span>
                        </div>
                      ))}
                      <div className="ahub-pivot-detail-footer">{DETAIL_FOOTER}</div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
