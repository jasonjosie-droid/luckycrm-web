// K-ADS-SCANNER-UX-EXTRACT · CP-2 · filter + toolbar row (moved from AdsScannerClient.tsx lines 495-518).
// Behavior-preserve: identical filter select + search + action buttons + export triple.

'use client';

import Link from 'next/link';
import { Icon } from '@/components/shell/icons';
import { btn, btnDanger, btnDisabled, btnPrimary, btnSm, inp, muted } from './styles';
import type { View } from './types';

export type FilterToolbarProps = {
  view: View;
  filterFormat: string; setFilterFormat: (v: string) => void;
  searchFilter: string; setSearchFilter: (v: string) => void;
  selectedSize: number;
  selectedDomainsForCampaign: string[];
  selectedDomainsForTrafficCount: number;
  onSendToTraffic: () => void;
  bulkCampaignHref: string;
  createProjectHref: string;
  onSendDomains: () => void;
  onSendAdvertisers: () => void;
  onExportCsv: () => void;
  onExportJson: () => void;
  onExportXlsx: () => void;
  onDeleteSelected: () => void;
  exportCount: number;
  exportLabelSuffix: string;
};

export function FilterToolbar(p: FilterToolbarProps) {
  // K-TRAFFIC-V2-INTAKE-β · unified Traffic Analysis button. Hidden when count === 0
  // (Master 4 amendment #4). Shown on all three views (ads/domains/advertisers);
  // advertiser-view aggregation lives in AdsScannerClient selectedDomainsForTraffic.
  const trafficBtn = p.selectedDomainsForTrafficCount > 0 ? (
    <button
      type="button"
      onClick={p.onSendToTraffic}
      style={{ ...btnPrimary, display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}
    >
      <Icon name="trending_up" size={13} /> Gửi {p.selectedDomainsForTrafficCount} domain vào Traffic Analysis
    </button>
  ) : null;
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-3)', alignItems: 'center', marginBottom: 'var(--sp-4)' }}>
      <select value={p.filterFormat} onChange={(e) => p.setFilterFormat(e.target.value)} style={inp}>
        <option value="all">Mọi format</option>
        <option value="text">TEXT</option>
        <option value="image">IMAGE</option>
        <option value="video">VIDEO</option>
      </select>
      <input
        value={p.searchFilter}
        onChange={(e) => p.setSearchFilter(e.target.value)}
        placeholder="Tìm domain/advertiser..."
        style={{ ...inp, flex: 1, minWidth: 200 }}
      />
      <span style={{ flex: 1 }} />
      {(p.view === 'ads' || p.view === 'domains') && (
        <>
          <button type="button" onClick={p.onSendDomains} disabled={!p.selectedSize} style={{ ...btn, display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
            <Icon name="push_pin" size={13} /> SpyHub ({p.selectedSize})
          </button>
          {trafficBtn}
          <Link href={p.bulkCampaignHref} style={{ ...(p.selectedDomainsForCampaign.length ? btnPrimary : btnDisabled), display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
            <Icon name="rocket_launch" size={13} /> Bulk Campaign
          </Link>
          <Link href={p.createProjectHref} style={{ ...(p.selectedDomainsForCampaign.length ? btnPrimary : btnDisabled), display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
            <Icon name="add_circle" size={13} /> Tạo dự án
          </Link>
        </>
      )}
      {p.view === 'advertisers' && (
        <>
          <button type="button" onClick={p.onSendAdvertisers} disabled={!p.selectedSize} style={{ ...btnPrimary, display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
            <Icon name="push_pin" size={13} /> Gửi {p.selectedSize} advertiser sang SpyHub
          </button>
          {trafficBtn}
        </>
      )}
      <span style={muted} title="Ext parity: nếu tick > 0 → chỉ export selected; nếu 0 tick → export tất cả current view">
        Export ({p.exportLabelSuffix}):
      </span>
      <button type="button" onClick={p.onExportCsv} disabled={p.exportCount === 0} style={btnSm}>CSV</button>
      <button type="button" onClick={p.onExportJson} disabled={p.exportCount === 0} style={btnSm}>JSON</button>
      <button type="button" onClick={p.onExportXlsx} disabled={p.exportCount === 0} style={btnSm}>XLSX</button>
      <button type="button" onClick={p.onDeleteSelected} disabled={!p.selectedSize} style={btnDanger}>Xoá đã chọn</button>
    </div>
  );
}
