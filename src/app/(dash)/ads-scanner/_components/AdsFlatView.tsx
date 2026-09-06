// Ads flat view table.
// Advertiser mode: 10 cols (checkbox · DOMAIN · TRAFFIC · PREVIEW · ADVERTISER ·
//   dates ×2 · NGÀY · open). CREATIVE ID + FORMAT hidden in this mode (A6) —
//   still persisted + exported unchanged.
// Domain mode: 10 cols (checkbox · PREVIEW · DOMAIN · ADVERTISER · CREATIVE ID ·
//   FORMAT · dates ×2 · NGÀY · open).
// PreviewCell imported from src/components/preview/AdPreviewCell.tsx.

'use client';

import { Icon } from '@/components/shell/icons';
import { PreviewCell } from '@/components/preview/AdPreviewCell';
import { CopyBtn } from '@/components/copy/CopyBtn';
import { btnSm, emptyRow, inp, tableHead, tableStyle, td, th } from './styles';
import { CreativeIdCell, FormatBadge, OpenCreativeBtn } from './primitives';
import { formatTraffic, matchTrafficFilter } from './helpers';
import { fmtDateDDMMYYYY } from '@/lib/format';
import type { AdCreative, Mode, TrafficFilter } from './types';

export type AdsFlatViewProps = {
  mode: Mode;
  ads: AdCreative[];
  loadingResults: boolean;
  selected: Set<string>;
  onToggle: (id: string) => void;
  onToggleAll: (items: Array<{ id?: string; domain?: string | null; advertiserId?: string }>, v: boolean) => void;
  sortDir: 'asc' | 'desc';
  setSortDir: (d: 'asc' | 'desc') => void;
  trafficFilter: TrafficFilter;
  setTrafficFilter: (v: TrafficFilter) => void;
  onExtractAllDomains: () => void;
  onBulkExtractTraffic: () => void;
};

