// K-ADS-SCANNER-UX-EXTRACT · CP-2 · shared style objects (moved from AdsScannerClient.tsx monolith).
// Behavior-preserve: identical CSSProperties, no rename. CP-3 D357 palette will update chip/chipActive
// (moved to shared StatusChipRow in src/components/filter-chips/).

import type { CSSProperties } from 'react';

export const panel: CSSProperties = { background: 'white', border: '1px solid var(--border-decorative)', borderRadius: 8, padding: 'var(--sp-5)' };
export const sectionTitle: CSSProperties = { fontSize: 13, fontWeight: 600, marginBottom: 'var(--sp-3)', color: 'var(--status-good-fg)', textTransform: 'uppercase', letterSpacing: 'var(--ls-normal)' };
export const inp: CSSProperties = { padding: 'var(--sp-2b) var(--sp-3)', border: '1px solid var(--border-decorative)', borderRadius: 4, fontSize: 13 };
export const btn: CSSProperties = { padding: 'var(--sp-3) var(--sp-4)', background: 'var(--surface-raised)', color: 'var(--text-primary)', border: '1px solid var(--border-decorative)', borderRadius: 4, cursor: 'pointer', fontSize: 13, fontWeight: 500, textDecoration: 'none', display: 'inline-block' };
export const btnPrimary: CSSProperties = { ...btn, background: 'var(--badge-good-bg)', color: 'white', border: '1px solid var(--status-good-fg)' };
export const btnDanger: CSSProperties = { ...btn, background: 'var(--badge-bad-bg)', color: 'white', border: '1px solid var(--status-bad-fg)' };
export const btnDisabled: CSSProperties = { ...btn, background: 'var(--border-decorative)', color: 'var(--text-secondary)', cursor: 'not-allowed', pointerEvents: 'none' };
export const btnSm: CSSProperties = { ...btn, padding: 'var(--sp-2) var(--sp-3)', fontSize: 12 };
export const muted: CSSProperties = { color: 'var(--text-secondary)', fontSize: 12 };
export const th: CSSProperties = { padding: 'var(--sp-3) var(--sp-2b)', textAlign: 'left', fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' };
export const td: CSSProperties = { padding: 'var(--sp-2b)', verticalAlign: 'middle' };
// D366 · cell baseline 14 (was 12) · font-mono replaced by tabular-nums on
// numeric columns per D366 GUARD; column-family coherence stays for dates.
export const tableStyle: CSSProperties = { width: '100%', borderCollapse: 'collapse', fontSize: 14 };
export const tableHead: CSSProperties = { background: 'var(--surface-page)' };
export const emptyRow: CSSProperties = { padding: 'var(--sp-6)', textAlign: 'center', color: 'var(--text-secondary)' };
export const chip: CSSProperties = { padding: 'var(--sp-1) var(--sp-3)', fontSize: 11, background: 'var(--surface-raised)', border: '1px solid var(--border-decorative)', borderRadius: 'var(--radius-box)', cursor: 'pointer', color: 'var(--text-primary)' };
export const chipActive: CSSProperties = { ...chip, background: 'var(--badge-good-bg)', color: 'white', border: '1px solid var(--status-good-fg)' };
