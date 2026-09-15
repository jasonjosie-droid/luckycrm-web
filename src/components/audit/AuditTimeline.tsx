// K-AFFPROFILE-PAGES-V2 · kỳ 3 · α · R-COMP-04(1) phán 15/09 · 6-atom shape
//
// Master 5 phán: β Canvas 1 6-atom + γ Canvas 2 collapse to same 6-atom set.
// Emits `.${variant}-audit-{preview,row,dot,body,actor,time}` for all three
// variants (aod · app · aac). Truc-column semantics (kỳ 2 aod HistoryTab
// 5-axis chip) rendered INSIDE `.${variant}-audit-body` via classifier D309
// sidecar output — no `.aac-audit-line` / `.aac-audit-truc` sub-atoms per γ
// raw canvas (dropped per R-COMP-04(a)).
//
// Consumer contract:
//   <AuditTimeline variant="app" rows={rows} />
//   where each row is a raw AuditLog record; classifier `classifyAuditRow`
//   runs inline · masked rows render `•••` per Q-84-08 · D104.
//
// RSC-safe · pure presentation · no server-only imports.

import { classifyAuditRow } from '@/lib/audit/offer-history.mjs';
import { MSIcon } from '@/components/shell/icons';
import type { AuditRow, Variant } from '@/components/master-data-detail/types';

function fmtRelative(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const HUE_DOTS: Record<string, string> = {
  overview: 'var(--app-accent, #7c3aed)',
  profile: '#0284c7',
  ads: '#d97706',
  commission: '#059669',
  cashflow: '#db2777',
};

export function AuditTimeline({
  variant,
  rows,
  emptyStateLabel,
}: {
  variant: Variant;
  rows: AuditRow[];
  emptyStateLabel?: string;
}) {
  if (rows.length === 0) {
    return (
      <div className={`${variant}-audit-preview`}>
        <div className={`${variant}-audit-row`}>
          <span className={`${variant}-audit-body`}>
            {emptyStateLabel ?? 'Chưa có hoạt động nào.'}
          </span>
        </div>
      </div>
    );
  }
  return (
    <div className={`${variant}-audit-preview`}>
      {rows.map((row) => {
        const c = classifyAuditRow({
          action: row.action,
          metaJson: row.metaJson ?? null,
          target: row.target ?? null,
          targetId: row.targetId ?? null,
        });
        const dotColor = c.trục ? HUE_DOTS[c.trục] ?? undefined : undefined;
        const targetLabel = c.passwordMasked ? '•••' : c.target ?? '—';
        return (
          <div key={String(row.id)} className={`${variant}-audit-row`}>
            <span
              className={`${variant}-audit-dot`}
              style={dotColor ? { background: dotColor } : undefined}
              aria-hidden="true"
            />
            <div className={`${variant}-audit-body`}>
              <div className={`${variant}-audit-actor`}>
                <strong>{row.actor.name}</strong>
                {c.trục ? (
                  <>
                    {' · '}
                    {c.trucIcon ? <MSIcon name={c.trucIcon as never} size={11} /> : null}
                    {c.trucLabel}
                  </>
                ) : null}
                {' · '}
                {row.action.toLowerCase()}
                {targetLabel !== '—' ? (
                  <>
                    {' · '}
                    <span style={{ fontFamily: "'JetBrains Mono', ui-monospace, Menlo, monospace" }}>
                      {targetLabel}
                    </span>
                  </>
                ) : null}
                {!c.passwordMasked && (c.changeFrom != null || c.changeTo != null) ? (
                  <>
                    {' · '}
                    <span>
                      {c.changeFrom ?? '—'}
                      {' → '}
                      <b>{c.changeTo ?? '—'}</b>
                    </span>
                  </>
                ) : null}
              </div>
              <div className={`${variant}-audit-time`}>{fmtRelative(row.createdAt)}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
