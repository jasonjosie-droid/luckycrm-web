'use client';

// W1 · Timeframe pill picker. 10 presets from Phase B TIMEFRAME_PRESETS.
// Click → router.replace('?tf=X') → RSC re-fetches → new payload.
// Semantic <button> for a11y (P6). Tap ≥44px on mobile via min-h.

import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { TIMEFRAME_PRESETS, type Timeframe } from '@/lib/dashboard/timeframe';
import { useTransition } from 'react';

// Timeframe v2 (2026-08-07) · Timeframe union widened lên 11 preset v2 +
// 5 legacy. Phase A chỉ thêm 6 label placeholder để TS pass; UI render vẫn
// theo `TIMEFRAME_PRESETS` cũ (10 preset legacy). Phase B đổi component
// sang `TIMEFRAME_PRESETS_V2` + panel Tuỳ chọn, không dùng file này.
const LABEL: Record<Timeframe, string> = {
  Today:     'Today',
  Y:         'Yesterday',
  '7D':      '7D',
  '30D':     '30D',
  '4W':      '4W',
  MTD:       'MTD',
  PrevMonth: 'Prev month',
  QTD:       'QTD',
  YTD:       'YTD',
  Q1:        'Q1',
  Q2:        'Q2',
  Q3:        'Q3',
  Q4:        'Q4',
  Prev4W:    'Prev 4W',
  Prev12W:   'Prev 12W',
  Prev12M:   'Prev 12M',
};

export default function TimeframePillW1({ active }: { active: Timeframe }) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const [pending, startTransition] = useTransition();

  function change(next: Timeframe) {
    if (next === active) return;
    const params = new URLSearchParams(search.toString());
    params.set('tf', next);
    startTransition(() => router.replace(`${pathname}?${params.toString()}`, { scroll: false }));
  }

  return (
    <div
      role="tablist"
      aria-label="Timeframe"
      className="flex flex-wrap gap-0.5 bg-dash-pill-bg p-0.5 rounded-lg w-fit"
    >
      {TIMEFRAME_PRESETS.map((tf) => {
        const on = tf === active;
        return (
          <button
            key={tf}
            type="button"
            role="tab"
            aria-selected={on}
            disabled={pending}
            onClick={() => change(tf)}
            className={
              on
                ? 'min-h-[32px] px-3 text-xs rounded-md bg-white text-dash-accent font-semibold whitespace-nowrap'
                : 'min-h-[32px] px-3 text-xs rounded-md text-dash-muted hover:bg-white/40 whitespace-nowrap'
            }
          >
            {LABEL[tf]}
          </button>
        );
      })}
    </div>
  );
}
