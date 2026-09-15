// K-AFFPROFILE-PAGES-V2 · kỳ 3 · γ (w-app-g) · 2026-09-15 · Lịch sử tab
// /affiliate-accounts/[id]?tab=history — audit rows scoped to this account,
// rendered via α's AuditTimeline (variant='aac'). Never SystemAuditLog
// (D045+D078). Classifier ACCOUNT.* + PROFILE.NETWORK_ACCOUNT.* branches dual
// -accept legacy long-form · password mask short-circuit (Q-84-08 · D104).
// Q-AUD-03 audit destination pending Jason phán · classifier + component
// both accept whichever sink writer picks.

import { AuditTimeline } from '@/components/audit/AuditTimeline';
import { MSIcon } from '@/components/shell/icons';
import type { AuditRow } from '@/components/master-data-detail';

export function HistoryTab({ rows }: { rows: AuditRow[] }) {
  return (
    <div className="aac-card">
      <div className="aac-card-header">
        <h3 className="aac-card-title">
          <MSIcon name="history" size={16} /> Lịch sử
          <span className="aac-card-title-badge">{rows.length}</span>
        </h3>
      </div>
      <div className="aac-card-body">
        <AuditTimeline
          variant="aac"
          rows={rows}
          emptyStateLabel="Chưa có sự kiện audit nào cho account này."
        />
      </div>
    </div>
  );
}
