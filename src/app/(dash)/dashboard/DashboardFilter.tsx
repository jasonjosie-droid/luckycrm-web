'use client';

import { useRouter } from 'next/navigation';

const RANGES = [
  { key: '7d', label: '7 ngày' },
  { key: '14d', label: '14 ngày' },
  { key: '30d', label: '30 ngày' },
  { key: '90d', label: '90 ngày' },
];

export default function DashboardFilter({ rangeKey, compare }: { rangeKey: string; compare: boolean }) {
  const router = useRouter();

  function set(range: string, cmp: boolean) {
    const sp = new URLSearchParams();
    sp.set('range', range);
    sp.set('compare', cmp ? '1' : '0');
    router.push(`/dashboard?${sp.toString()}`);
  }

  return (
    <div className="card p-3 mb-4 flex items-center gap-2 flex-wrap">
      <span className="text-xs muted mr-1">Khoảng thời gian:</span>
      {RANGES.map((r) => (
        <button key={r.key}
          className="lp-btn"
          style={{ height: 30, padding: '0 12px', fontSize: 12, background: rangeKey === r.key ? 'var(--ink)' : 'var(--bg)', color: rangeKey === r.key ? 'var(--bg)' : 'var(--ink)' }}
          onClick={() => set(r.key, compare)}>
          {r.label}
        </button>
      ))}
      <div className="flex-1" />
      <label className="flex items-center gap-2 text-xs cursor-pointer">
        <input type="checkbox" checked={compare} onChange={(e) => set(rangeKey, e.target.checked)} />
        <span>So sánh với kỳ trước</span>
      </label>
    </div>
  );
}
