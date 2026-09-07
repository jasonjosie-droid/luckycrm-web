'use client';

// W12 · CID Risk list. Only widget that uses useCurrencyMode swap: balance
// display flips between native (VND ₫120K) and USD ($5.20 frozen). Login
// email already masked by Phase B for STAFF role — client renders as-is.
// K-DASH-V2-BOTTOM (D371 spec §bottom-cid-risk): English H2 "CID Risk" per
// D302 (was VN "CID cần chú ý") · red icon tile + count pill · "Tất cả →"
// CTA · severity left-border stripe · 2-line row with Geist Mono CID label.

import { useCurrencyMode } from '@/lib/currency-mode';
import type { CidRiskRow } from '@/lib/dashboard/types';
import { fmtUsd, fmtNative } from '../../format';
import { Icon } from '@/components/shell/icons';

const STATUS_BORDER: Record<string, string> = {
  LIMITED:   'var(--dv2-status-danger-stripe)',
  SUSPENDED: 'var(--dv2-status-danger-stripe)',
  CANCELLED: 'var(--dv2-status-danger-stripe)',
  PAUSED:    'var(--dv2-status-warn-stripe)',
  LOW_BAL:   'var(--dv2-status-warn-stripe)',
  DEACTIVE:  'var(--dv2-status-mute-stripe)',
};
const STATUS_PILL: Record<string, { bg: string; fg: string; label: string }> = {
  LIMITED:   { bg: 'var(--dv2-status-danger-bg)', fg: 'var(--dv2-status-danger-fg)', label: 'Limited'   },
  SUSPENDED: { bg: 'var(--dv2-status-danger-bg)', fg: 'var(--dv2-status-danger-fg)', label: 'Suspended' },
  CANCELLED: { bg: 'var(--dv2-status-danger-bg)', fg: 'var(--dv2-status-danger-fg)', label: 'Cancelled' },
  PAUSED:    { bg: 'var(--dv2-status-warn-bg)',   fg: 'var(--dv2-status-warn-fg)',   label: 'Paused'    },
  LOW_BAL:   { bg: 'var(--dv2-status-warn-bg)',   fg: 'var(--dv2-status-warn-fg)',   label: 'Low bal'   },
  DEACTIVE:  { bg: 'var(--dv2-surface-hover)',    fg: 'var(--dv2-fg-mute)',          label: 'Deactive'  },
};

export default function CidRiskW12({ rows }: { rows: CidRiskRow[] }) {
  const { mode, hydrated } = useCurrencyMode();
  // hydrated=false → default to native (server-safe render, no mismatch)
  const showUsd = hydrated && mode === 'usd';

  return (
    <section
      data-side="cid-risk"
      aria-labelledby="w12-title"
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
              background: 'var(--dv2-status-danger-bg)',
              color: 'var(--dv2-status-danger-fg)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Icon name="warning" size={15} />
          </span>
          <h2 id="w12-title" style={{ margin: 0, fontSize: 13, fontWeight: 600, color: 'var(--dv2-fg-strong)' }}>
            CID Risk
          </h2>
          <span
            style={{
              fontSize: 11,
              fontWeight: 600,
              background: 'var(--dv2-status-danger-bg)',
              color: 'var(--dv2-status-danger-fg)',
              padding: '1px 8px',
              borderRadius: 999,
            }}
          >
            {rows.length}
          </span>
        </div>
        <a
          href="/cids/risk"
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
        {rows.length === 0 ? (
          <li style={{ padding: '32px 18px', textAlign: 'center', fontSize: 13, color: 'var(--dv2-fg-mute-2)', fontStyle: 'italic' }}>
            Toàn bộ CID trong trạng thái ổn định
          </li>
        ) : (
          rows.map((row) => {
            const pill = STATUS_PILL[row.status] ?? { bg: 'var(--dv2-surface-hover)', fg: 'var(--dv2-fg-mute)', label: row.status };
            const border = STATUS_BORDER[row.status] ?? 'var(--dv2-status-mute-stripe)';
            const balance = showUsd && row.balanceUsd != null
              ? fmtUsd(row.balanceUsd)
              : fmtNative(row.balanceNative, row.currency);
            return (
              <li
                key={row.cid}
                style={{
                  padding: '10px 18px 10px 15px',
                  borderLeft: `3px solid ${border}`,
                  borderBottom: '1px solid var(--dv2-hairline)',
                  transition: 'background 0.12s',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--dv2-canvas)')}
                onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span
                    aria-label={`Account ID: ${row.cid}`}
                    style={{
                      fontFamily: 'Geist Mono, monospace',
                      fontSize: 12,
                      fontWeight: 600,
                      color: 'var(--dv2-fg-strong)',
                    }}
                  >
                    {row.cid}
                  </span>
                  <span
                    style={{
                      marginLeft: 'auto',
                      fontSize: 10,
                      fontWeight: 600,
                      padding: '2px 8px',
                      borderRadius: 999,
                      background: pill.bg,
                      color: pill.fg,
                    }}
                  >
                    {pill.label}
                  </span>
                </div>
                <div
                  style={{
                    fontSize: 11,
                    color: 'var(--dv2-fg-mute-3)',
                    marginTop: 3,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {row.loginEmail} · Bal {balance} · {row.reason}
                </div>
              </li>
            );
          })
        )}
      </ul>
    </section>
  );
}
