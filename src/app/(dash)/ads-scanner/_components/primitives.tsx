// K-ADS-SCANNER-UX-EXTRACT · CP-2 · small display primitives (moved from AdsScannerClient.tsx).
// Behavior-preserve: identical JSX + style objects.

'use client';

import { Icon } from '@/components/shell/icons';
import { td } from './styles';

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}>
      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' }}>{label}</span>
      {children}
    </label>
  );
}

export function TabBtn({ active, onClick, children, disabled = false }: { active: boolean; onClick: () => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      style={{
        padding: 'var(--sp-3) var(--sp-4)',
        background: active ? 'var(--badge-good-bg)' : 'transparent',
        color: active ? 'white' : disabled ? 'var(--text-secondary)' : 'var(--text-primary)',
        border: 0,
        borderBottom: active ? '2px solid var(--badge-good-bg)' : '2px solid transparent',
        fontWeight: active ? 700 : 500,
        cursor: disabled ? 'not-allowed' : 'pointer',
        fontSize: 13,
        borderRadius: 4,
        opacity: disabled ? 0.6 : 1,
      }}
    >
      {children}
    </button>
  );
}

export function FormatBadge({ f }: { f: string }) {
  const map: Record<string, string> = { text: 'var(--action-quiet-bg)', image: 'var(--status-warn-bg)', video: 'var(--status-warn-bg)' };
  const fg: Record<string, string> = { text: 'var(--action-primary-bg-hover)', image: 'var(--chart-series-6)', video: 'var(--status-warn-fg)' };
  return (
    <span style={{ padding: 'var(--sp-1) var(--sp-2b)', borderRadius: 4, background: map[f] || 'var(--border-decorative)', color: fg[f] || 'var(--text-primary)', fontSize: 11, fontWeight: 600 }}>
      {f?.toUpperCase()}
    </span>
  );
}

export function SessionStatusBadge({ status }: { status: string }) {
  const map: Record<string, { bg: string; fg: string }> = {
    running: { bg: 'var(--action-quiet-bg)', fg: 'var(--action-primary-bg-hover)' },
    done: { bg: 'var(--status-good-bg)', fg: 'var(--status-good-fg)' },
    cancelled: { bg: 'var(--status-warn-bg)', fg: 'var(--status-warn-fg)' },
    error: { bg: 'var(--status-bad-bg)', fg: 'var(--status-bad-fg)' },
    paused: { bg: 'var(--surface-sunken)', fg: 'var(--text-primary)' },
  };
  const s = map[status] || { bg: 'var(--surface-sunken)', fg: 'var(--text-primary)' };
  return (
    <span style={{ padding: 'var(--sp-1) var(--sp-3)', borderRadius: 4, background: s.bg, color: s.fg, fontSize: 11, fontWeight: 600 }}>
      {status}
    </span>
  );
}

export function CreativeIdCell({ id, firstShown }: { id: string | null | undefined; firstShown: string | null | undefined }) {
  if (!id) return <span style={{ color: 'var(--text-secondary)' }}>—</span>;
  const isNew = firstShown ? (Date.now() - new Date(firstShown).getTime()) < 7 * 24 * 60 * 60 * 1000 : false;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
      {/* D366 · keep font-mono on 22-char creativeId for cross-row char alignment */}
      <span className="font-mono text-sm">{id}</span>
      <button
        type="button"
        onClick={() => navigator.clipboard.writeText(id).catch(() => {})}
        title="Copy Creative ID"
        style={{ padding: 'var(--sp-1)', background: 'transparent', border: 0, cursor: 'pointer', color: 'var(--text-secondary)' }}
      >
        <Icon name="content_copy" size={11} />
      </button>
      {isNew && (
        <span style={{ padding: 'var(--sp-0) var(--sp-2)', background: 'var(--status-good-bg)', color: 'var(--status-good-fg)', fontSize: 'var(--type-2xs)', fontWeight: 600, borderRadius: 'var(--radius-selector)' }}>
          Mới
        </span>
      )}
    </span>
  );
}

export function OpenCreativeBtn({ advertiserId, creativeId, imageUrl }: { advertiserId: string; creativeId: string | null | undefined; imageUrl: string | null | undefined }) {
  const href = creativeId
    ? `https://adstransparency.google.com/advertiser/${encodeURIComponent(advertiserId)}/creative/${encodeURIComponent(creativeId)}`
    : (imageUrl && /^https?:\/\//i.test(imageUrl) ? imageUrl : null);
  if (!href) return <span style={{ color: 'var(--text-secondary)' }}>—</span>;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title="Mở creative trên Google Ads Transparency"
      style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-1)', padding: 'var(--sp-1) var(--sp-3)', background: 'var(--surface-raised)', color: 'var(--text-primary)', border: '1px solid var(--border-decorative)', borderRadius: 4, fontSize: 11, textDecoration: 'none' }}
    >
      <Icon name="open_in_new" size={11} /> Mở
    </a>
  );
}

// Keep td export accessible for consumers that need cell styling; re-export for convenience.
export { td };