export function AdsFlatView(p: AdsFlatViewProps) {
  const isAdvertiser = p.mode === 'advertiser';
  const visibleAds = p.trafficFilter === '' ? p.ads : p.ads.filter((a) => matchTrafficFilter(a.monthlyVisits, p.trafficFilter));
  const colspan = 10;
  const lsSortIcon = p.sortDir === 'desc' ? '↓' : '↑';

  return (
    <table className="lp-table" style={tableStyle}>
      <thead>
        <tr style={tableHead}>
          <th style={th}>
            <input
              type="checkbox"
              className="lp-checkbox"
              checked={visibleAds.length > 0 && p.selected.size === visibleAds.length}
              onChange={(e) => p.onToggleAll(visibleAds, e.target.checked)}
            />
          </th>
          {isAdvertiser && (
            /* β5 · drop `title` on Extract all button (label already legible).
             * β6 · stack DOMAIN + Extract all vertically so the label reads
             * cleanly and the action isn't crowded off the row on narrow widths. */
            <th style={th}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-1)', alignItems: 'flex-start' }}>
                <span>DOMAIN</span>
                <button
                  type="button"
                  onClick={p.onExtractAllDomains}
                  disabled={!p.ads.length}
                  style={{ ...btnSm, padding: 'var(--sp-1) var(--sp-2b)', fontSize: 10, display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-1)' }}
                >
                  <Icon name="bolt" size={11} /> Extract all
                </button>
              </div>
            </th>
          )}
          {isAdvertiser && (
            /* β7 · rename `TRAFFIC/MO` → `TRAFFIC` (parity with LuckyAds Ext label).
             * β8 · stack TRAFFIC + (select + bulk-enrich button) so the header
             *      cell fits the same vertical rhythm as DOMAIN.
             * β5 · drop `title` on the bulk-enrich button. Select's title kept
             *      — it labels the numeric range picker (not a button). */
            <th style={{ ...th, textAlign: 'center' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-1)', alignItems: 'center' }}>
                <span>TRAFFIC</span>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-1)' }}>
                  <select
                    value={p.trafficFilter}
                    onChange={(e) => p.setTrafficFilter(e.target.value as TrafficFilter)}
                    style={{ ...inp, padding: 'var(--sp-0) var(--sp-2)', fontSize: 10 }}
                    title="Lọc theo Traffic/mo"
                  >
                    <option value="">Tất cả</option>
                    <option value="1m">≥ 1M/mo</option>
                    <option value="100k">≥ 100K/mo</option>
                    <option value="10k">≥ 10K/mo</option>
                    <option value="lt10k">&lt; 10K/mo</option>
                    <option value="none">Chưa có dữ liệu</option>
                  </select>
                  <button
                    type="button"
                    onClick={p.onBulkExtractTraffic}
                    disabled={!p.ads.length}
                    style={{ ...btnSm, padding: 'var(--sp-1) var(--sp-2)', fontSize: 10 }}
                  >
                    <Icon name="bolt" size={11} />
                  </button>
                </div>
              </div>
            </th>
          )}
          <th style={th}>PREVIEW</th>
          {!isAdvertiser && <th style={th}>DOMAIN</th>}
          <th style={th}>ADVERTISER</th>
          {!isAdvertiser && <th style={{ ...th, textAlign: 'center' }}>CREATIVE ID</th>}
          {!isAdvertiser && <th style={{ ...th, textAlign: 'center' }}>FORMAT</th>}
          <th style={{ ...th, textAlign: 'center' }}>HIỂN THỊ LẦN ĐẦU</th>
          <th
            aria-sort={p.sortDir === 'asc' ? 'ascending' : 'descending'}
            style={{ ...th, textAlign: 'center', userSelect: 'none' }}
          >
            <button
              type="button"
              onClick={() => p.setSortDir(p.sortDir === 'desc' ? 'asc' : 'desc')}
              title="Click để đảo chiều sort theo Last shown"
              style={{ border: 0, background: 'transparent', padding: 'var(--sp-0)', cursor: 'pointer', color: 'inherit', font: 'inherit', display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}
              className="focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              HIỂN THỊ GẦN NHẤT <span style={{ opacity: 0.6, fontSize: 11 }}>{lsSortIcon}</span>
            </button>
          </th>
          <th style={{ ...th, textAlign: 'center' }}>NGÀY</th>
          <th style={{ ...th, textAlign: 'center' }}></th>
        </tr>
      </thead>
      <tbody>
        {p.loadingResults && <tr><td colSpan={colspan} style={emptyRow}>Đang tải...</td></tr>}
        {!p.loadingResults && visibleAds.length === 0 && <tr><td colSpan={colspan} style={emptyRow}>Không có creative match filter.</td></tr>}
        {visibleAds.map((a) => (
          <tr key={a.id} style={{ borderBottom: '1px solid var(--border-decorative)' }}>
            <td style={td}>
              <input type="checkbox" className="lp-checkbox" checked={p.selected.has(a.id)} onChange={() => p.onToggle(a.id)} />
            </td>
            {isAdvertiser && <td style={td} className="text-sm">{a.domain || '—'}<CopyBtn value={a.domain} /></td>}
            {isAdvertiser && <td style={{ ...td, textAlign: 'center' }} className="text-sm">{formatTraffic(a.monthlyVisits)}<CopyBtn value={a.monthlyVisits} /></td>}
            <td style={td}><PreviewCell url={a.imageUrl} isOwner={a.isOwner} advertiser={a.advertiserName} /></td>
            {!isAdvertiser && <td style={td} className="text-sm">{a.domain || '—'}<CopyBtn value={a.domain} /></td>}
            <td style={td}>{a.advertiserName || '—'}<CopyBtn value={a.advertiserName} /></td>
            {!isAdvertiser && <td style={{ ...td, textAlign: 'center' }}><CreativeIdCell id={a.creativeId} firstShown={a.firstShown} /></td>}
            {!isAdvertiser && <td style={{ ...td, textAlign: 'center' }}><FormatBadge f={a.format} /></td>}
            <td style={{ ...td, textAlign: 'center' }} className="text-sm tabular-nums">{fmtDateDDMMYYYY(a.firstShown)}{a.firstShown && <CopyBtn value={fmtDateDDMMYYYY(a.firstShown)} />}</td>
            <td style={{ ...td, textAlign: 'center' }} className="text-sm tabular-nums">{fmtDateDDMMYYYY(a.lastShown)}{a.lastShown && <CopyBtn value={fmtDateDDMMYYYY(a.lastShown)} />}</td>
            <td style={{ ...td, textAlign: 'center' }}>{a.daysRunning ?? '—'}<CopyBtn value={a.daysRunning} /></td>
            <td style={{ ...td, textAlign: 'center' }}>
              <OpenCreativeBtn advertiserId={a.advertiserId} creativeId={a.creativeId} imageUrl={a.imageUrl} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
