// Data health banner — bề mặt dùng lại cho nhiều route.
//
// LỊCH SỬ NHÀ:
//   · Sinh ở `src/app/(dash)/analytics-hub/_components/DataHealthBanner.tsx`
//     (Analytics Hub Phase A · D31, chỉ dùng ở /analytics-hub/net-profit).
//   · §HF-SYNC-SILENT V5 · D245 (24/08) — mở rộng chở tín hiệu sync-health,
//     dashboard cũng render ⇒ 2 consumer ⇒ ARCH §5 buộc DI DỜI khỏi
//     `<route>/_components/` sang `src/components/<miền>/`.
//   · §HF-SYNC-SILENT · FIX-1 (24/08) — di dời sang nhà chuẩn.
//
// PROP HỢP ĐỒNG:
//   · `staleCount: number` — BẮT BUỘC. Callsite net-profit tiếp tục truyền.
//   · `alerts?: SyncAlert[]` — TUỲ CHỌN. Callsite cũ không truyền vẫn compile
//     (0 delta hành vi · guard §HF-SYNC-SILENT #7 + đột biến ⓖ chứng minh).
//
// Kept as RSC (no 'use client') — presentational, consumed by server pages
// that already resolve session + reveal-scope.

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
  // 0 delta hành vi ở /analytics-hub/net-profit (DoD #12 + đột biến ⓖ).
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
            lần sync LPP bị bỏ qua trong 24 giờ — một token LPP đã bị thu hồi
            hoặc không hợp lệ. Kiểm tra và <strong>cấp lại token</strong> để
            dữ liệu chảy trở lại.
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
