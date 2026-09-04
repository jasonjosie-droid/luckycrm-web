'use client';

import { useMemo } from 'react';
import { Icon } from '@/components/shell/icons';
import {
  FIELD_REGISTRY, REGISTRY_BY_KEY, CATEGORY_ORDER, CATEGORY_LABEL,
  partitionExtRawKeys, serverOnlyPresent, type FieldCategory, type FieldMeta,
} from '@/lib/field-registry';
import { fmtMoney, fmtNumber, fmtPct } from '@/lib/format';
import { useCurrencyMode } from '@/lib/currency-mode';

// v1.0.114 — Auto-render mọi field từ extRaw dựa trên field-registry.
// Groups theo category, renderer đúng type. Field ext sent mà registry chưa
// biết → hiện ở section "Unknown fields" (clue để add vào registry).
// AU3 (2026-08-02) — respects global currency mode (native / usd).

type ExtRaw = Record<string, unknown>;

function money(v: unknown, currency: string | null): string {
  if (v == null || v === '') return '—';
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return '—';
  return fmtMoney(n, currency);
}
function number(v: unknown): string {
  if (v == null || v === '') return '—';
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return '—';
  return fmtNumber(n);
}
function percent(v: unknown): string {
  if (v == null || v === '') return '—';
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return '—';
  return fmtPct(n);
}
function msDate(v: unknown): string {
  if (v == null || v === '') return '—';
  const n = typeof v === 'string' ? Number(v) : (typeof v === 'number' ? v : NaN);
  if (!Number.isFinite(n) || n < 1_000_000_000_000) return String(v);
  try { return new Date(n).toLocaleString('vi-VN'); } catch { return String(v); }
}
function isoDate(v: unknown): string {
  if (v == null || v === '') return '—';
  try { return new Date(String(v)).toLocaleString('vi-VN'); } catch { return String(v); }
}
function periodStr(v: unknown): string {
  if (v == null || typeof v !== 'object') return '—';
  const p = v as Record<string, unknown>;
  const y = p.year ?? p['1']; const m = p.month ?? p['2'];
  if (!y) return '—';
  return `${String(m || '?').toString().padStart(2, '0')}/${y}`;
}
function cardStr(v: unknown): string {
  if (v == null || typeof v !== 'object') return '—';
  const c = v as Record<string, unknown>;
  const brand = c.brand ?? c.type;
  const last4 = c.last4;
  if (!brand && !last4) return '—';
  return `${brand || ''} •••• ${last4 || '----'}`;
}

