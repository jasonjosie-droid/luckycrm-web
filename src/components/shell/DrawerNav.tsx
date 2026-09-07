'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MSIcon } from './icons';
import type { NavSection } from './nav-data';

// K-DASH-V2-HF-α (2026-09-07 · Jason phán · Issue 5): drawer item icons render as
// MSIcon (Material Symbols Outlined font glyph · pixel-perfect vs prior SVG).

export default function DrawerNav({ section }: { section: NavSection | undefined }) {
  const pathname = usePathname();
  if (!section) return null;
  // PERF-01α · V2 · Thừa hưởng cờ prefetch từ SECTION (D163 vế 4).
  const sectionPrefetch = section.prefetch ?? true;
  return (
    <aside className="gag-drawer">
      {/* K-DASH-V2-SHELL · D371 spec §drawer §11 · plain section-title heading
         (workspace switcher lives in app-bar only, per Ambig-4 removal). */}
      <div className="gag-drawer-workspace">
        <div className="gag-drawer-section-title">{section.label}</div>
      </div>
      <nav className="gag-drawer-nav" aria-label={`${section.label} section`}>
        {section.items.map((it) => {
          const active = pathname === it.href || pathname.startsWith(it.href + '/');
          return (
            <Link
              key={it.href}
              href={it.href}
              prefetch={sectionPrefetch}
              className={`gag-drawer-item ${active ? 'active' : ''}`}
              aria-current={active ? 'page' : undefined}
            >
              {it.icon && <MSIcon name={it.icon} size={17} />}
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
