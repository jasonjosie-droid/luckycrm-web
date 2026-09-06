// K-ADS-SCANNER-UX-EXTRACT · CP-4 · D360 view tab row · per-mode tab set.
//
// mode='domain'     → tabs [advertisers, sessions] · default view='advertisers'
// mode='advertiser' → tabs [ads, domains, sessions] · default view='ads'
//
// Sessions tab always available at both modes.

'use client';

import { TabBtn } from './primitives';
import type { Mode, View } from './types';

export type ViewTabRowProps = {
  mode: Mode;
  view: View;
  setView: (v: View) => void;
};

const TAB_LABEL: Record<View, string> = {
  ads: 'Ads',
  domains: 'Domains',
  advertisers: 'Advertisers',
  sessions: 'Scan history',
};

export function viewsForMode(mode: Mode): View[] {
  return mode === 'domain' ? ['advertisers', 'sessions'] : ['ads', 'domains', 'sessions'];
}

export function defaultViewForMode(mode: Mode): View {
  return mode === 'domain' ? 'advertisers' : 'ads';
}

export function ViewTabRow({ mode, view, setView }: ViewTabRowProps) {
  const tabs = viewsForMode(mode);
  return (
    <div
      role="tablist"
      aria-label="Kết quả scan"
      style={{ display: 'flex', gap: 'var(--sp-2)', borderBottom: '1px solid var(--border-decorative)', marginBottom: 'var(--sp-4)' }}
    >
      {tabs.map((v) => (
        <TabBtn key={v} active={view === v} onClick={() => setView(v)}>{TAB_LABEL[v]}</TabBtn>
      ))}
    </div>
  );
}
