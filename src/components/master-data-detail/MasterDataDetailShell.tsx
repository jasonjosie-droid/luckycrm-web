// K-AFFPROFILE-PAGES-V2 · kỳ 3 · α · canvas1 emission boundary §4 · Master 5 Option A
//
// Root composition for β Detail (variant='app') + γ Detail (variant='aac').
// Emits the top-level anatomy per canvas1-selectors-full.md §4:
//
//   .${variant}-shell
//   ├─ .${variant}-breadcrumb  (optional)
//   ├─ [header slot: IdentityHeader instance]
//   ├─ [meta slot: MetaStrip instance]
//   ├─ [currencyToggle slot: CurrencyToggle · Q-84-06 detail-route-only]
//   └─ .${variant}-body
//       ├─ .${variant}-main
//       │  ├─ .${variant}-tabs (role=tablist · Master 5 phán KEEP wrapper)
//       │  │  └─ .${variant}-tab[data-active] × N
//       │  └─ .${variant}-tab-body
//       └─ .${variant}-sidebar
//
// Tabs config drives .${variant}-tab links (a11y anchor · deep-link href). Tab
// body content is passed as `tabBody` node — page.tsx renders the active tab.
//
// RSC-safe · pure pass-through of children.

import Link from 'next/link';
import { MSIcon } from '@/components/shell/icons';
import type { TabConfig, Variant } from './types';

export function MasterDataDetailShell({
  variant,
  breadcrumb,
  header,
  meta,
  currencyToggle,
  tabs,
  activeTabId,
  tabBody,
  sidebar,
}: {
  variant: Variant;
  breadcrumb?: React.ReactNode;
  header: React.ReactNode;
  meta?: React.ReactNode;
  currencyToggle?: React.ReactNode;
  tabs: TabConfig[];
  activeTabId: string;
  tabBody: React.ReactNode;
  sidebar?: React.ReactNode;
}) {
  return (
    <div className={`${variant}-shell`}>
      {currencyToggle}
      {breadcrumb ? <nav className={`${variant}-breadcrumb`}>{breadcrumb}</nav> : null}
      {header}
      {meta}
      <div className={`${variant}-body`}>
        <div className={`${variant}-main`}>
          <div className={`${variant}-tabs`} role="tablist" aria-label="Detail tabs">
            {tabs.map((tab) => {
              const active = tab.id === activeTabId;
              return (
                <Link
                  key={tab.id}
                  href={tab.href}
                  className={`${variant}-tab`}
                  data-active={active ? 'true' : undefined}
                  role="tab"
                  aria-selected={active}
                >
                  {tab.icon ? <MSIcon name={tab.icon} size={16} /> : null}
                  {tab.label}
                  {tab.badge != null ? (
                    <span className={`${variant}-tab-badge`}>{tab.badge}</span>
                  ) : null}
                </Link>
              );
            })}
          </div>
          <div className={`${variant}-tab-body`} role="tabpanel">
            {tabBody}
          </div>
        </div>
        {sidebar != null ? (
          <aside className={`${variant}-sidebar`}>{sidebar}</aside>
        ) : null}
      </div>
    </div>
  );
}
