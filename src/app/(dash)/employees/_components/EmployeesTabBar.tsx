'use client';

// Analytics Hub · Phase C · Employees section tab bar.
// D25 · nested route Tabs `Employees | Tasks | Activity` (not modal, not
// in-page tabs). Mirrors analytics-hub/TabBar a11y contract (role="tablist"
// + Arrow keys + FIX-W7 44px min tap target).
//
// Active tab derived from usePathname. Bar renders in layout.tsx so it
// persists across sub-route transitions.

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useRef, type KeyboardEvent } from 'react';

type Tab = { slug: string; href: string; label: string };

const TABS: readonly Tab[] = [
  { slug: 'employees', href: '/employees',          label: 'Employees' },
  { slug: 'tasks',     href: '/employees/tasks',    label: 'Tasks' },
  { slug: 'activity',  href: '/employees/activity', label: 'Activity' },
] as const;

export default function EmployeesTabBar() {
  const pathname = usePathname();
  const listRef = useRef<HTMLDivElement>(null);

  // Order matters: `/employees/tasks` should match tasks (longest prefix wins),
  // so iterate longest first to pick the deepest match. TABS list is small (3)
  // — simple sort at read time.
  const sorted = TABS.slice().sort((a, b) => b.href.length - a.href.length);
  const active = sorted.find((t) => pathname === t.href || pathname.startsWith(t.href + '/'));
  const currentIdx = TABS.findIndex((t) => t.slug === active?.slug);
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
      className="flex flex-wrap gap-0.5 bg-dash-pill-bg p-0.5 rounded-lg w-fit overflow-x-auto mb-4"
    >
      {TABS.map((t, i) => {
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
                ? 'min-h-[44px] md:min-h-[32px] px-3 md:px-4 py-2 text-xs md:text-sm rounded-md bg-white text-dash-accent-3 font-semibold whitespace-nowrap flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-dash-accent'
                : 'min-h-[44px] md:min-h-[32px] px-3 md:px-4 py-2 text-xs md:text-sm rounded-md text-dash-muted hover:bg-white/40 whitespace-nowrap flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-dash-accent'
            }
          >
            {t.label}
          </Link>
        );
      })}
    </div>
  );
}
