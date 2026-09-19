// K-AFFPROFILE-PAGES-V2 kỳ 3 α D441 core γ-primary · K-MONEY-ε kỳ 4 HF-Bug2 v2 (20/09)
//
// Emits `.aac-tablist` role="tablist" wrapper · `.aac-tab[data-active]` per
// network · `.aac-tab-icon[data-net=<hueSlug>]` colored square + initials ·
// `.aac-tab-badge` count. v2 adds sibling `.aac-tablist-dropdown` fallback for
// mobile <480px (swap via CSS · no JS listener · a11y preserved).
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
      <div className="aac-tablist-dropdown">
        <select
          className="aac-tablist-select"
          aria-label="Affiliate networks"
          value={activeKey}
          onChange={(e) => onSelect(e.target.value)}
        >
          {networks.map((net) => (
            <option key={net.key} value={net.key}>
              {net.displayName} ({net.count})
            </option>
          ))}
        </select>
      </div>
      <div className="aac-tab-body" role="tabpanel">
        {children}
      </div>
    </>
  );
}
