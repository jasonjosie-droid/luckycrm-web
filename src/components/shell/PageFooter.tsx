// K-TREASURY-FUND-V2-α (2026-09-08 · D383) — shared route footer, first
// SHARED extraction of the "Lucky CRM brand + Trợ giúp/Tài liệu/Phím tắt +
// Đồng bộ lần cuối" footer bar. K-AFFOFF-V2-δ shipped an equivalent footer
// as a route-local `function PageFooter()` inside
// `src/app/(dash)/affiliate-offers/page.tsx:188-273` (not exported) — this
// component is NOT a refactor of that file (out of scope for this kỳ,
// different route/kỳ), it is a fresh shared home for any route that needs
// the same footer next (D148 vế⑤ dễ thừa kế). Token reuse: 100% `--dv2-*`
// (K-DASH-V2-SHELL, already global) — zero new mint needed, same gradient/
// colors as the affiliate-offers copy (both specs share this footer design).
//
// THỪA KẾ (ARCH §7): import { PageFooter } from '@/components/shell/PageFooter';
// props: { refreshHref: string; lastSyncTime?: string }. No auth/session
// param — pure presentational, 0 query (vế ⑥).

type Props = {
  /** Hard-nav refresh link — route is force-dynamic, no client refetch needed. */
  refreshHref: string;
  /** HH:MM:SS display string. Server-computed by caller (no client Date() — SSR-stable). */
  lastSyncTime: string;
};

export default function PageFooter({ refreshHref, lastSyncTime }: Props) {
  return (
    <footer
      style={{
        marginTop: 24,
        paddingTop: 'var(--sp-14px, 14px)',
        borderTop: '1px solid var(--dv2-border)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        flexWrap: 'wrap',
      }}
    >
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 16 }}>
        <span
          style={{
            fontSize: 13,
            fontWeight: 'var(--weight-brand, 750)',
            letterSpacing: '-0.01em',
            background: 'var(--dv2-brand-grad-footer)',
            WebkitBackgroundClip: 'text',
            backgroundClip: 'text',
            color: 'transparent',
          }}
        >
          Lucky CRM
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-14px, 14px)', fontSize: 12, fontWeight: 500 }}>
          <a href="/help" style={{ color: 'var(--dv2-link-mute)', textDecoration: 'none' }}>
            Trợ giúp
          </a>
          <a href="/docs" style={{ color: 'var(--dv2-link-mute)', textDecoration: 'none' }}>
            Tài liệu
          </a>
          <a href="/help/shortcuts" style={{ color: 'var(--dv2-link-mute)', textDecoration: 'none' }}>
            Phím tắt
          </a>
        </span>
      </span>
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          fontSize: 11,
          fontWeight: 500,
          color: 'var(--dv2-fg-mute)',
          background: 'var(--dv2-surface)',
          border: '1px solid var(--dv2-border)',
          borderRadius: 999,
          padding: '4px 12px',
        }}
      >
        <span
          style={{
            width: 6,
            height: 6,
            borderRadius: '50%',
            background: 'var(--dv2-live-dot)',
            boxShadow: 'var(--dv2-sync-dot-ring)',
          }}
        />
        <span>Đồng bộ lần cuối</span>
        <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--dv2-mono-fg)' }}>
          {lastSyncTime}
        </span>
        <span style={{ color: 'var(--dv2-mid-dot)' }}>·</span>
        <a
          href={refreshHref}
          style={{
            color: 'var(--dv2-refresh-fg)',
            fontWeight: 600,
            textDecoration: 'none',
            fontSize: 11,
          }}
        >
          Làm mới
        </a>
      </span>
    </footer>
  );
}
