// K-ADS-SCANNER-UX-EXTRACT · O1 OUTBOUND · generic multi-select picker panel.
//
// Consumers: OfferPicker (mode=domain · fetch offers) + SpyHubPicker (mode=advertiser ·
// fetch SpyAdvertiser). Future consumers: any LKCRM surface needing multi-select
// from a remote list with typeahead + "add N to paste".
//
// Contract:
//   - `fetchFn(query, {source, scope, signal})` returns list; caller controls URL shape.
//   - `renderRow(item)` returns the visible row content.
//   - `keyOf(item)` supplies stable checkbox key.
//   - `applyLabel(count)` builds the "+ Thêm N" button label.
//   - `onApply(items)` fires when user commits selection.
//   - Loading skeleton 3 rows during fetch (M24 · aria-busy).
//   - Error banner "Không tải được (lỗi X). [Thử lại]" — no silent empty (M24).
//   - Search typeahead debounced client-side.

'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Icon } from '@/components/shell/icons';

export type PickerPanelProps<T> = {
  fetchFn: (input: { query: string; scope?: string; source?: string; signal: AbortSignal }) => Promise<PickerFetchResult<T>>;
  keyOf: (item: T) => string;
  renderRow: (item: T, ctx: { isSelected: boolean; toggle: () => void }) => ReactNode;
  onApply: (items: T[]) => void;
  applyLabel?: (count: number) => string;
  scopeSwitcher?: {
    values: Array<{ v: string; l: string; count?: number }>;
    active: string;
    onChange: (v: string) => void;
  };
  sourceFilter?: {
    values: Array<{ v: string; l: string }>;
    active: string;
    onChange: (v: string) => void;
  };
  searchPlaceholder?: string;
  emptyState?: ReactNode;
  title?: string;
};

export type PickerFetchResult<T> = { items: T[]; total?: number };

type FetchState<T> =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; items: T[]; total?: number }
  | { status: 'error'; message: string };

