'use client';

// Analytics Hub · Phase C · Employees section tab bar.
// D25 · nested route Tabs `Employees | Tasks | Activity | Leaderboard`.
// Mirrors analytics-hub/TabBar a11y contract (role="tablist" + Arrow keys +
// FIX-W7 44px min tap target).
//
// IA v2 · N3 FIX B2 (14/08) · Tab `leaderboard` có `leaderOnly: true`.
// Prop `canSeeLeaderboard` từ layout.tsx (async server, session-aware) —
// filter TABS trước khi render. MEMBER KHÔNG THẤY tab (RBAC-1 DoD §5).
// Server-side gate (page.tsx 403 + recordRoleEscalation) vẫn giữ nguyên —
// ẩn tab là UX, KHÔNG thay thế chặn server.
//
// Active tab derived from usePathname. Bar renders in layout.tsx so it
// persists across sub-route transitions.

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMemo, useRef, type KeyboardEvent } from 'react';

type Tab = { slug: string; href: string; label: string; leaderOnly?: boolean };

const TABS: readonly Tab[] = [
  { slug: 'employees',   href: '/employees',             label: 'Employees' },
  { slug: 'tasks',       href: '/employees/tasks',       label: 'Tasks' },
  { slug: 'activity',    href: '/employees/activity',    label: 'Activity' },
  { slug: 'leaderboard', href: '/employees/leaderboard', label: 'Leaderboard', leaderOnly: true },
] as const;

export default function EmployeesTabBar({ canSeeLeaderboard }: { canSeeLeaderboard: boolean }) {
  const pathname = usePathname();
  const listRef = useRef<HTMLDivElement>(null);

  const visibleTabs = useMemo(
    () => TABS.filter((t) => !t.leaderOnly || canSeeLeaderboard),
    [canSeeLeaderboard],
  );

  // Order matters: `/employees/tasks` should match tasks (longest prefix wins),
  // so iterate longest first to pick the deepest match.
  const sorted = visibleTabs.slice().sort((a, b) => b.href.length - a.href.length);
  const active = sorted.find((t) => pathname === t.href || pathname.startsWith(t.href + '/'));
  const currentIdx = visibleTabs.findIndex((t) => t.slug === active?.slug);
  const activeIdx = currentIdx >= 0 ? currentIdx : 0;

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const key = e.key;
    if (key !== 'ArrowLeft' && key !== 'ArrowRight' && key !== 'Home' && key !== 'End') return;
    e.preventDefault();
    const items = listRef.current?.querySelectorAll<HTMLAnchorElement>('[role="tab"]');
    if (!items || items.length === 0) return;
    let next = activeIdx;
    if (key === 'ArrowLeft') next = (activeIdx - 1 + items.length) % items.length;
    else if (key === 'ArrowRight') next = (activeIdx + 1) % items.length;
    else if (key === 'Home') next = 0;
    else if (key === 'End') next = items.length - 1;
    items[next]?.focus();
  }

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label="Employees section tabs"
      onKeyDown={onKeyDown}
      className="flex flex-wrap gap-0.5 bg-nav-active p-0.5 rounded-lg w-fit overflow-x-auto mb-4"
    >
      {visibleTabs.map((t, i) => {
        const on = i === activeIdx;
        return (
          <Link
            key={t.slug}
            href={t.href}
            role="tab"
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            className={
              on
                ? 'min-h-[44px] md:min-h-[32px] px-3 md:px-4 py-2 text-xs md:text-sm rounded-md bg-white text-link font-semibold whitespace-nowrap flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-focus'
                : 'min-h-[44px] md:min-h-[32px] px-3 md:px-4 py-2 text-xs md:text-sm rounded-md text-secondary hover:bg-white/40 whitespace-nowrap flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-focus'
            }
          >
            {t.label}
          </Link>
        );
      })}
    </div>
  );
}
