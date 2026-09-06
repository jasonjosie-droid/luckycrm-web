// K-ADS-SCANNER-UX-EXTRACT · CP-2 · advertiser filter chip row (moved from AdsScannerClient.tsx lines 520-528).
// Behavior-preserve: identical All + top-20 advertiser chips.

'use client';

import { chip, chipActive, muted } from './styles';

export type AdvertiserChipRowProps = {
  advertiserFilter: string;
  setAdvertiserFilter: (v: string) => void;
  advertiserChips: Array<[string, string | null | undefined]>;
};

export function AdvertiserChipRow({ advertiserFilter, setAdvertiserFilter, advertiserChips }: AdvertiserChipRowProps) {
  if (advertiserChips.length === 0) return null;
  return (
    <div style={{ display: 'flex', gap: 'var(--sp-2)', flexWrap: 'wrap', marginBottom: 'var(--sp-3)' }}>
      <span style={muted}>Advertiser filter:</span>
      <button
        type="button"
        onClick={() => setAdvertiserFilter('')}
        style={advertiserFilter === '' ? chipActive : chip}
      >All</button>
      {advertiserChips.map(([id, name]) => (
        <button
          key={id}
          type="button"
          onClick={() => setAdvertiserFilter(advertiserFilter === id ? '' : id)}
          style={advertiserFilter === id ? chipActive : chip}
        >
          {name}
        </button>
      ))}
    </div>
  );
}
