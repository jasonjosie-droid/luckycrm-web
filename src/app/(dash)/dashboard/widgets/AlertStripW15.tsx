// W15 · Alert summary strip. Server-compatible pure render.
// K-DASH-V2-BOTTOM (D371 spec §alert-banner): red border-left danger stripe ·
// icon tile with v2ring pulse (spec Dashboard v2.dc.html:21) · title/desc
// stack · 3 severity chips (Critical/Warning/Info) · CTA link right-aligned.
// All colors flow through --dv2-* Tier 2 aliases (D334 §1c compliance).
// Q1 verdict (b) message-only fallback: AlertSummary.topThree[i] lacks
// cidLabel; prepend "CID {cid} — " opt-in when .cid present, else message-only.

import type { AlertSummary } from '@/lib/dashboard/types';
import { Icon } from '@/components/shell/icons';

export default function AlertStripW15({ alerts }: { alerts: AlertSummary }) {
  const total = alerts.critical + alerts.warning + alerts.info;
  const top = alerts.topThree[0];
  return (
    <div
      role="region"
      aria-label="Cảnh báo hệ thống"
      style={{
        background: 'var(--dv2-surface)',
        border: '1px solid var(--dv2-border)',
        borderLeft: '3px solid var(--dv2-status-danger-stripe)',
        borderRadius: 10,
        padding: '10px 16px 10px 14px',
        marginBottom: 20,
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        flexWrap: 'wrap',
        boxShadow: 'var(--dv2-shadow-alert-card)',
        animation: 'v2fade 0.45s ease-out 0.05s backwards',
      }}
    >
      <span
        data-alert-icon
        style={{
          width: 30,
          height: 30,
          borderRadius: 8,
          background: 'var(--dv2-status-danger-bg)',
          color: 'var(--dv2-status-danger-fg)',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          animation: 'v2ring 2.5s ease-out infinite',
        }}
      >
        <Icon name="notifications" size={17} />
      </span>
      <span style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}>
        <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--dv2-fg-strong)' }}>
          Cảnh báo hệ thống
        </span>
        <span
          style={{
            fontSize: 11.5,
            color: 'var(--dv2-fg-mute-2)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {top?.message ? (
            top.cid ? (
              <>
                CID{' '}
                <span
                  style={{
                    fontFamily: 'Geist Mono, monospace',
                    fontWeight: 600,
                    color: 'var(--dv2-fg-mono-strong)',
                  }}
                >
                  {top.cid}
                </span>{' '}
                — {top.message}
              </>
            ) : (
              top.message
            )
          ) : (
            'Chưa có cảnh báo trong 24h.'
          )}
        </span>
      </span>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginLeft: 8 }}>
        <span
          style={{
            fontSize: 11,
            fontWeight: 600,
            padding: '3px 10px',
            borderRadius: 999,
            background: 'var(--dv2-status-danger-bg)',
            color: 'var(--dv2-status-danger-fg)',
          }}
        >
          {alerts.critical} Critical
        </span>
        <span
          style={{
            fontSize: 11,
            fontWeight: 600,
            padding: '3px 10px',
            borderRadius: 999,
            background: 'var(--dv2-status-warn-bg)',
            color: 'var(--dv2-status-warn-fg)',
          }}
        >
          {alerts.warning} Warning
        </span>
        <span
          style={{
            fontSize: 11,
            fontWeight: 600,
            padding: '3px 10px',
            borderRadius: 999,
            background: 'var(--dv2-surface-hover)',
            color: 'var(--dv2-fg-mute)',
          }}
        >
          {alerts.info} Info
        </span>
      </span>
      <a
        href="/alerts"
        style={{
          marginLeft: 'auto',
          fontSize: 12,
          fontWeight: 600,
          color: 'var(--dv2-status-danger-fg)',
          background: 'var(--dv2-surface)',
          border: '1px solid var(--dv2-status-danger-border)',
          borderRadius: 8,
          padding: '6px 12px',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 4,
          textDecoration: 'none',
          transition: 'background 0.15s',
        }}
        onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--dv2-status-danger-bg)')}
        onMouseLeave={(e) => (e.currentTarget.style.background = 'var(--dv2-surface)')}
      >
        {total > 0 ? 'Xem chi tiết' : 'Trang cảnh báo'} <Icon name="arrow_forward" size={14} />
      </a>
    </div>
  );
}
