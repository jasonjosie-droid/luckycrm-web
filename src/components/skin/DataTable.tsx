'use client';

import { ReactNode, useMemo } from 'react';
import { Icon } from '@/components/shell/icons';

// K5b V1 · Native HTML table + Tailwind DataTable per D316 clause 5.
// KISS: no @tanstack/react-table dep (D272 registry + ARCH §5 nhà chung · MASTER ACK approved).
// Consumes ONLY Tier 2 semantic tokens.
//
// Skin contract:
//   - card frame (bg-surface-panel + border-decorative + rounded-lg)
//   - colored thead (bg-surface-raised · text-secondary uppercase)
//   - row lift hover (bg-surface-raised)
//   - avatar cell slot (column.render can return avatar+text composite)
//   - custom checkbox (rounded · focus:ring-focus)
//   - aria-sort on sortable columns (a11y from V1)
//   - keyboard nav via native TAB + Enter on th button
//   - NO backdrop-filter (perf)

export type SortDir = 'asc' | 'desc';

export type Column<T> = {
  key: string;
  header: ReactNode;
  render?: (row: T, index: number) => ReactNode;
  sortKey?: string;
  className?: string;
  headerClassName?: string;
  width?: string;
};

type Props<T> = {
  columns: Column<T>[];
  rows: T[];
  getRowKey: (row: T) => string | number;
  sortKey?: string | null;
  sortDir?: SortDir;
  onSort?: (key: string) => void;
  selection?: Set<string | number>;
  onSelectionChange?: (next: Set<string | number>) => void;
  emptyState?: ReactNode;
  onRowClick?: (row: T) => void;
  className?: string;
  caption?: string;
};

function ariaSortFor(active: boolean, dir?: SortDir): 'ascending' | 'descending' | 'none' {
  if (!active) return 'none';
  return dir === 'asc' ? 'ascending' : 'descending';
}

export default function DataTable<T>({
  columns,
  rows,
  getRowKey,
  sortKey,
  sortDir = 'asc',
  onSort,
  selection,
  onSelectionChange,
  emptyState,
  onRowClick,
  className,
  caption,
}: Props<T>) {
  const rowKeys = useMemo(() => rows.map(getRowKey), [rows, getRowKey]);
  const allSelected = selection && rowKeys.length > 0 && rowKeys.every((k) => selection.has(k));
  const someSelected = selection && rowKeys.some((k) => selection.has(k));

  const toggleAll = () => {
    if (!onSelectionChange || !selection) return;
    if (allSelected) {
      const next = new Set(selection);
      rowKeys.forEach((k) => next.delete(k));
      onSelectionChange(next);
    } else {
      const next = new Set(selection);
      rowKeys.forEach((k) => next.add(k));
      onSelectionChange(next);
    }
  };

  const toggleRow = (k: string | number) => {
    if (!onSelectionChange || !selection) return;
    const next = new Set(selection);
    if (next.has(k)) next.delete(k);
    else next.add(k);
    onSelectionChange(next);
  };

  const showChecks = !!selection && !!onSelectionChange;

  return (
    <div className={`bg-surface-panel border border-decorative rounded-lg overflow-hidden ${className ?? ''}`}>
      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead className="bg-surface-raised text-secondary uppercase text-xs tracking-wide">
            <tr>
              {showChecks && (
                <th scope="col" className="px-3 py-3 w-8">
                  <input
                    type="checkbox"
                    aria-label="Select all"
                    checked={!!allSelected}
                    ref={(el) => {
                      if (el) el.indeterminate = !!someSelected && !allSelected;
                    }}
                    onChange={toggleAll}
                    className="rounded border-input focus:ring-2 focus:ring-focus"
                  />
                </th>
              )}
              {columns.map((col) => {
                const sortable = !!col.sortKey && !!onSort;
                const active = sortable && sortKey === col.sortKey;
                return (
                  <th
                    key={col.key}
                    scope="col"
                    aria-sort={sortable ? ariaSortFor(active, sortDir) : undefined}
                    style={col.width ? { width: col.width } : undefined}
                    className={`px-3 py-3 font-semibold ${col.headerClassName ?? ''}`}
                  >
                    {sortable ? (
                      <button
                        type="button"
                        onClick={() => onSort!(col.sortKey!)}
                        className="inline-flex items-center gap-1 hover:text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded"
                      >
                        {col.header}
                        {active && (
                          <span aria-hidden="true" className="inline-flex">
                            <Icon name={sortDir === 'asc' ? 'expand_less' : 'expand_more'} size={12} />
                          </span>
                        )}
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-subtle">
            {rows.length === 0 && (
              <tr>
                <td colSpan={columns.length + (showChecks ? 1 : 0)} className="px-3 py-8">
                  {emptyState ?? <p className="text-center text-secondary">Chưa có dữ liệu.</p>}
                </td>
              </tr>
            )}
            {rows.map((row, index) => {
              const k = getRowKey(row);
              const isSelected = selection?.has(k) ?? false;
              return (
                <tr
                  key={k}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={`${onRowClick ? 'cursor-pointer' : ''} transition-colors motion-reduce:transition-none ${
                    isSelected ? 'bg-nav-active/40' : 'hover:bg-surface-raised'
                  }`}
                >
                  {showChecks && (
                    <td className="px-3 py-3 w-8" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        aria-label={`Select row ${k}`}
                        checked={isSelected}
                        onChange={() => toggleRow(k)}
                        className="rounded border-input focus:ring-2 focus:ring-focus"
                      />
                    </td>
                  )}
                  {columns.map((col) => (
                    <td key={col.key} className={`px-3 py-3 text-primary ${col.className ?? ''}`}>
                      {col.render ? col.render(row, index) : ((row as Record<string, unknown>)[col.key] as ReactNode) ?? ''}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
