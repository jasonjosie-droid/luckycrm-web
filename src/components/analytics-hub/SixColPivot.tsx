'use client';

// K-MONEY-GRAIN kỳ 4 · δ · Analytics Hub v8 · S6 Ranking pivot (Patch H + J)
// Default 8-col · by-CID axis collapses to 4-col · Native/USD toggle at S6 header only.

import { useState, useCallback } from 'react';
import type { AhubVariant } from './AnalyticsHubShell';
import { MONEY_LABELS } from '@/lib/field-registry';

export type PivotAxis = 'offer' | 'cid' | 'gateway' | 'refLink' | 'month' | 'category';
export type CurrencyMode = 'native' | 'usd';

export type PivotRow = {
  id: string;
  name: string;
  spendLabel?: string;      // 8-col only
  revenueLabel?: string;    // 8-col only
  netLabel?: string;        // both variants
  roiLabel?: string;        // 8-col only
  deltaLabel: string;
  badgeSeverity?: 'info' | 'warn' | 'crit';
  actionHref?: string;
};

export type SixColPivotProps = {
  variant: AhubVariant;
  axis: PivotAxis;
  onAxisChange(axis: PivotAxis): void;
  currencyMode: CurrencyMode;
  onCurrencyModeChange(mode: CurrencyMode): void;
  rows: PivotRow[];
  cidNaFootnote?: string;   // Q1 verdict a · "CID N/A dùng Offer-level"
};

const AXIS_LABEL: Record<PivotAxis, string> = {
  offer: 'Offer',
  cid: 'CID',
  gateway: 'Gateway',
  refLink: 'RefLink',
  month: 'Tháng',
  category: 'Danh mục',
};

const AXES: PivotAxis[] = ['offer', 'cid', 'gateway', 'refLink', 'month', 'category'];

export function SixColPivot(props: SixColPivotProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const toggle = useCallback(
    (id: string) => setExpandedId((cur) => (cur === id ? null : id)),
    [],
  );
  const isCid = props.axis === 'cid';
  return (
    <div className="ahub-pivot">
      <div className="ahub-pivot-header">
        <div className="ahub-pivot-axis-chips" role="tablist" aria-label="Lát cắt">
          {AXES.map((a) => (
            <button
              key={a}
              type="button"
              role="tab"
              className="ahub-pivot-chip"
              data-active={a === props.axis ? 'true' : 'false'}
              data-selected={a === props.axis ? 'true' : 'false'}
              aria-selected={a === props.axis}
              onClick={() => props.onAxisChange(a)}
            >
              {AXIS_LABEL[a]}
            </button>
          ))}
        </div>
        <div className="ahub-pivot-currency">
          <span className="ahub-pivot-currency-label">Đơn vị</span>
          <div className="ahub-pivot-currency-toggle" role="group" aria-label="Native / USD">
            <button
              type="button"
              className="ahub-pivot-currency-btn"
              data-active={props.currencyMode === 'native' ? 'true' : 'false'}
              onClick={() => props.onCurrencyModeChange('native')}
            >
              Native
            </button>
            <button
              type="button"
              className="ahub-pivot-currency-btn"
              data-active={props.currencyMode === 'usd' ? 'true' : 'false'}
              onClick={() => props.onCurrencyModeChange('usd')}
            >
              USD
            </button>
          </div>
          <span className="ahub-pivot-currency-tip" role="note">
            Chỉ ảnh hưởng bảng dưới đây. Hero và tổng luôn USD.
          </span>
        </div>
      </div>
      <table className="ahub-pivot-table" data-cid={isCid ? 'true' : 'false'}>
        <thead>
          <tr>
            <th scope="col">Tên</th>
            {isCid ? (
              <>
                <th scope="col">Chi</th>
                <th scope="col">Δ</th>
                <th scope="col">Mở</th>
              </>
            ) : (
              <>
                <th scope="col">Chi</th>
                <th scope="col">Thu</th>
                <th scope="col">Net</th>
                <th scope="col">{MONEY_LABELS.roi.label}</th>
                <th scope="col">Δ</th>
                <th scope="col">Badge</th>
                <th scope="col">Mở</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {props.rows.map((r) => (
            <tr key={r.id} data-expanded={expandedId === r.id ? 'true' : 'false'}>
              <td className="ahub-pivot-name">
                <button type="button" className="ahub-pivot-row-toggle" onClick={() => toggle(r.id)}>
                  {r.name}
                </button>
              </td>
              {isCid ? (
                <>
                  <td>{r.spendLabel ?? '—'}</td>
                  <td>{r.deltaLabel}</td>
                  <td>
                    {r.actionHref ? (
                      <a href={r.actionHref} className="ahub-pivot-open">→</a>
                    ) : (
                      '—'
                    )}
                  </td>
                </>
              ) : (
                <>
                  <td>{r.spendLabel ?? '—'}</td>
                  <td>{r.revenueLabel ?? '—'}</td>
                  <td>{r.netLabel ?? '—'}</td>
                  <td>{r.roiLabel ?? '—'}</td>
                  <td>{r.deltaLabel}</td>
                  <td>
                    {r.badgeSeverity ? (
                      <span className="ahub-pivot-badge" data-severity={r.badgeSeverity} />
                    ) : (
                      '—'
                    )}
                  </td>
                  <td>
                    {r.actionHref ? (
                      <a href={r.actionHref} className="ahub-pivot-open">→</a>
                    ) : (
                      '—'
                    )}
                  </td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {isCid && props.cidNaFootnote ? (
        <p className="ahub-pivot-footnote">{props.cidNaFootnote}</p>
      ) : null}
    </div>
  );
}
