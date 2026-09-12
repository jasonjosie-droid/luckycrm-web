// Scan form panel.
//
// Layout (Q1(d) · 3-col equal grid, mobile stacks):
//   Col 1 · textarea (rows=10 fixed height, internal scroll for overflow).
//   Col 2 · mode-conditional picker (OfferPicker for mode=domain, SpyHubPicker for mode=advertiser).
//   Col 3 · control cluster — sub-sections divided by <div role="separator"
//                             className="border-t border-decorative" /> (G-29 forbids
//                             native <hr>; Divider L3 pending K-DS DS-4 lô A):
//     (a) date range + presets (mode=domain only; muted note for mode=advertiser).
//     (b) AdvancedDrawer (mode=domain only).
//     (c) save/load/delete preset controls.
//     (d) SCAN + STOP buttons.
// Mode labels EN GUARD (H17): "Scan by Ads" and "Scan by Advertiser" literals preserved.

'use client';

import { Icon } from '@/components/shell/icons';
import type { Mode, ScanConfig } from './types';
import { btnDanger, btnPrimary, btnSm, inp, muted, panel, sectionTitle } from './styles';
import { TabBtn } from './primitives';
import { AdvancedDrawer } from './AdvancedDrawer';
import { DateRangeRow } from './DateRangeRow';
import { OfferPicker } from '@/components/pickers/OfferPicker';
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
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
        {/* Col 1 · textarea */}
        <textarea
          value={p.targetsInput}
          onChange={(e) => p.setTargetsInput(e.target.value)}
          rows={10}
          placeholder={isDomain ? 'heygen.com\nexample.com' : 'AR12345678\nAR98765432'}
          className="font-mono overflow-y-auto resize-none"
          style={{ ...inp, width: '100%' }}
        />
        {/* Col 2 · mode-conditional picker */}
        {isDomain
          ? <OfferPicker onAppend={(lines) => p.appendTargets(lines)} />
          : <SpyHubPicker onAppend={(lines) => p.appendTargets(lines)} />}
        {/* Col 3 · control cluster */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
          {isDomain && (
            <DateRangeRow
              startDate={p.startDate} endDate={p.endDate}
              setStartDate={p.setStartDate} setEndDate={p.setEndDate}
            />
          )}
          {!isDomain && (
            <div style={muted}>Advertiser scan luôn lấy toàn bộ.</div>
          )}
          {isDomain && (
            <>
              <div role="separator" className="border-t border-decorative" />
              <AdvancedDrawer
                format={p.format} setFormat={p.setFormat}
                limit={p.limit} setLimit={p.setLimit}
                country={p.country} setCountry={p.setCountry}
              />
            </>
          )}
          <div role="separator" className="border-t border-decorative" />
          <div style={{ display: 'flex', gap: 'var(--sp-2)', flexWrap: 'wrap' }}>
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
          </div>
          <div role="separator" className="border-t border-decorative" />
          <div style={{ display: 'flex', gap: 'var(--sp-3)', alignItems: 'center' }}>
            <button type="button" onClick={p.onScan} disabled={p.scanning || !p.targetsInput.trim()} style={{ ...btnPrimary, flex: 1 }}>SCAN</button>
            {p.scanning && (
              <button type="button" onClick={p.onCancel} style={{ ...btnDanger, display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
                <Icon name="stop" size={14} /> STOP
              </button>
            )}
          </div>
          {p.scanning && <span style={muted}>Đang chạy…</span>}
        </div>
      </div>
    </div>
  );
}
