// K-ADS-SCANNER-UX-EXTRACT · O2 OUTBOUND · generic parent/child accordion table view.
//
// Consumers: Ads Scanner AdvertisersAccordionView (mode=domain view=advertisers) —
// first caller. Future consumers: affiliate offers refCode variants under parent offer,
// employee > CID hierarchy, any group-by table view.
//
// Contract:
//   - `parents` shown as rows; parent tr rendered by caller via `renderParentRow`.
//     Caller wires the chevron button aria-expanded + onToggle from the ctx callback.
//   - `fetchChildren(parent)` lazily loads on first expand.
//   - `renderChildRow(child, parent)` returns a `<tr key={...}>` per child (caller supplies key).
//   - Global "Mở rộng tất cả" / "Thu gọn tất cả" toolbar (H10 aria-pressed).
//   - `persistExpandKey?` — optional localStorage key; when omitted, expand state
//     resets between mounts (Ads Scanner default per Q92 A "semantic reset per scan").

'use client';

import { Fragment, useCallback, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Icon } from '@/components/shell/icons';

export type AccordionParentCtx = {
  isExpanded: boolean;
  onToggle: () => void;
  parentId: string;
  childRegionId: string;
};

export type AccordionListViewProps<TParent, TChild> = {
  parents: ReadonlyArray<TParent>;
  keyOfParent: (p: TParent) => string;
  fetchChildren: (parent: TParent) => Promise<ReadonlyArray<TChild>>;
  renderParentRow: (parent: TParent, ctx: AccordionParentCtx) => ReactNode;
  renderChildRow: (child: TChild, parent: TParent) => ReactNode;
  childColSpan: number;
  // Caller-supplied <colgroup> for the parent table — lets a sibling header
  // table declared outside AccordionListView pin the same column widths so
  // the two tables read as one grid (A4 alignment fix).
  renderParentColgroup?: () => ReactNode;
  // Caller-supplied <thead> for the child table (dropped implicitly before —
  // Jason's "không thấy các header cho các cột dữ liệu đó" complaint).
  renderChildHeader?: () => ReactNode;
  // Override the child table's style (default drops the surface-sunken tint
  // per Jason's "tô màu xám khó nhìn" complaint — inherit panel background).
  childTableStyle?: CSSProperties;
  emptyChildText?: string;
  loadingChildText?: string;
  emptyParentContent?: ReactNode;
  toolbarLabel?: { expandAll: string; collapseAll: string };
  persistExpandKey?: string;
};

type ChildrenState<TChild> =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; rows: ReadonlyArray<TChild> }
  | { status: 'error'; message: string };