function renderValue(meta: FieldMeta, v: unknown, currency: string | null): React.ReactNode {
  if (v === null || v === undefined) return <span className="muted">—</span>;
  switch (meta.render) {
    case 'money':     return <span className="font-mono">{money(v, currency)}</span>;
    // billings-usd (2026-08-02) — force USD symbol regardless of account.currency
    case 'money-usd': return <span className="font-mono">{money(v, 'USD')}</span>;
    // billings-usd — Wise mid-market rate (8-decimal precision, no currency symbol)
    case 'rate': {
      const n = typeof v === 'number' ? v : Number(v);
      if (!Number.isFinite(n)) return <span className="muted">—</span>;
      return <span className="font-mono text-xs">{n.toFixed(8)}</span>;
    }
    case 'number':    return <span className="font-mono">{number(v)}</span>;
    case 'percent':   return <span className="font-mono">{percent(v)}</span>;
    case 'text':      return <span>{String(v) || '—'}</span>;
    case 'mono':      return <span className="font-mono text-xs">{String(v)}</span>;
    case 'bool':      return <span className={String(v) === 'true' || v === true ? 'font-mono' : 'muted'}>{v === true ? 'Yes' : v === false ? 'No' : String(v)}</span>;
    case 'card':      return <span className="text-sm">{cardStr(v)}</span>;
    case 'lastTx': {
      if (!v || typeof v !== 'object') return <span className="muted">—</span>;
      const tx = v as Record<string, unknown>;
      const date = tx.date;
      const amount = tx.amount;
      const type = tx.type;
      return (
        <div className="text-sm">
          <div className="font-mono">{money(amount, currency)}</div>
          {typeof date === 'string' && <div className="muted text-xs">{date}{typeof type === 'string' ? ` · ${type}` : ''}</div>}
        </div>
      );
    }
    case 'ms-date':   return <span className="text-xs muted">{msDate(v)}</span>;
    case 'iso-date':  return <span className="text-xs muted">{isoDate(v)}</span>;
    case 'period':    return <span className="font-mono">{periodStr(v)}</span>;
    case 'chip-list': {
      const arr = Array.isArray(v) ? v : [];
      if (arr.length === 0) return <span className="muted">—</span>;
      return (
        <div className="flex flex-wrap gap-1">
          {arr.slice(0, 20).map((it, i) => (
            <span key={i} className="text-xs" style={{ background: 'var(--surface)', padding: '2px 6px', borderRadius: 4, border: '1px solid var(--border-decorative)' }}>
              {String(it)}
            </span>
          ))}
          {arr.length > 20 && <span className="text-xs muted">+{arr.length - 20} more</span>}
        </div>
      );
    }
    case 'array-count': {
      const arr = Array.isArray(v) ? v : [];
      if (arr.length === 0) return <span className="muted">0 items</span>;
      return (
        <details>
          <summary className="cursor-pointer text-sm font-mono">{arr.length} items</summary>
          <pre className="text-xs mt-2" style={{ overflow: 'auto', maxHeight: 320, background: 'var(--surface)', padding: 8, borderRadius: 4 }}>
            {JSON.stringify(arr.slice(0, 50), null, 2)}
          </pre>
        </details>
      );
    }
    case 'json':
    default:
      return (
        <details>
          <summary className="cursor-pointer text-xs muted">Object</summary>
          <pre className="text-xs mt-2" style={{ overflow: 'auto', maxHeight: 240, background: 'var(--surface)', padding: 8, borderRadius: 4 }}>
            {JSON.stringify(v, null, 2)}
          </pre>
        </details>
      );
  }
}

// AU3 (2026-08-02) — swap native money field to USD sibling when mode=usd.
// Returns { meta, value } where meta.render becomes 'money-usd' if swap applied.
// If USD value null (Wise fail), returns null → caller falls back to native.
function swapToUsd(meta: FieldMeta, typed: Record<string, unknown>): { meta: FieldMeta; value: unknown } | null {
  if (!meta.usdCounterpart) return null;
  const usdSibling = REGISTRY_BY_KEY[meta.usdCounterpart];
  if (!usdSibling?.typedColumn) return null;
  const usdVal = typed[usdSibling.typedColumn];
  if (usdVal == null) return null;
  return {
    meta: { ...meta, label: meta.label, render: 'money-usd' },
    value: usdVal,
  };
}

