// K-ADS-SCANNER-HF-α · CP-1 · D365.
// Click-to-Copy affordance for text cells — writes value to clipboard, then
// signals success or failure via InlineToast (D364). Base opacity .4 · row-hover
// .7 via `tr:hover .lp-copy-btn` in globals.css · button-hover 1.
'use client';

import { useCallback } from 'react';
import type { MouseEvent } from 'react';
import { Icon } from '@/components/shell/icons';
import { useInlineToast } from '@/components/toast/InlineToast';

const MAX_ECHO = 40;

function trimEcho(v: string): string {
  return v.length > MAX_ECHO ? v.slice(0, MAX_ECHO) + '…' : v;
}

export function CopyBtn({ value }: { value: string | number | null | undefined }) {
  const { show } = useInlineToast();

  const onClick = useCallback(
    async (e: MouseEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      const str = String(value ?? '');
      try {
        await navigator.clipboard.writeText(str);
        show(`Đã sao chép: ${trimEcho(str)}`);
      } catch {
        show('Không sao chép được', 'error');
      }
    },
    [value, show],
  );

  if (value === null || value === undefined || value === '') return null;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Sao chép"
      title="Sao chép"
      className="lp-copy-btn inline-flex items-center justify-center size-5 ml-1 rounded opacity-40 hover:opacity-100 hover:bg-surface-raised transition-opacity"
    >
      <Icon name="content_copy" size={13} aria-hidden={true} />
    </button>
  );
}
