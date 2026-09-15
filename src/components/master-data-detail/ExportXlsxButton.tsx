// K-AFFPROFILE-PAGES-V2 · kỳ 3 · α · Q-84-07 phán (b) atom-only
//
// Emits `.${variant}-btn.${variant}-btn-line` with `download` icon. Master 5
// phán: α mints atom · β/γ each wire their own `/api/*/export.xlsx` handler.
// Client-only (onClick fires network request).

'use client';

import { MSIcon } from '@/components/shell/icons';
import type { Variant } from './types';

export function ExportXlsxButton({
  variant,
  onClick,
  label = 'Export XLSX',
  disabled = false,
}: {
  variant: Variant;
  onClick: () => void;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={`${variant}-btn ${variant}-btn-line`}
      onClick={onClick}
      disabled={disabled}
    >
      <MSIcon name="download" size={16} />
      {label}
    </button>
  );
}
