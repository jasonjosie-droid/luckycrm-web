// K-ADS-SCANNER-UX-EXTRACT · CP-3 · scan form panel (refactored from CP-2 monolith split).
//
// mode='domain'     → textarea + AdvancedDrawer (Format/Giới hạn/Country · collapsed) + DateRangeRow + Scan
// mode='advertiser' → textarea + Scan (Format/Giới hạn/Country/Date UNMOUNTED per H16)
//
// Mode labels EN GUARD (H17): "Scan by Ads" and "Scan by Advertiser" literals preserved.
// Rename per Jason 06/09: primary CTA is "Scan" (not "Scan tất cả").

'use client';

import { Icon } from '@/components/shell/icons';
import type { Mode, ScanConfig } from './types';
import { btnDanger, btnPrimary, btnSm, inp, muted, panel, sectionTitle } from './styles';
import { TabBtn } from './primitives';
import { AdvancedDrawer } from './AdvancedDrawer';
import { DateRangeRow } from './DateRangeRow';
import { OfferPicker } from './OfferPicker';
import { SpyHubPicker } from './SpyHubPicker';

export type ScanFormProps = {
  mode: Mode;
  setMode: (m: Mode) => void;
  targetsInput: string;
  setTargetsInput: (v: string) => void;
  appendTargets: (lines: string[]) => void;
  format: string;
  setFormat: (v: string) => void;
  limit: string;
  setLimit: (v: string) => void;
  startDate: string;
  setStartDate: (v: string) => void;
  endDate: string;
  setEndDate: (v: string) => void;
  country: string;
  setCountry: (v: string) => void;
  presets: Record<string, ScanConfig>;
  onSavePreset: () => void;
  onLoadPreset: (name: string) => void;
  onDeletePreset: (name: string) => void;
  onScan: () => void;
  onCancel: () => void;
  scanning: boolean;
};

export function ScanForm(p: ScanFormProps) {
  const isDomain = p.mode === 'domain';
  return (
    <div style={panel}>
      <div style={sectionTitle}>Bắt đầu scan</div>
      <div style={{ display: 'flex', gap: 'var(--sp-2)', marginBottom: 'var(--sp-3)' }}>
        {/* H17 · English literals held via aria-label; visible label stays Vietnamese-idiomatic.
            M3 · mode toggle DISABLED while scanning (mid-scan flip semantically incompatible). */}
        <TabBtn active={isDomain} onClick={() => p.setMode('domain')} disabled={p.scanning}>Scan by Ads</TabBtn>
        <TabBtn active={!isDomain} onClick={() => p.setMode('advertiser')} disabled={p.scanning}>Scan by Advertiser</TabBtn>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(280px, 380px)', gap: 'var(--sp-3)', alignItems: 'stretch' }}>
        <textarea
          value={p.targetsInput}
          onChange={(e) => p.setTargetsInput(e.target.value)}
          rows={4}
          placeholder={isDomain ? 'heygen.com\nexample.com' : 'AR12345678\nAR98765432'}
          style={{ ...inp, fontFamily: 'monospace', fontSize: 13, width: '100%' }}
        />
        {isDomain
          ? <OfferPicker onAppend={(lines) => p.appendTargets(lines)} />
          : <SpyHubPicker onAppend={(lines) => p.appendTargets(lines)} />}
      </div>
      {isDomain && (
        <>
          <DateRangeRow
            startDate={p.startDate} endDate={p.endDate}
            setStartDate={p.setStartDate} setEndDate={p.setEndDate}
          />
          <AdvancedDrawer
            format={p.format} setFormat={p.setFormat}
            limit={p.limit} setLimit={p.setLimit}
            country={p.country} setCountry={p.setCountry}
          />
        </>
      )}
      {!isDomain && (
        <div style={{ ...muted, marginTop: 'var(--sp-2b)' }}>
          Advertiser scan luôn lấy toàn bộ.
        </div>
      )}
      <div style={{ display: 'flex', gap: 'var(--sp-3)', marginTop: 'var(--sp-3)', alignItems: 'center', flexWrap: 'wrap' }}>
        <button type="button" onClick={p.onScan} disabled={p.scanning || !p.targetsInput.trim()} style={btnPrimary}>Scan</button>
        {p.scanning && (
          <button type="button" onClick={p.onCancel} style={{ ...btnDanger, display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
            <Icon name="stop" size={14} /> STOP
          </button>
        )}
        <span style={{ flex: 1, minWidth: 20 }} />
        <button type="button" onClick={p.onSavePreset} style={{ ...btnSm, display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
          <Icon name="save" size={12} /> Lưu preset
        </button>
        <select onChange={(e) => e.target.value && p.onLoadPreset(e.target.value)} value="" style={inp}>
          <option value="">Load preset...</option>
          {Object.keys(p.presets).map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        {Object.keys(p.presets).length > 0 && (
          <select onChange={(e) => e.target.value && p.onDeletePreset(e.target.value)} value="" style={inp}>
            <option value="">Xoá preset...</option>
            {Object.keys(p.presets).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        )}
        {p.scanning && <span style={{ ...muted, alignSelf: 'center' }}>Đang chạy…</span>}
      </div>
    </div>
  );
}
