// D367 · Always-visible Filters panel binding Winner + VIP thresholds.
//
// Replaces the pre-HF-β chip-context-sensitive StatusModeDetail. The four
// thresholds ported from LuckyAds Extension DEFAULT_SETTINGS (see
// `src/lib/detectors/owner.ts :: DEFAULT_THRESHOLDS`) are now user-
// configurable columns so users don't need to select a chip to see the levers.
//
// OUTBOUND (O1 per PLAN §3.5) — reusable Winner+VIP threshold panel for any
// future scan-tool clone in LKCRM. Props are shape-only; no ads-scanner-
// specific coupling.

'use client';

import { Field } from './primitives';
import { panel, inp } from './styles';

export type AdsScannerFiltersProps = {
  winnerDays: string;
  vipAds: string;
  vipDays: string;
  vipMinActiveAdvertisers: string;
  onWinnerDaysChange: (v: string) => void;
  onVipAdsChange: (v: string) => void;
  onVipDaysChange: (v: string) => void;
  onVipMinActiveAdvertisersChange: (v: string) => void;
};

export function AdsScannerFilters(p: AdsScannerFiltersProps) {
  return (
    <section style={{ ...panel, marginBottom: 'var(--sp-3)' }}>
      <h3 style={{ fontSize: 13, fontWeight: 600, marginTop: 0, marginBottom: 'var(--sp-3)', color: 'var(--text-primary)' }}>
        Filters
      </h3>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 'var(--sp-3)' }}>
        <Field label="Winner: ngày hoạt động ≥">
          <input
            type="number"
            min={1}
            style={inp}
            value={p.winnerDays}
            onChange={(e) => p.onWinnerDaysChange(e.target.value)}
          />
        </Field>
        <Field label="VIP: số creative ≥">
          <input
            type="number"
            min={1}
            style={inp}
            value={p.vipAds}
            onChange={(e) => p.onVipAdsChange(e.target.value)}
          />
        </Field>
        <Field label="VIP: số ngày ≥">
          <input
            type="number"
            min={1}
            style={inp}
            value={p.vipDays}
            onChange={(e) => p.onVipDaysChange(e.target.value)}
          />
        </Field>
        <Field label="VIP: min adv khác còn chạy">
          <input
            type="number"
            min={0}
            style={inp}
            value={p.vipMinActiveAdvertisers}
            onChange={(e) => p.onVipMinActiveAdvertisersChange(e.target.value)}
          />
        </Field>
      </div>
    </section>
  );
}