export function PickerPanel<T>({
  fetchFn,
  keyOf,
  renderRow,
  onApply,
  applyLabel = (n) => `+ Thêm ${n}`,
  scopeSwitcher,
  sourceFilter,
  searchPlaceholder = 'Tìm...',
  emptyState,
  title,
}: PickerPanelProps<T>) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [state, setState] = useState<FetchState<T>>({ status: 'idle' });
  const [attempt, setAttempt] = useState(0);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    setState({ status: 'loading' });
    const ac = new AbortController();
    try {
      const res = await fetchFn({ query, scope: scopeSwitcher?.active, source: sourceFilter?.active, signal: ac.signal });
      setState({ status: 'ready', items: res.items, total: res.total });
    } catch (err) {
      setState({ status: 'error', message: err instanceof Error ? err.message : String(err) });
    }
    return () => ac.abort();
  }, [fetchFn, query, scopeSwitcher?.active, sourceFilter?.active]);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => { void load(); }, 250);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [load, attempt]);

  const toggle = (item: T) => {
    const key = keyOf(item);
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  };

  const items = state.status === 'ready' ? state.items : [];
  const selectedItems = useMemo(() => items.filter((it) => selected.has(keyOf(it))), [items, selected, keyOf]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2b)', padding: 'var(--sp-3)', border: '1px solid var(--border-decorative)', borderRadius: 6, background: 'var(--surface-panel)', minHeight: 240 }}>
      {title && <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>{title}</div>}
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
        <Icon name="search" size={14} />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={searchPlaceholder}
          style={{ flex: 1, padding: 'var(--sp-2) var(--sp-2b)', border: '1px solid var(--border-decorative)', borderRadius: 4, fontSize: 12 }}
        />
      </div>
      {scopeSwitcher && (
        <div role="group" aria-label="Phạm vi" style={{ display: 'flex', gap: 'var(--sp-2)' }}>
          {scopeSwitcher.values.map((s) => (
            <button
              key={s.v}
              type="button"
              onClick={() => scopeSwitcher.onChange(s.v)}
              aria-pressed={scopeSwitcher.active === s.v}
              style={{
                padding: 'var(--sp-1) var(--sp-3)',
                fontSize: 11,
                background: scopeSwitcher.active === s.v ? 'var(--action-primary-bg)' : 'var(--surface-panel)',
                color: scopeSwitcher.active === s.v ? 'var(--action-primary-fg)' : 'var(--text-primary)',
                border: '1px solid ' + (scopeSwitcher.active === s.v ? 'var(--action-primary-bg)' : 'var(--border-decorative)'),
                borderRadius: 4,
                cursor: 'pointer',
              }}
            >
              {s.l}{typeof s.count === 'number' ? ` · ${s.count}` : ''}
            </button>
          ))}
        </div>
      )}
      {sourceFilter && (
        <div style={{ display: 'flex', gap: 'var(--sp-2)', alignItems: 'center' }}>
          <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Nguồn:</span>
          <select
            value={sourceFilter.active}
            onChange={(e) => sourceFilter.onChange(e.target.value)}
            style={{ padding: 'var(--sp-1) var(--sp-2)', fontSize: 11, border: '1px solid var(--border-decorative)', borderRadius: 4 }}
          >
            {sourceFilter.values.map((s) => <option key={s.v} value={s.v}>{s.l}</option>)}
          </select>
        </div>
      )}
      <div aria-busy={state.status === 'loading'} style={{ flex: 1, minHeight: 120, maxHeight: 240, overflowY: 'auto', border: '1px solid var(--border-decorative)', borderRadius: 4 }}>
        {state.status === 'loading' && (
          <div style={{ padding: 'var(--sp-3)' }}>
            {[0, 1, 2].map((i) => (
              <div key={i} className="lp-skeleton" style={{ height: 20, marginBottom: 'var(--sp-2)', background: 'var(--surface-sunken)', borderRadius: 4 }} />
            ))}
          </div>
        )}
        {state.status === 'error' && (
          <div role="alert" style={{ padding: 'var(--sp-3)', color: 'var(--status-bad-fg)', fontSize: 12 }}>
            Không tải được ({state.message}).{' '}
            <button type="button" onClick={() => setAttempt((a) => a + 1)} style={{ textDecoration: 'underline', background: 'transparent', border: 0, color: 'var(--status-bad-fg)', cursor: 'pointer' }}>Thử lại</button>
          </div>
        )}
        {state.status === 'ready' && items.length === 0 && (
          <div style={{ padding: 'var(--sp-3)', fontSize: 12, color: 'var(--text-secondary)' }}>{emptyState ?? 'Không có mục nào.'}</div>
        )}
        {state.status === 'ready' && items.map((item) => {
          const key = keyOf(item);
          const isSelected = selected.has(key);
          return (
            <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)', padding: 'var(--sp-2) var(--sp-3)', borderBottom: '1px solid var(--border-decorative)', cursor: 'pointer' }} onClick={() => toggle(item)}>
              <input
                type="checkbox"
                className="lp-checkbox"
                checked={isSelected}
                readOnly
                onClick={(e) => e.stopPropagation()}
                onChange={() => toggle(item)}
              />
              <div style={{ flex: 1 }}>{renderRow(item, { isSelected, toggle: () => toggle(item) })}</div>
            </div>
          );
        })}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-secondary)' }}>
        <span>Đã chọn: {selected.size}{state.status === 'ready' && typeof state.total === 'number' ? ` / ${state.total}` : ''}</span>
        <button
          type="button"
          disabled={selected.size === 0}
          onClick={() => { onApply(selectedItems); setSelected(new Set()); }}
          style={{
            padding: 'var(--sp-1) var(--sp-3)',
            fontSize: 11,
            background: selected.size === 0 ? 'var(--surface-sunken)' : 'var(--action-primary-bg)',
            color: selected.size === 0 ? 'var(--text-secondary)' : 'var(--action-primary-fg)',
            border: '1px solid ' + (selected.size === 0 ? 'var(--border-decorative)' : 'var(--action-primary-bg)'),
            borderRadius: 4,
            cursor: selected.size === 0 ? 'not-allowed' : 'pointer',
          }}
        >
          {applyLabel(selected.size)}
        </button>
      </div>
    </div>
  );
}
