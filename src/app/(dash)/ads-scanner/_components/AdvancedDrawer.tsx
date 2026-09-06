// K-ADS-SCANNER-UX-EXTRACT · CP-3 · Advanced settings drawer for mode=domain.
// Collapsed by default. Hardcoded sensible defaults on the form (Format=TEXT · Giới hạn=Tất cả ·
// Country=Mọi quốc gia). User expands only if they need to override.
//
// H16 UNMOUNT: this component is conditionally RENDERED only when mode='domain'.
// KHÔNG display:none, KHÔNG disabled — the outer <ScanForm> gates the render.

'use client';

import { useState } from 'react';
import { Icon } from '@/components/shell/icons';
import { COUNTRIES, FORMATS, LIMITS } from './types';
import { btn, inp } from './styles';
import { Field } from './primitives';

export type AdvancedDrawerProps = {
  format: string;
  setFormat: (v: string) => void;
  limit: string;
  setLimit: (v: string) => void;
  country: string;
  setCountry: (v: string) => void;
  defaultOpen?: boolean;
};

export function AdvancedDrawer({ format, setFormat, limit, setLimit, country, setCountry, defaultOpen = false }: AdvancedDrawerProps) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div style={{ marginTop: 'var(--sp-3)' }}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        data-expanded={open}
        aria-controls="ads-scanner-advanced-panel"
        data-testid="ads-scanner-advanced-toggle"
        style={{ ...btn, display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)', fontSize: 12 }}
      >
        <Icon name="filter_list" size={13} /> Tuỳ chỉnh nâng cao
        <Icon name={open ? 'expand_less' : 'expand_more'} size={14} />
      </button>
      {open && (
        <div
          id="ads-scanner-advanced-panel"
          style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 'var(--sp-3)', marginTop: 'var(--sp-3)' }}
        >
          <Field label="Format">
            <select value={format} onChange={(e) => setFormat(e.target.value)} style={inp}>
              {FORMATS.map((f) => <option key={f}>{f}</option>)}
            </select>
          </Field>
          <Field label="Giới hạn">
            <select value={limit} onChange={(e) => setLimit(e.target.value)} style={inp}>
              {LIMITS.map((l) => <option key={l.v} value={l.v}>{l.l}</option>)}
            </select>
          </Field>
          <Field label="Country">
            <select value={country} onChange={(e) => setCountry(e.target.value)} style={inp}>
              {COUNTRIES.map((c) => <option key={c.v} value={c.v}>{c.l}</option>)}
            </select>
          </Field>
        </div>
      )}
    </div>
  );
}
