'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon } from './icons';
import type { NavSection } from './nav-data';

export default function DrawerNav({ section }: { section: NavSection | undefined }) {
  const pathname = usePathname();
  if (!section) return null;
  // PERF-01α · V2 · Thừa hưởng cờ prefetch từ SECTION (D163 vế 4).
  const sectionPrefetch = section.prefetch ?? true;
  return (
    <aside className="gag-drawer">
      <div className="gag-drawer-workspace">
        <button type="button" className="gag-workspace-btn" title="Workspace hiện tại">
          <span>{section.label}</span>
          <Icon name="expand_more" size={18} />
        </button>
      </div>
      <nav className="gag-drawer-nav">
        {section.items.map((it) => {
          const active = pathname === it.href || pathname.startsWith(it.href + '/');
          return (
            <Link
              key={it.href}
              href={it.href}
              prefetch={sectionPrefetch}
              className={`gag-drawer-item ${active ? 'active' : ''}`}
            >
              <span className="gag-drawer-label">{it.label}</span>
              {it.badge === 'dot' && <span className="gag-badge-dot" aria-label="Có thông báo mới" />}
              {it.badge === 'NEW' && <span className="gag-badge-new">NEW</span>}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
