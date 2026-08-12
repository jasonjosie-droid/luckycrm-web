// W15 · Alert summary strip. Server-compatible pure render.

import type { AlertSummary } from '@/lib/dashboard/types';
import { Icon } from '@/components/shell/icons';

export default function AlertStripW15({ alerts }: { alerts: AlertSummary }) {
  const total = alerts.critical + alerts.warning + alerts.info;
  return (
    <div
      role="region"
      aria-label="Cảnh báo hệ thống"
      className="bg-surface-panel border border-decorative rounded-lg px-3.5 py-2.5 mb-4 flex items-center gap-3 flex-wrap"
    >
      <span className="text-xs font-semibold text-secondary inline-flex items-center gap-1"><Icon name="notifications" size={12} /> Cảnh báo:</span>
      <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-status-bad-bg text-data-neg">
        {alerts.critical} Critical
      </span>
      <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-status-warn-bg text-status-warn-fg">
        {alerts.warning} Warning
      </span>
      <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-status-info-bg text-status-info-fg">
        {alerts.info} Info
      </span>
      {alerts.topThree.length > 0 && (
        <span className="text-xs text-secondary truncate hidden md:inline">
          · {alerts.topThree[0].message.slice(0, 60)}
        </span>
      )}
      <a
        href="/alerts"
        className="ml-auto text-xs text-link hover:underline min-h-[24px] inline-flex items-center"
      >
        {total > 0 ? 'Xem chi tiết →' : 'Trang cảnh báo →'}
      </a>
    </div>
  );
}
