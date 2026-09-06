// K-ADS-SCANNER-UX-EXTRACT · CP-3 · DateRange row (mode=domain only).
// K1 anchor: reuses `.lp-input w-full type="date"` pattern from TopupFormModal (K3a-v2 · D125f).
// Defaults: Đến ngày = today, Từ ngày = today − 7 (container computes on mount).
// H16 UNMOUNT: conditionally rendered by ScanForm only when mode='domain'.
// L4 a11y: preset row has role=group + aria-label + aria-pressed per button.

'use client';

import { btn, inp, muted } from './styles';
import { Field } from './primitives';

const PRESETS: Array<{ id: string; label: string; daysBack: number }> = [
  { id: 'today', label: 'Hôm nay', daysBack: 0 },
  { id: '7',    label: '7 ngày',   daysBack: 7 },
  { id: '30',   label: '30 ngày',  daysBack: 30 },
  { id: '90',   label: '90 ngày',  daysBack: 90 },
];

function isoToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function isoDaysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function activePresetId(startDate: string, endDate: string): string | null {
  const today = isoToday();
  if (endDate !== today) return null;
  for (const p of PRESETS) {
    if (startDate === isoDaysAgo(p.daysBack)) return p.id;
  }
  return null;
}

export type DateRangeRowProps = {
  startDate: string;
  endDate: string;
  setStartDate: (v: string) => void;
  setEndDate: (v: string) => void;
};

export function DateRangeRow({ startDate, endDate, setStartDate, setEndDate }: DateRangeRowProps) {
  const activeId = activePresetId(startDate, endDate);
  function applyPreset(daysBack: number) {
    setEndDate(isoToday());
    setStartDate(isoDaysAgo(daysBack));
  }
  return (
    <div style={{ marginTop: 'var(--sp-3)' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 'var(--sp-3)' }}>
        <Field label="Từ ngày">
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="lp-input w-full" style={inp} />
        </Field>
        <Field label="Đến ngày">
          <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="lp-input w-full" style={inp} />
        </Field>
      </div>
      <div
        role="group"
        aria-label="Chọn nhanh khoảng ngày"
        style={{ display: 'flex', gap: 'var(--sp-2)', marginTop: 'var(--sp-2b)', flexWrap: 'wrap', alignItems: 'center' }}
      >
        <span style={muted}>Nhanh:</span>
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => applyPreset(p.daysBack)}
            aria-pressed={activeId === p.id}
            style={{
              ...btn,
              padding: 'var(--sp-1) var(--sp-3)',
              fontSize: 11,
              background: activeId === p.id ? 'var(--action-primary-bg)' : 'var(--surface-panel)',
              color: activeId === p.id ? 'var(--action-primary-fg)' : 'var(--text-primary)',
              border: activeId === p.id ? '1px solid var(--action-primary-bg)' : '1px solid var(--border-decorative)',
              fontWeight: activeId === p.id ? 700 : 500,
            }}
          >
            {p.label}
          </button>
        ))}
      </div>
    </div>
  );
}

// Export helpers for container to compute initial defaults.
export { isoToday as adsScannerToday, isoDaysAgo as adsScannerDaysAgo };
