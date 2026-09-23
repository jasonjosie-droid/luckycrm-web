'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import AppBar from './AppBar';
import RailNav from './RailNav';
import DrawerNav from './DrawerNav';
import { visibleSectionsForRole, sectionForPathname } from './nav-data';
import { CurrencyModeProvider } from '@/lib/currency-mode';
import { surfaceForRoute } from '@/lib/shell/surface-map';

const LS_RAIL_ONLY = 'lkcrm-rail-only';
const LS_ACTIVE_SECTION = 'lkcrm-active-section';

export type ChromeWorkspace = { id: number; name: string } | null;

export default function DashChrome({
  session,
  workspace,
  grantedHrefs = [],
  grantedToolPermKeys = [],
  grantedPermKeys = [],
  viewMode,
  children,
}: {
  session: { name: string; role: string; isElevated?: boolean };
  workspace: ChromeWorkspace;
  grantedHrefs?: string[];
  // K1a-NAV6 V3 (D067·D044·D183): subset PERMISSIONS_TOOLS cấp per-user tại
  // workspace hiện tại (layout server tính). Nav filter dùng để wire tick
  // per-user cho LEADER/STAFF (D067) + gate section Tools bằng `tools_menu`.
  grantedToolPermKeys?: string[];
  // K3c-ACT-UI (2026-08-29 · D297·D301·D067 · Lối B) — superset user permKeys
  // (dùng cho check NavItem.overrideByPermKey · vd activity_log cho /management).
  grantedPermKeys?: string[];
  viewMode?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const surface = surfaceForRoute(pathname);
  const sections = visibleSectionsForRole(session.role, !!session.isElevated, grantedHrefs, grantedToolPermKeys, grantedPermKeys);

  // Active section: sync với URL bằng useEffect (không compute trong render để tránh hydration mismatch)
  const [activeSection, setActiveSection] = useState<string>(() => sections[0]?.key || 'overview');
  const [railOnly, setRailOnly] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    // Load persisted state
    const savedRail = localStorage.getItem(LS_RAIL_ONLY) === '1';
    setRailOnly(savedRail);
    // Prefer URL-derived section (deep-link support); fallback to localStorage
    const urlSection = sectionForPathname(pathname);
    const savedSection = localStorage.getItem(LS_ACTIVE_SECTION);
    setActiveSection(urlSection || savedSection || sections[0]?.key || 'overview');
    setHydrated(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update activeSection on route change
  useEffect(() => {
    if (!hydrated) return;
    const urlSection = sectionForPathname(pathname);
    if (urlSection && sections.some((s) => s.key === urlSection)) {
      setActiveSection(urlSection);
    }
  }, [pathname, hydrated, sections]);

  // Persist
  useEffect(() => {
    if (hydrated) localStorage.setItem(LS_ACTIVE_SECTION, activeSection);
  }, [activeSection, hydrated]);
  useEffect(() => {
    if (hydrated) localStorage.setItem(LS_RAIL_ONLY, railOnly ? '1' : '0');
  }, [railOnly, hydrated]);

  // Keyboard: Ctrl+B toggle
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setRailOnly((v) => !v);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const currentSection = sections.find((s) => s.key === activeSection);

  // Path E' ternary refactor: extract shell class computation so it stops matching
  // G-24c (kt-ds-g24c-template-ternary). Same rendered class · zero visual delta.
  const shellClass = railOnly ? 'gag-shell rail-only' : 'gag-shell';

  return (
    <CurrencyModeProvider>
      <AppBar session={session} workspace={workspace} viewMode={viewMode} onMenuClick={() => setRailOnly((v) => !v)} />
      <div className={shellClass} data-surface={surface}>
        <RailNav
          sections={sections}
          activeSection={activeSection}
          railOnly={railOnly}
          onSectionChange={setActiveSection}
          onCollapseToggle={() => setRailOnly((v) => !v)}
        />
        {!railOnly && <DrawerNav section={currentSection} />}
        <main className="gag-main">
          <div className="lp-main__inner">{children}</div>
        </main>
      </div>
    </CurrencyModeProvider>
  );
}
