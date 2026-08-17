'use client';

// K5a · D125f · V2 · Bộ chọn KỲ thật cho /expenses (bỏ last12Months() đóng cứng).
// Kỳ đọc từ URL (`?from=YYYY-MM-DD&to=YYYY-MM-DD`) — MỘT NGUỒN cho mọi số trên
// trang (DoD 5d). Submit ⇒ router.push URL mới ⇒ server re-render tất cả.

import { useRouter, useSearchParams } from 'next/navigation';
import { FormEvent, useState } from 'react';

type Props = {
  initialFrom: string;   // "YYYY-MM-DD"
  initialTo: string;     // "YYYY-MM-DD"
};

function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function monthsAgoISO(n: number): string {
  const now = new Date();
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-01`;
}

export default function DateRangePicker({ initialFrom, initialTo }: Props) {
  const router = useRouter();
  const sp = useSearchParams();
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);

  function pushRange(nextFrom: string, nextTo: string) {
    const params = new URLSearchParams(sp?.toString() ?? '');
    params.set('from', nextFrom);
    params.set('to', nextTo);
    router.push(`?${params.toString()}`);
  }

  function apply(e: FormEvent) {
    e.preventDefault();
    if (!from || !to) return;
    if (from > to) return;
    pushRange(from, to);
  }

  function preset(range: 'this-month' | 'last-3' | 'last-6' | 'last-12') {
    const t = todayISO();
    let f = '';
    if (range === 'this-month') f = t.slice(0, 8) + '01';
    else if (range === 'last-3') f = monthsAgoISO(2);
    else if (range === 'last-6') f = monthsAgoISO(5);
    else if (range === 'last-12') f = monthsAgoISO(11);
    setFrom(f);
    setTo(t);
    pushRange(f, t);
  }

  return (
    <form onSubmit={apply} className="flex flex-wrap items-end gap-3">
      <label className="flex flex-col text-xs text-secondary">
        Từ ngày
        <input
          type="date"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
          max={to || undefined}
          className="lp-input"
        />
      </label>
      <label className="flex flex-col text-xs text-secondary">
        Tới ngày
        <input
          type="date"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          min={from || undefined}
          className="lp-input"
        />
      </label>
      <button type="submit" className="th-btn-mini th-btn-primary">Áp dụng</button>
      <div className="flex flex-wrap gap-1 text-xs">
        <button type="button" className="th-btn-mini" onClick={() => preset('this-month')}>Tháng này</button>
        <button type="button" className="th-btn-mini" onClick={() => preset('last-3')}>3 tháng</button>
        <button type="button" className="th-btn-mini" onClick={() => preset('last-6')}>6 tháng</button>
        <button type="button" className="th-btn-mini" onClick={() => preset('last-12')}>12 tháng</button>
      </div>
    </form>
  );
}
