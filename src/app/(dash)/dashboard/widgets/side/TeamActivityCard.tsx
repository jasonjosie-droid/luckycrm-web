// Side · Team activity feed. Sourced from SyncLog for now (proxy for team
// motion). Employee name attribution is a Dashboard v1.5 enhancement.
// K-DASH-V2-BOTTOM (D371 spec §bottom-team-activity): icon tile cyan-100 ·
// live dot + label · avatar bubble via color-hash (D376 · Ambig-5) ·
// role="log" aria-live="polite" for feed a11y.

import type { TeamActivityRow } from '@/lib/dashboard/types';
import { fmtRel } from '../../format';
import { Icon } from '@/components/shell/icons';
import { avatarHue, HUE_STYLES } from '@/lib/color-hash';

function initial(name: string): string {
  const n = name.trim();
  if (!n) return '?';
  return n.charAt(0).toUpperCase();
}

export default function TeamActivityCard({ rows }: { rows: TeamActivityRow[] }) {
  return (
    <section
      data-side="team-activity"
      aria-labelledby="team-title"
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
              background: 'var(--avatar-cyan-bg)',
              color: 'var(--avatar-cyan-fg)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Icon name="group" size={15} />
          </span>
          <h2 id="team-title" style={{ margin: 0, fontSize: 13, fontWeight: 600, color: 'var(--dv2-fg-strong)' }}>
            Team activity
          </h2>
        </div>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--dv2-fg-mute-2)' }}>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--dv2-live-dot)' }} />
          live
        </span>
      </header>
      <ul
        role="log"
        aria-live="polite"
        aria-relevant="additions"
        style={{ flex: 1, overflowY: 'auto', maxHeight: 460, listStyle: 'none', margin: 0, padding: 0 }}
      >
        {rows.length === 0 ? (
          <li style={{ padding: '32px 18px', textAlign: 'center', fontSize: 13, color: 'var(--dv2-fg-mute-2)', fontStyle: 'italic' }}>
            Chưa có hoạt động trong 24h
          </li>
        ) : (
          rows.map((r, i) => {
            const hue = HUE_STYLES[avatarHue(r.employeeName || r.action)];
            return (
              <li
                key={`${r.action}-${r.at}-${i}`}
                style={{
                  padding: '9px 18px',
                  borderBottom: '1px solid var(--dv2-hairline)',
                  display: 'flex',
                  gap: 10,
                  alignItems: 'flex-start',
                  transition: 'background 0.12s',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--dv2-canvas)')}
                onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
              >
                <span
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: '50%',
                    background: hue.bg,
                    color: hue.fg,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 11,
                    fontWeight: 600,
                    flexShrink: 0,
                  }}
                >
                  {initial(r.employeeName || r.action)}
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12, color: 'var(--dv2-fg-strong)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {r.action}
                    {r.targetLabel && (
                      <>
                        {' · '}
                        <span style={{ color: 'var(--dv2-fg-mute-2)' }}>{r.targetLabel}</span>
                      </>
                    )}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--dv2-fg-mute-3)', marginTop: 2 }}>
                    {fmtRel(r.at)}
                  </div>
                </div>
              </li>
            );
          })
        )}
      </ul>
    </section>
  );
}
