'use client';

// K4b · D115c · Khung 4 tầng dọc — mỗi tầng gập/mở độc lập, nhớ trạng thái.
// Tầng 0 (KPI) pinned — luôn hiện, không gập.

import { ReactNode } from 'react';
import type { TierDef, TierId } from './useCollapsedTiers';

type TierAccordionProps = {
  tier: TierDef;
  collapsed: boolean;
  onToggle: (id: TierId) => void;
  children: ReactNode;
  /** Nhãn phụ hiện cạnh title (VD "5 người · ₫442,9tr") */
  meta?: ReactNode;
};

export default function TierAccordion({ tier, collapsed, onToggle, children, meta }: TierAccordionProps) {
  const isPinned = Boolean(tier.pinned);
  const isOpen = !collapsed;
  const headerRole = isPinned ? undefined : 'button';
  const tabIndex = isPinned ? undefined : 0;

  const handleKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (isPinned) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onToggle(tier.id);
    }
  };

  return (
    <section className="th-tier" data-tier-id={tier.id} data-tier-collapsed={collapsed ? 'true' : 'false'}>
      <div
        className="th-tier-head"
        role={headerRole}
        tabIndex={tabIndex}
        onClick={isPinned ? undefined : () => onToggle(tier.id)}
        onKeyDown={handleKey}
        aria-expanded={isPinned ? undefined : isOpen}
        aria-controls={`th-tier-body-${tier.id}`}
      >
        {!isPinned && (
          <span className="th-tier-chevron" aria-hidden="true">
            {isOpen ? '−' : '+'}
          </span>
        )}
        <span className="th-tier-label">{tier.label}</span>
        {meta ? <span className="th-tier-meta">{meta}</span> : null}
      </div>
      {isOpen && (
        <div id={`th-tier-body-${tier.id}`} className="th-tier-body">
          {children}
        </div>
      )}
    </section>
  );
}

type TierBarProps = {
  onExpandAll: () => void;
  onCollapseAll: () => void;
};

export function TierToolbar({ onExpandAll, onCollapseAll }: TierBarProps) {
  return (
    <div className="th-tier-toolbar" role="toolbar" aria-label="Điều khiển tầng">
      <button type="button" className="th-btn-mini" onClick={onExpandAll}>Mở tất cả</button>
      <button type="button" className="th-btn-mini" onClick={onCollapseAll}>Thu tất cả</button>
    </div>
  );
}
