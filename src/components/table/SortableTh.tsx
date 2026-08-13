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
  return (
    <th
      onClick={() => onToggle(sortId)}
      className={className}
      style={{ cursor: 'pointer', userSelect: 'none' }}
      title="Click để sort"
    >
      {label}
      {active && (
        <span style={{ marginLeft: 4, display: 'inline-flex' }}>
          <Icon name={activeDir === 'asc' ? 'expand_less' : 'expand_more'} size={10} />
        </span>
      )}
    </th>
  );
}
