// K-ADS-SCANNER-UX-EXTRACT · CP-2 · Domains aggregate view (moved from AdsScannerClient.tsx lines 621-641).
// Behavior-preserve: identical 5-col table.

'use client';

import { emptyRow, tableHead, tableStyle, td, th } from './styles';
import { CopyBtn } from '@/components/copy/CopyBtn';
import { fmtDateDDMMYYYY } from '@/lib/format';
import type { DomainAgg } from './types';

export type DomainsAggViewProps = {
  domainsAgg: DomainAgg[];
  loadingResults: boolean;
  selected: Set<string>;
  onToggle: (v: string) => void;
  onToggleAll: (items: Array<{ id?: string; domain?: string | null; advertiserId?: string }>, v: boolean) => void;
};

export function DomainsAggView({ domainsAgg, loadingResults, selected, onToggle, onToggleAll }: DomainsAggViewProps) {
  return (
    <table className="lp-table" style={tableStyle}>
      <thead>
        <tr style={tableHead}>
          <th style={th}>
            <input
              type="checkbox"
              className="lp-checkbox"
              checked={domainsAgg.length > 0 && selected.size === domainsAgg.length}
              onChange={(e) => onToggleAll(domainsAgg.map((d) => ({ domain: d.domain })), e.target.checked)}
            />
          </th>
          <th style={th}>DOMAIN</th>
          <th style={th}>CREATIVES</th>
          <th style={th}>FIRST</th>
          <th style={th}>LAST</th>
        </tr>
      </thead>
      <tbody>
        {loadingResults && <tr><td colSpan={5} style={emptyRow}>Đang tải...</td></tr>}
        {!loadingResults && domainsAgg.length === 0 && <tr><td colSpan={5} style={emptyRow}>Không có domain.</td></tr>}
        {domainsAgg.map((d) => (
          <tr key={d.domain} style={{ borderBottom: '1px solid var(--border-decorative)' }}>
            <td style={td}><input type="checkbox" className="lp-checkbox" checked={selected.has(d.domain)} onChange={() => onToggle(d.domain)} /></td>
            <td style={td} className="text-sm">{d.domain}<CopyBtn value={d.domain} /></td>
            <td style={{ ...td, textAlign: 'right' }}>{d.creatives}<CopyBtn value={d.creatives} /></td>
            <td style={td} className="text-sm tabular-nums">{fmtDateDDMMYYYY(d.firstShown)}{d.firstShown && <CopyBtn value={fmtDateDDMMYYYY(d.firstShown)} />}</td>
            <td style={td} className="text-sm tabular-nums">{fmtDateDDMMYYYY(d.lastShown)}{d.lastShown && <CopyBtn value={fmtDateDDMMYYYY(d.lastShown)} />}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
