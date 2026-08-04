// W15 · Alert summary strip. Server-compatible pure render.

import type { AlertSummary } from '@/lib/dashboard/types';

export default function AlertStripW15({ alerts }: { alerts: AlertSummary }) {
  const total = alerts.critical + alerts.warning + alerts.info;
  return (
    <div
      role="region"
      aria-label="Cảnh báo hệ thống"
      className="bg-dash-panel border border-dash-border rounded-lg px-3.5 py-2.5 mb-4 flex items-center gap-3 flex-wrap"
    >
      <span aria-hidden className="text-xs font-semibold text-dash-muted">🔔 Cảnh báo:</span>
      <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-red-100 text-red-700">
        {alerts.critical} Critical
      </span>
      <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
        {alerts.warning} Warning
      </span>
      <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-sky-100 text-sky-800">
        {alerts.info} Info
      </span>
      {alerts.topThree.length > 0 && (
        <span className="text-xs text-dash-muted-2 truncate hidden md:inline">
          · {alerts.topThree[0].message.slice(0, 60)}
        </span>
      )}
      <a
        href="/alerts"
        className="ml-auto text-xs text-dash-accent hover:underline min-h-[24px] inline-flex items-center"
      >
        {total > 0 ? 'Xem chi tiết →' : 'Trang cảnh báo →'}
      </a>
    </div>
  );
}
