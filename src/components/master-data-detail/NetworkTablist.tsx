// K-AFFPROFILE-PAGES-V2 · kỳ 3 · α · D441 core · γ-primary consumer
//
// Emits `.aac-tablist` role="tablist" wrapper · `.aac-tab[data-active]` per
// network · `.aac-tab-icon[data-net=<hueSlug>]` colored square + initials ·
// `.aac-tab-badge` count. Networks list comes from `groupAccountsByResolved
// Network` (network-resolver.mjs). Empty-tab hidden (D441 GUARD).
//
// Client-only atom — onSelect fires from active-tab-body render pipeline.

'use client';

import type { NetworkTab } from './types';

export function NetworkTablist({
  networks,
  activeKey,
  onSelect,
  children,
}: {
  networks: NetworkTab[];
  activeKey: string;
  onSelect: (key: string) => void;
  children: React.ReactNode;
}) {
  return (
    <>
      <div className="aac-tablist" role="tablist" aria-label="Affiliate networks">
        {networks.map((net) => (
          <button
            key={net.key}
            type="button"
            className="aac-tab"
            data-active={net.key === activeKey ? 'true' : undefined}
            onClick={() => onSelect(net.key)}
            role="tab"
            aria-selected={net.key === activeKey}
          >
            <span className="aac-tab-icon" data-net={net.hueSlug}>
              {net.iconInitials}
            </span>
            {net.displayName}
            <span className="aac-tab-badge">{net.count}</span>
          </button>
        ))}
      </div>
      <div className="aac-tab-body" role="tabpanel">
        {children}
      </div>
    </>
  );
}