export function AccordionListView<TParent, TChild>({
  parents,
  keyOfParent,
  fetchChildren,
  renderParentRow,
  renderChildRow,
  childColSpan,
  renderParentColgroup,
  renderChildHeader,
  childTableStyle,
  emptyChildText = 'Không có mục con.',
  loadingChildText = 'Đang tải…',
  emptyParentContent = 'Không có mục nào.',
  toolbarLabel = { expandAll: 'Mở rộng tất cả', collapseAll: 'Thu gọn tất cả' },
  persistExpandKey,
}: AccordionListViewProps<TParent, TChild>) {
  const [expanded, setExpanded] = useState<Set<string>>(() => {
    if (!persistExpandKey || typeof window === 'undefined') return new Set();
    try {
      const raw = window.localStorage.getItem(persistExpandKey);
      if (!raw) return new Set();
      return new Set(JSON.parse(raw) as string[]);
    } catch { return new Set(); }
  });
  const [childrenMap, setChildrenMap] = useState<Map<string, ChildrenState<TChild>>>(new Map());

  useEffect(() => {
    if (!persistExpandKey || typeof window === 'undefined') return;
    try { window.localStorage.setItem(persistExpandKey, JSON.stringify([...expanded])); } catch { /* noop */ }
  }, [persistExpandKey, expanded]);

  const loadChildren = useCallback(async (parent: TParent) => {
    const key = keyOfParent(parent);
    setChildrenMap((m) => { const n = new Map(m); n.set(key, { status: 'loading' }); return n; });
    try {
      const rows = await fetchChildren(parent);
      setChildrenMap((m) => { const n = new Map(m); n.set(key, { status: 'ready', rows }); return n; });
    } catch (err) {
      setChildrenMap((m) => { const n = new Map(m); n.set(key, { status: 'error', message: err instanceof Error ? err.message : String(err) }); return n; });
    }
  }, [fetchChildren, keyOfParent]);

  const toggle = useCallback((parent: TParent) => {
    const key = keyOfParent(parent);
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
        if (!childrenMap.has(key)) void loadChildren(parent);
      }
      return next;
    });
  }, [keyOfParent, childrenMap, loadChildren]);

  const allExpanded = parents.length > 0 && parents.every((p) => expanded.has(keyOfParent(p)));

  const expandAll = () => {
    const next = new Set<string>();
    for (const p of parents) {
      const key = keyOfParent(p);
      next.add(key);
      if (!childrenMap.has(key)) void loadChildren(p);
    }
    setExpanded(next);
  };
  const collapseAll = () => setExpanded(new Set());

  return (
    <>
      <div style={{ display: 'flex', gap: 'var(--sp-2)', marginBottom: 'var(--sp-3)' }}>
        <button type="button" onClick={expandAll} aria-pressed={allExpanded} style={toolbarButtonStyle}>
          <Icon name="expand_more" size={12} /> {toolbarLabel.expandAll}
        </button>
        <button type="button" onClick={collapseAll} aria-pressed={!expanded.size} style={toolbarButtonStyle}>
          <Icon name="expand_less" size={12} /> {toolbarLabel.collapseAll}
        </button>
      </div>
      {parents.length === 0
        ? <div style={{ padding: 'var(--sp-6)', textAlign: 'center', color: 'var(--text-secondary)' }}>{emptyParentContent}</div>
        : (
          <table className="lp-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, tableLayout: 'fixed' }}>
            {renderParentColgroup?.()}
            <tbody>
              {parents.map((p) => {
                const key = keyOfParent(p);
                const parentId = `acc-parent-${key}`;
                const childRegionId = `acc-child-${key}`;
                const isExpanded = expanded.has(key);
                const state = childrenMap.get(key);
                return (
                  <Fragment key={key}>
                    {renderParentRow(p, { isExpanded, onToggle: () => toggle(p), parentId, childRegionId })}
                    {isExpanded && (
                      <tr id={childRegionId} role="region" aria-labelledby={parentId}>
                        <td colSpan={childColSpan} style={{ padding: 0 }}>
                          {(!state || state.status === 'loading') && (
                            <div style={childInfoStyle}>{loadingChildText}</div>
                          )}
                          {state?.status === 'error' && (
                            <div style={{ ...childInfoStyle, color: 'var(--status-bad-fg)' }}>Lỗi: {state.message}</div>
                          )}
                          {state?.status === 'ready' && state.rows.length === 0 && (
                            <div style={childInfoStyle}>{emptyChildText}</div>
                          )}
                          {state?.status === 'ready' && state.rows.length > 0 && (
                            <table className="lp-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, ...(childTableStyle ?? {}) }}>
                              {renderChildHeader?.()}
                              <tbody>
                                {state.rows.map((c) => renderChildRow(c, p))}
                              </tbody>
                            </table>
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        )}
    </>
  );
}

const toolbarButtonStyle = {
  display: 'inline-flex' as const,
  alignItems: 'center' as const,
  gap: 'var(--sp-2)',
  padding: 'var(--sp-2) var(--sp-3)',
  fontSize: 11,
  background: 'var(--surface-panel)',
  color: 'var(--text-primary)',
  border: '1px solid var(--border-decorative)',
  borderRadius: 4,
  cursor: 'pointer' as const,
};

const childInfoStyle = {
  padding: 'var(--sp-4)',
  textAlign: 'center' as const,
  color: 'var(--text-secondary)',
  background: 'var(--surface-sunken)',
};
