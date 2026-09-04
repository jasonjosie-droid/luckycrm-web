'use client';

// Analytics Hub · Phase A · pagination control.
// D12 · 25/50/100 per page selector + prev/next. Updates URL params
// ?page + ?pageSize; server re-fetches on RSC re-render. No client-side
// data slicing (RULE-9 · no client aggregate).
//
// Phase B tab pages will render this at the bottom of each list body.

import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';

export const PAGE_SIZES: readonly number[] = [25, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 50;

export function isValidPageSize(n: number): boolean {
  return (PAGE_SIZES as readonly number[]).includes(n);
}

type Props = {
  page: number;
  pageSize: number;
  totalRows: number;
};

export default function PaginationControl({ page, pageSize, totalRows }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const [pending, startTransition] = useTransition();

  const totalPages = Math.max(1, Math.ceil(totalRows / Math.max(1, pageSize)));
  const cur = Math.min(Math.max(1, page), totalPages);

  function go(next: number, nextSize?: number) {
    const params = new URLSearchParams(search.toString());
    params.set('page', String(next));
    if (nextSize && isValidPageSize(nextSize)) params.set('pageSize', String(nextSize));
    startTransition(() => router.replace(`${pathname}?${params.toString()}`, { scroll: false }));
  }

  return (
    <div className="flex items-center justify-between gap-3 mt-3 py-2 text-xs text-secondary">
      <div>
        Trang <strong className="text-primary">{cur}</strong> / {totalPages}
        {' · '}
        Tổng <strong className="text-primary">{totalRows}</strong> dòng
      </div>
      <div className="flex items-center gap-2">
        <label className="flex items-center gap-1">
          <span>Rows/page</span>
          <select
            value={pageSize}
            onChange={(e) => go(1, Number(e.target.value))}
            disabled={pending}
            className="min-h-[32px] rounded-selector border border-decorative bg-surface-panel px-2 py-1 text-xs text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            {PAGE_SIZES.map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => go(cur - 1)}
          disabled={pending || cur <= 1}
          className="min-h-[32px] px-3 rounded-selector border border-decorative bg-surface-panel hover:bg-surface-raised disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          ← Prev
        </button>
        <button
          type="button"
          onClick={() => go(cur + 1)}
          disabled={pending || cur >= totalPages}
          className="min-h-[32px] px-3 rounded-selector border border-decorative bg-surface-panel hover:bg-surface-raised disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          Next →
        </button>
      </div>
    </div>
  );
}
