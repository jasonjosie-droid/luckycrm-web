// K-ADS-SCANNER-UX-EXTRACT · CP-2 · conditional detail inputs per statusMode (lines 464-493).
// Behavior-preserve: identical inputs for active/new/winner/vip modes.

'use client';

import { Icon } from '@/components/shell/icons';
import { inp } from './styles';
import type { StatusMode } from './types';

export type StatusModeDetailProps = {
  statusMode: StatusMode;
  activeDays: string; setActiveDays: (v: string) => void;
  winnerDays: string; setWinnerDays: (v: string) => void;
  vipAds: string; setVipAds: (v: string) => void;
  vipDays: string; setVipDays: (v: string) => void;
};

// CP-3 · dropped `new` branch + `newDays`/`setNewDays` props (Mới Nhú chip removed).
export function StatusModeDetail(p: StatusModeDetailProps) {
  return (
    <>
      {p.statusMode === 'active' && (
        <div style={{ display: 'flex', gap: 'var(--sp-3)', marginBottom: 'var(--sp-3)' }}>
          <label style={{ fontSize: 12, fontWeight: 600, alignSelf: 'center' }}>Last shown ≤ ngày:</label>
          <input value={p.activeDays} onChange={(e) => p.setActiveDays(e.target.value)} type="number" min={1} style={{ ...inp, width: 100 }} />
        </div>
      )}
      {p.statusMode === 'winner' && (
        <div style={{ display: 'flex', gap: 'var(--sp-3)', marginBottom: 'var(--sp-3)' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)', fontSize: 12, fontWeight: 600, alignSelf: 'center' }}>
            <Icon name="rocket_launch" size={12} /> Days running ≥:
          </label>
          <input value={p.winnerDays} onChange={(e) => p.setWinnerDays(e.target.value)} type="number" min={1} style={{ ...inp, width: 100 }} />
        </div>
      )}
      {p.statusMode === 'vip' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--sp-3)', marginBottom: 'var(--sp-3)' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)', fontSize: 12, fontWeight: 600 }}>
              <Icon name="star" size={12} /> Số creative ≥
            </span>
            <input value={p.vipAds} onChange={(e) => p.setVipAds(e.target.value)} type="number" min={1} style={inp} />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)', fontSize: 12, fontWeight: 600 }}>
              <Icon name="star" size={12} /> Last shown ≤ ngày
            </span>
            <input value={p.vipDays} onChange={(e) => p.setVipDays(e.target.value)} type="number" min={1} style={inp} />
          </label>
        </div>
      )}
    </>
  );
}
