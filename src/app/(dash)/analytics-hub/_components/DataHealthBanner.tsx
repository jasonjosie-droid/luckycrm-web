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
//
// §HF-SYNC-SILENT · V5 · D245 — mở rộng prop `alerts` (TUỲ CHỌN) để chở
// tín hiệu sync-health. Callsite cũ (net-profit/page.tsx:290) chỉ truyền
// `staleCount` sẽ đi qua nhánh `!hasAlerts` và render Y HỆT bản trước —
// đó là điều kiện nghiệm thu 0 delta hành vi (guard 7 + đột biến ⓖ).

import Link from 'next/link';
import { Icon } from '@/components/shell/icons';
import type { SyncAlert } from '@/lib/sync-health/alerts';

type Props = {
  staleCount: number;
  alerts?: SyncAlert[];
};

export default function DataHealthBanner({ staleCount, alerts }: Props) {
  const hasStale = Number.isFinite(staleCount) && staleCount > 0;
  const hasAlerts = Array.isArray(alerts) && alerts.some((a) => a.count > 0);
  if (!hasStale && !hasAlerts) return null;

  // Callsite CŨ (chỉ truyền staleCount) — render Y HỆT bản trước để giữ
  // 0 delta hành vi ở /analytics-hub/net-profit (DoD 12 + đột biến ⓖ).
  if (!hasAlerts) return <StalePanel staleCount={staleCount} withMargin />;

  const totalAlertCount = (alerts as SyncAlert[])
    .filter((a) => a.count > 0)
    .reduce((sum, a) => sum + a.count, 0);

  return (
    <div className="mb-3 flex flex-col gap-2">
      <div
        role="status"
        aria-live="polite"
        className="flex items-center justify-between gap-3 rounded-lg border border-status-warn-line bg-status-warn-bg px-4 py-2 text-sm"
      >
        <div className="flex items-center gap-2 text-status-warn-fg">
          <Icon name="warning" size={14} />
          <span>
            <strong className="text-primary">{totalAlertCount}</strong>{' '}
            lần sync LPP bị bỏ qua trong 24 giờ · dữ liệu bảng chưa cập nhật ·
            cần <strong>cấp lại token LPP</strong> để sync trở lại.
          </span>
        </div>
      </div>
      {hasStale ? <StalePanel staleCount={staleCount} withMargin={false} /> : null}
    </div>
  );
}

function StalePanel({ staleCount, withMargin }: { staleCount: number; withMargin: boolean }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`${withMargin ? 'mb-3 ' : ''}flex items-center justify-between gap-3 rounded-lg border border-status-warn-line bg-status-warn-bg px-4 py-2 text-sm`}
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
