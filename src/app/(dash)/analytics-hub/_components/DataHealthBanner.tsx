// Analytics Hub · Phase A · Data health banner (D31).
// Renders N CID chưa close-book > 7d, clickable → /accounts?filter=stale.
//
// Phase A ships the visual shell + accepts a `staleCount` prop so tab
// pages can pass their own count when they compute reveal-scoped stale
// numbers. Zero count → returns null (no banner). Phase B may extend to
// query BillingSnapshot.capturedAt against Date.now() - 7d.
//
// Kept as RSC (no 'use client') — it's a simple presentation component
// consumed by server pages that already resolve visibleAccountsFilter.

import Link from 'next/link';
import { Icon } from '@/components/shell/icons';

export default function DataHealthBanner({ staleCount }: { staleCount: number }) {
  if (!Number.isFinite(staleCount) || staleCount <= 0) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="mb-3 flex items-center justify-between gap-3 rounded-lg border border-status-warn-line bg-status-warn-bg px-4 py-2 text-sm"
    >
      <div className="flex items-center gap-2 text-status-warn-fg">
        <Icon name="warning" size={14} />
        <span>
          <strong className="text-primary">{staleCount}</strong>{' '}
          CID chưa close-book &gt; 7 ngày · số liệu có thể lệch.
        </span>
      </div>
      <Link
        href="/accounts?filter=stale"
        className="text-link hover:text-action-primary-hover underline underline-offset-2 whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded"
      >
        Xem chi tiết →
      </Link>
    </div>
  );
}