export default function AutoStats({
  extRaw,
  typed,
  currency,
}: {
  extRaw: ExtRaw | null | undefined;
  typed: Record<string, unknown>;
  currency: string | null;
}) {
  const { mode } = useCurrencyMode();

  const grouped = useMemo(() => {
    const byCategory = new Map<FieldCategory, Array<{ meta: FieldMeta; value: unknown }>>();
    let unknown: string[] = [];

    // Step 1 — fields present in extRaw (from extension payload)
    if (extRaw) {
      const p = partitionExtRawKeys(extRaw);
      unknown = p.unknown;
      for (const meta of p.known) {
        if (meta.hidden) continue;
        const val = meta.typedColumn ? (typed[meta.typedColumn] ?? extRaw[meta.key]) : extRaw[meta.key];

        // AU3 — swap native money → USD sibling when mode=usd and USD available.
        let row = { meta, value: val };
        if (mode === 'usd' && meta.render === 'money' && meta.usdCounterpart) {
          const swapped = swapToUsd(meta, typed);
          if (swapped) row = swapped;
          // else: fall through to native render (Wise fail → native fallback)
        }

        if (!byCategory.has(row.meta.category)) byCategory.set(row.meta.category, []);
        byCategory.get(row.meta.category)!.push(row);
      }
    }

    // Step 2 — billings-usd (2026-08-02): also include serverOnly fields whose typed value
    // is non-null (backend-computed, don't exist in extRaw).
    // AU3 — behaviour depends on mode:
    //   mode=native: hide serverOnly USD amounts entirely (clean native view).
    //                keep convRateUsd/convRateAt hidden too (USD-context metadata).
    //   mode=usd:    hide money-usd rows (already swapped from native above);
    //                keep convRateUsd + convRateAt (rate metadata for USD context).
    const serverFields = serverOnlyPresent(typed);
    const alreadyIncludedKeys = new Set<string>();
    for (const rows of byCategory.values()) for (const r of rows) alreadyIncludedKeys.add(r.meta.key);
    for (const meta of serverFields) {
      if (meta.hidden || alreadyIncludedKeys.has(meta.key)) continue;
      // AU3 mode gate for serverOnly rows:
      if (mode === 'native') continue; // hide all serverOnly USD context in native mode
      if (mode === 'usd' && meta.render === 'money-usd') continue; // swap already handled
      // Remaining: mode=usd + (rate | iso-date) → show as USD-context metadata
      const val = typed[meta.typedColumn!];
      if (!byCategory.has(meta.category)) byCategory.set(meta.category, []);
      byCategory.get(meta.category)!.push({ meta, value: val });
    }

    return { byCategory, unknown };
  }, [extRaw, typed, mode]);

  // billings-usd (2026-08-02) — allow render if either extRaw has data OR serverOnly fields present
  const hasAnyData = (extRaw && Object.keys(extRaw).length > 0) || grouped.byCategory.size > 0;
  if (!hasAnyData) {
    return (
      <div className="card p-4 mb-6 muted text-sm">
        Chưa có ext raw payload — ext v1.0.113+ chưa gửi (reload extension).
      </div>
    );
  }

  return (
    <div className="space-y-4 mb-6">
      {CATEGORY_ORDER.map((cat) => {
        const rows = grouped.byCategory.get(cat);
        if (!rows || rows.length === 0) return null;
        return (
          <div key={cat} className="card overflow-hidden">
            <div className="px-4 py-2 font-semibold text-sm" style={{ borderBottom: '1px solid var(--border-decorative)', background: 'var(--surface)' }}>
              {CATEGORY_LABEL[cat]} <span className="muted font-normal">· {rows.length} field</span>
              {cat === 'money' && mode === 'usd' && <span className="muted font-normal text-xs ml-2">· USD frozen</span>}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-0" style={{ borderTop: 0 }}>
              {rows.map(({ meta, value }) => (
                <div key={meta.key} className="px-4 py-3" style={{ borderRight: '1px solid var(--border-decorative)', borderBottom: '1px solid var(--border-decorative)' }}>
                  <div className="muted text-xs uppercase tracking-wide flex items-center gap-1" title={meta.hint || undefined}>
                    <span>{meta.label}</span>
                    {meta.typedColumn && <span title="Typed column" style={{ color: 'var(--muted)', fontSize: 10 }}><Icon name="star" size={9} /></span>}
                  </div>
                  <div className="mt-1 text-sm">
                    {renderValue(meta, value, currency)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })}

      {grouped.unknown.length > 0 && (
        <div className="card overflow-hidden">
          {/* L4 fix (2026-08-03): was hardcoded warning-yellow bg/fg — violated
              Jason's palette rule (no yellow/orange, only white/gray/black + fire
              accent for status) AND broke dark theme (low contrast). Now uses
              --surface + red-tinted --ink to match the existing red-accent status
              badges elsewhere; both themes respect the token. */}
          <div className="px-4 py-2 font-semibold text-sm" style={{ borderBottom: '1px solid var(--border-decorative)', background: 'var(--surface)', color: 'var(--data-neg)' }}>
            <Icon name="warning" size={13} className="inline-block align-[-2px] mr-1" /> Unknown fields ({grouped.unknown.length}) — chưa có trong Field Registry
          </div>
          <div className="p-3 text-xs">
            <div className="muted mb-2">Ext gửi các field này nhưng registry chưa mô tả — cần add row vào <code>src/lib/field-registry.ts</code>:</div>
            <div className="flex flex-wrap gap-1">
              {grouped.unknown.map((k) => (
                <span key={k} className="font-mono" style={{ background: 'var(--surface)', padding: '2px 6px', borderRadius: 4, border: '1px solid var(--border-decorative)' }}>
                  {k}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
