// K-AFFPROFILE-PAGES-V2 · kỳ 3 · α · Q-AAP-06 phán (a) · β Identity Header inline
//
// Emits `.${variant}-handover-pill` with owner mono avatar + name + "Bàn giao"
// button. `.${variant}-owner-mono` per canvas1 §2.1 shared. Client-only atom —
// button opens picker (β wires onOpenPicker to state · this component just
// renders the pill shape).

'use client';

import { MSIcon } from '@/components/shell/icons';
import type { OwnerRef, Variant } from './types';

export function HandoverPill({
  variant,
  currentOwner,
  onOpenPicker,
  canManage,
}: {
  variant: Variant;
  currentOwner: OwnerRef;
  onOpenPicker: () => void;
  canManage: boolean;
}) {
  const initials = currentOwner.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div className={`${variant}-handover-pill`}>
      <span className={`${variant}-owner-mono`}>{initials || '?'}</span>
      <span>
        Chủ sở hữu · <strong>{currentOwner.name}</strong>
        {currentOwner.role ? ` (${currentOwner.role})` : ''}
      </span>
      {canManage ? (
        <button type="button" onClick={onOpenPicker}>
          <MSIcon name="swap_horiz" size={12} />
          Bàn giao
        </button>
      ) : null}
    </div>
  );
}
