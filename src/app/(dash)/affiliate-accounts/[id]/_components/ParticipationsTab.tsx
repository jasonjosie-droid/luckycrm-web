// K-AFFPROFILE-PAGES-V2 · kỳ 3 · γ (w-app-g) · 2026-09-15 · -5e Fix #7 D404 link
// /affiliate-accounts/[id]?tab=participations — table of participations under
// this network account. Row click → /affiliate-offers/<offerId>?profilecode=<profileCode>
// per D404 uniform link semantics (matches β Profile detail participation tab).
//
// Client boundary: the row-onClick + the stopPropagation on inner Links need an
// event-handler runtime; rendering under a Server Component route throws
// "event handler in Server Component" at request time (prod digest 2916622033
// during γ post-Deploy probe). 'use client' resolves — table + Link work under
// the client bundle identically to the server-safe fallback we started with.

'use client';

import Link from 'next/link';
import { MSIcon } from '@/components/shell/icons';

type Row = {
  id: number;
  code: string;
  registeredAt: string | null;
  createdAt: string;
  profileCode: string;
  refLinks: { id: number; code: string; active: boolean }[];
  offer: { id: number; projectCode: string | null; offerName: string; landingDomain: string };
};

function fmtDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`;
}

export function ParticipationsTab({ rows }: { rows: Row[] }) {
  if (rows.length === 0) {
    return (
      <div className="aac-card">
        <div className="aac-card-body">
          <p style={{ margin: 0, color: 'var(--aac-mute)', fontSize: 'var(--aac-fs-13)' }}>
            Chưa có participation nào dùng account này. Marketplace account thường có nhiều participation; self-hosted một-một.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="aac-card">
      <div className="aac-card-header">
        <h3 className="aac-card-title">
          <MSIcon name="campaign" size={16} /> Tham gia offer
          <span className="aac-card-title-badge">{rows.length}</span>
        </h3>
      </div>
      <table className="aac-table">
        <thead>
          <tr>
            <th style={{ width: 240 }}>Offer</th>
            <th style={{ width: 200 }}>Participation code</th>
            <th>Ref links</th>
            <th style={{ width: 110 }}>Đăng ký</th>
            <th style={{ width: 110 }}>Tham gia từ</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.id}
              onClick={() => {
                window.location.href = `/affiliate-offers/${row.offer.id}?profilecode=${encodeURIComponent(row.profileCode)}`;
              }}
            >
              <td>
                <Link
                  href={`/affiliate-offers/${row.offer.id}?profilecode=${encodeURIComponent(row.profileCode)}`}
                  onClick={(e) => e.stopPropagation()}
                  style={{ display: 'block' }}
                >
                  <span style={{ fontWeight: 'var(--aac-weight-strong)', color: 'var(--aac-ink)' }}>
                    {row.offer.offerName}
                  </span>
                  <span style={{ display: 'block', fontSize: 'var(--aac-fs-11)', color: 'var(--aac-mute)' }}>
                    {row.offer.landingDomain}
                  </span>
                </Link>
              </td>
              <td>
                <span className="aac-code-badge">{row.code}</span>
              </td>
              <td>
                {row.refLinks.length === 0 ? (
                  <span className="aac-mute-cell">— chưa có ref</span>
                ) : (
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    {row.refLinks.map((rl) => (
                      <span
                        key={rl.id}
                        className="aac-selfhosted-target"
                        style={rl.active ? undefined : { opacity: 0.5 }}
                      >
                        {rl.code}
                      </span>
                    ))}
                  </div>
                )}
              </td>
              <td><span className="aac-date-cell">{fmtDate(row.registeredAt)}</span></td>
              <td><span className="aac-date-cell">{fmtDate(row.createdAt)}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
