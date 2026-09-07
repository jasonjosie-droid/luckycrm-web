// Side · Tasks card. Simple task list from payload.side.tasks.
// K-DASH-V2-BOTTOM (D371 spec §bottom-tasks): icon tile violet-100 · count
// pill · native checkbox input (a11y) · priority tinted chips · assignee
// initial bubble via color-hash (D376 consumer per Ambig-5).

import type { SideTask } from '@/lib/dashboard/types';
import { fmtRel } from '../../format';
import { Icon } from '@/components/shell/icons';
import { avatarHue, HUE_STYLES } from '@/lib/color-hash';

const PRIO_CHIP: Record<SideTask['priority'], { bg: string; fg: string; label: string }> = {
  HIGH: { bg: 'var(--dv2-status-danger-bg)', fg: 'var(--dv2-status-danger-fg)', label: 'High' },
  MED:  { bg: 'var(--dv2-status-warn-bg)',   fg: 'var(--dv2-status-warn-fg)',   label: 'Med'  },
  LOW:  { bg: 'var(--dv2-surface-hover)',    fg: 'var(--dv2-fg-mute)',          label: 'Low'  },
};

export default function TasksCard({ tasks }: { tasks: SideTask[] }) {
  return (
    <section
      data-side="tasks"
      aria-labelledby="tasks-title"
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
              background: 'var(--dv2-role-pill-bg)',
              color: 'var(--dv2-role-pill-fg)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Icon name="checklist" size={15} />
          </span>
          <h2 id="tasks-title" style={{ margin: 0, fontSize: 13, fontWeight: 600, color: 'var(--dv2-fg-strong)' }}>
            Tasks
          </h2>
          <span
            style={{
              fontSize: 11,
              fontWeight: 600,
              background: 'var(--dv2-surface-hover)',
              color: 'var(--dv2-fg-mute)',
              padding: '1px 8px',
              borderRadius: 999,
            }}
          >
            {tasks.length}
          </span>
        </div>
        <a
          href="/employees/tasks"
          style={{
            fontSize: 12,
            fontWeight: 500,
            color: 'var(--dv2-hover-fg-accent)',
            minHeight: 24,
            display: 'inline-flex',
            alignItems: 'center',
            textDecoration: 'none',
          }}
        >
          Tất cả →
        </a>
      </header>
      <ul style={{ flex: 1, overflowY: 'auto', maxHeight: 460, listStyle: 'none', margin: 0, padding: 0 }}>
        {tasks.length === 0 ? (
          <li style={{ padding: '32px 18px', textAlign: 'center', fontSize: 13, color: 'var(--dv2-fg-mute-2)', fontStyle: 'italic' }}>
            Không có task đang mở
          </li>
        ) : (
          tasks.map((t) => {
            const hue = HUE_STYLES[avatarHue(t.assigneeName || '?')];
            const initial = (t.assigneeName || '?').charAt(0).toUpperCase();
            return (
              <li
                key={t.id}
                style={{
                  padding: '9px 18px',
                  borderBottom: '1px solid var(--dv2-hairline)',
                  display: 'flex',
                  gap: 8,
                  alignItems: 'flex-start',
                  transition: 'background 0.12s',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--dv2-canvas)')}
                onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
              >
                <input
                  type="checkbox"
                  className="lp-checkbox"
                  aria-label={t.title}
                  style={{
                    width: 16,
                    height: 16,
                    marginTop: 1,
                    appearance: 'none',
                    WebkitAppearance: 'none',
                    border: '1.5px solid var(--dv2-mid-dot)',
                    borderRadius: 5,
                    background: 'var(--dv2-surface)',
                    flexShrink: 0,
                    cursor: 'pointer',
                  }}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12, color: 'var(--dv2-fg-strong)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {t.title}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--dv2-fg-mute-2)', marginTop: 2, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 600,
                        padding: '1px 7px',
                        borderRadius: 999,
                        background: PRIO_CHIP[t.priority].bg,
                        color: PRIO_CHIP[t.priority].fg,
                      }}
                    >
                      {PRIO_CHIP[t.priority].label}
                    </span>
                    <span
                      style={{
                        width: 16,
                        height: 16,
                        borderRadius: '50%',
                        background: hue.bg,
                        color: hue.fg,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 9,
                        fontWeight: 700,
                        flexShrink: 0,
                      }}
                    >
                      {initial}
                    </span>
                    <span>{t.assigneeName || '—'}</span>
                    {t.dueAt && <><span>·</span><span>{fmtRel(t.dueAt)}</span></>}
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
