'use client';

// Analytics Hub · Phase A · 7-tab pill row.
// D8 · path-based nested routes. Active tab derived from usePathname().
//
// FIX-W1 · role="tablist" + Arrow keys for a11y.
// FIX-W7 · min-h 44px on mobile (tap target). Desktop shrinks to 32px.
//
// Strategy Matrix is a SEPARATE root slug (D2) — NOT in this hub tab bar.
// leaderOrAbove prop reserved for Phase B when a "Strategy Matrix" link
// might appear inline (currently unused — safe to pass).

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useRef, type KeyboardEvent } from 'react';

type Tab = { slug: string; href: string; label: string };

const TABS: readonly Tab[] = [
  { slug: 'net-profit',   href: '/analytics-hub/net-profit',   label: 'Net Profit' },
  { slug: 'commission',   href: '/analytics-hub/commission',   label: 'Commission' },
  { slug: 'total-pay',    href: '/analytics-hub/total-pay',    label: 'Total Pay' },
  { slug: 'total-ads',    href: '/analytics-hub/total-ads',    label: 'Total Ads' },
  // D215 · HF-BONUS-SURFACE · Budget Ring đã xoá — nhãn "Total Bonus" bị bind
  // sai vào unpaidUsd (Σ nợ), sửa field không cứu vì Jason chốt "bỏ hoàn toàn".
  { slug: 'expense',      href: '/analytics-hub/expense',      label: 'Expense' },
  { slug: 'top-projects', href: '/analytics-hub/top-projects', label: 'Top Projects' },
  { slug: 'ai',           href: '/analytics-hub/ai',           label: 'AI' },
] as const;

export default function TabBar({ leaderOrAbove: _leaderOrAbove = false }: { leaderOrAbove?: boolean }) {
  const pathname = usePathname();
  const listRef = useRef<HTMLDivElement>(null);

  const currentIdx = Math.max(
    0,
    TABS.findIndex((t) => pathname === t.href || pathname.startsWith(t.href + '/'))
  );

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const key = e.key;
    if (key !== 'ArrowLeft' && key !== 'ArrowRight' && key !== 'Home' && key !== 'End') return;
    e.preventDefault();
    const items = listRef.current?.querySelectorAll<HTMLAnchorElement>('[role="tab"]');
    if (!items || items.length === 0) return;
    let next = currentIdx;
    if (key === 'ArrowLeft') next = (currentIdx - 1 + items.length) % items.length;
    else if (key === 'ArrowRight') next = (currentIdx + 1) % items.length;
    else if (key === 'Home') next = 0;
    else if (key === 'End') next = items.length - 1;
    items[next]?.focus();
  }

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label="Analytics Hub tabs"
      onKeyDown={onKeyDown}
      className="flex flex-wrap gap-0.5 bg-nav-active p-0.5 rounded-lg w-fit overflow-x-auto"
    >
      {TABS.map((t, i) => {
        const on = i === currentIdx;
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
