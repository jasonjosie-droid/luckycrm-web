// W18 · New projects feed (24h window).
// K-DASH-V2-BOTTOM (D371 spec §bottom-new-offers): emerald icon tile · caption
// "24h qua" (count dropped per spec §11) · empty state full rewrite with
// violet-100 44×44 avatar + title + description + CTA to /affiliate-programs ·
// populated list preserved with existing SOURCE_CLASS/SOURCE_LABEL semantics.

import type { NewProjectRow } from '@/lib/dashboard/types';
import { fmtRel } from '../../format';
import { Icon } from '@/components/shell/icons';

const SOURCE_CLASS: Record<string, string> = {
  UPPROMOTE: 'bg-status-info-bg text-status-info-fg',
  GOAFFPRO:  'bg-status-good-bg text-status-good-fg',
  /* L1 fix (2026-08-08): REWARDFUL 3rd source — accent tint chip data.
     nav-active-* là vai trò ĐIỀU HƯỚNG, không mượn cho chip dữ liệu (K1 lesson).
     action-quiet-bg/fg (accent-100/accent-800) là "chip accent nhạt" đúng semantic. */
  REWARDFUL: 'bg-action-quiet-bg text-action-quiet-fg',
};
const SOURCE_LABEL: Record<string, string> = {
  UPPROMOTE: 'UP',
  GOAFFPRO:  'GA',
  REWARDFUL: 'RW',
};

export default function NewProjectsW18({ projects }: { projects: NewProjectRow[] }) {
  return (
    <section
      data-side="new-offers"
      aria-labelledby="w18-title"
      style={{
        background: 'var(--dv2-surface)',
        border: '1px solid var(--dv2-border)',
        borderRadius: 12,
        display: 'flex',
        flexDirection: 'column',
        minHeight: 420,
      }}
    >
      <header
        style={{
          padding: '14px 18px',
          borderBottom: '1px solid var(--dv2-hairline)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <span
            style={{
              width: 26,
              height: 26,
              borderRadius: 7,
              background: 'var(--dv2-live-bg)',
              color: 'var(--dv2-live-fg)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Icon name="add_circle" size={15} />
          </span>
          <h2 id="w18-title" style={{ margin: 0, fontSize: 13, fontWeight: 600, color: 'var(--dv2-fg-strong)' }}>
            New Offers
          </h2>
          <span style={{ fontSize: 11, color: 'var(--dv2-fg-mute-3)' }}>24h qua</span>
        </div>
      </header>
      {projects.length === 0 ? (
        <div
          role="status"
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            padding: 32,
            textAlign: 'center',
          }}
        >
          <span
            style={{
              width: 44,
              height: 44,
              borderRadius: '50%',
              background: 'var(--dv2-empty-avatar-bg)',
              color: 'var(--dv2-empty-avatar-fg)',
              display: 'grid',
              placeItems: 'center',
            }}
          >
            <Icon name="add_circle" size={24} />
          </span>
          <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--dv2-fg-strong)' }}>
            Chưa có offer mới trong 24h
          </div>
          <div style={{ fontSize: 12, color: 'var(--dv2-fg-mute-2)', maxWidth: 260, lineHeight: 1.5 }}>
            Offer mới từ UpPromote, GoAffPro và Rewardful sẽ tự xuất hiện tại đây ngay khi crawler phát hiện.
          </div>
          <a
            href="/affiliate-programs"
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: 'var(--dv2-hover-fg-accent)',
              textDecoration: 'none',
            }}
          >
            Mở Affiliate Programs →
          </a>
        </div>
      ) : (
        <ul style={{ flex: 1, overflowY: 'auto', maxHeight: 460, listStyle: 'none', margin: 0, padding: 0 }}>
          {projects.map((p) => {
            /* L2 fix: fallback source unknown → utility Tier 2. */
            const cls = SOURCE_CLASS[p.source] ?? 'bg-surface-raised text-secondary';
            const lbl = SOURCE_LABEL[p.source] ?? p.source.slice(0, 2);
            const payout = p.payoutAmount != null
              ? p.payoutModel === 'CPS' ? `${p.payoutModel} ${p.payoutAmount}%` : `${p.payoutModel} $${p.payoutAmount}`
              : p.payoutModel;
            return (
              <li key={p.id} className="px-3 py-2.5 border-b border-subtle last:border-b-0 text-xs text-primary">
                <div className="flex items-center gap-1.5">
                  <span className={'text-2xs font-semibold px-1.5 py-0.5 rounded ' + cls}>{lbl}</span>
                  <b className="text-primary truncate">{p.landingDomain || p.offerName}</b>
                  <span className="ml-auto text-[10px] text-secondary tabular-nums">{payout}</span>
                </div>
                <div className="text-[10px] text-secondary mt-0.5 truncate">
                  {p.offerName} · {fmtRel(p.discoveredAt)}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
