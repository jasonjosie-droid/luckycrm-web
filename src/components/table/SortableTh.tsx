'use client';

import { Icon } from '@/components/shell/icons';

export type SortDir = 'asc' | 'desc';

type Props = {
  label: string;
  sortId: string;
  activeKey: string | null;
  activeDir: SortDir;
  onToggle: (key: string) => void;
  className?: string;
};

export default function SortableTh({
  label,
  sortId,
  activeKey,
  activeDir,
  onToggle,
  className,
}: Props) {
  const active = activeKey === sortId;
  // K5b V3 · a11y aria-sort per D294. Keyboard: Enter/Space triggers sort via native button semantics inside th.
  const ariaSort: 'ascending' | 'descending' | 'none' = active ? (activeDir === 'asc' ? 'ascending' : 'descending') : 'none';
  return (
    <th
      aria-sort={ariaSort}
      className={className}
      style={{ userSelect: 'none' }}
    >
      <button
        type="button"
        onClick={() => onToggle(sortId)}
        title="Click để sort"
        className="focus:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded-field"
        style={{
          display: 'inline-flex', alignItems: 'center', gap: 4,
          border: 0, background: 'transparent', padding: 0, cursor: 'pointer',
          color: 'inherit', font: 'inherit',
        }}
      >
        {label}
        {active && (
          <span aria-hidden="true" style={{ display: 'inline-flex' }}>
            <Icon name={activeDir === 'asc' ? 'expand_less' : 'expand_more'} size={10} />
          </span>
        )}
      </button>
    </th>
  );
}
