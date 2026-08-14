'use client';

// IA v2 · N3 (2026-08-14) — Bảng Leaderboard 3 nhóm cột, mỗi nhóm 1 nhãn trục.
//
// SortableTh từ @/components/table/SortableTh (bảng chung N9). CẤM ag-grid
// (đã gỡ ở N9 `1c1c0bb`). Default sort = thresholdAdvantageUsd desc (D6 tạm
// chốt (ii) · 12/08 · DEMO_NOTES §5). Highlight cột active bằng bg nhẹ.
//
// Bảng CHỈ SORT — không edit ô, không server round-trip. Server đã trả sẵn
// mọi cột dưới USD frozen; UI chỉ trình bày.

import { useMemo, useState } from 'react';
import SortableTh, { type SortDir } from '@/components/table/SortableTh';
import type { LeaderboardRow } from '@/lib/team/leaderboard';

const nfUsd = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
function fmtUsd(v: number): string {
  if (!Number.isFinite(v) || v === 0) return '—';
  const sign = v < 0 ? '-' : '';
  return `${sign}$${nfUsd.format(Math.abs(v))}`;
}
function fmtInt(v: number): string {
  if (!Number.isFinite(v) || v === 0) return '—';
  return String(v);
}

type SortKey =
  | 'name'
  | 'commReceivedUsd' | 'commAccrualUsd'
  | 'totalPayUsd' | 'totalAdsUsd'
  | 'thresholdCreditUsd' | 'thresholdAdvantageUsd' | 'unpaidUsd'
  | 'foundCount' | 'assignedCidCount';

export default function LeaderboardTable({ rows }: { rows: LeaderboardRow[] }) {
  // Default sort = (ii) thresholdAdvantageUsd desc — D6 tạm chốt 12/08.
  const [sortKey, setSortKey] = useState<SortKey>('thresholdAdvantageUsd');
  const [sortDir, setSortDir] = useState<SortDir>('desc');

  function onToggle(key: string) {
    const k = key as SortKey;
    if (k === sortKey) setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
    else { setSortKey(k); setSortDir('desc'); }
  }

  const sorted = useMemo(() => {
    const out = rows.slice();
    out.sort((a, b) => {
      if (sortKey === 'name') {
        return sortDir === 'asc' ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name);
      }
      const av = a[sortKey] as number;
      const bv = b[sortKey] as number;
      return sortDir === 'asc' ? av - bv : bv - av;
    });
    return out;
  }, [rows, sortKey, sortDir]);

  const cellCls = (key: SortKey) =>
    'text-right px-2 py-2 tabular-nums'
    + (sortKey === key ? ' bg-nav-active/40' : '');

  return (
    <section className="rounded-xl border border-decorative bg-surface-panel p-4 overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead>
          {/* Header dòng 1 · NHÃN TRỤC cho từng nhóm cột */}
          <tr className="border-b border-decorative text-secondary text-[11px] uppercase tracking-wide">
            <th className="text-left px-2 py-1"></th>
            <th className="text-center px-2 py-1" colSpan={2}>Commission · theo kỳ (earnedMonth)</th>
            <th className="text-center px-2 py-1" colSpan={2}>Pay / Ads · luỹ kế snapshot</th>
            <th className="text-center px-2 py-1" colSpan={3}>Threshold · D6 tạm chốt (ii)</th>
            <th className="text-center px-2 py-1" colSpan={2}>Found / CID</th>
          </tr>
          {/* Header dòng 2 · tên cột dùng SortableTh */}
          <tr className="border-b border-decorative text-secondary text-xs uppercase tracking-wide">
            <SortableTh label="Employee"       sortId="name"                  activeKey={sortKey} activeDir={sortDir} onToggle={onToggle} className="text-left px-2 py-2" />
            <SortableTh label="Received (USD)" sortId="commReceivedUsd"       activeKey={sortKey} activeDir={sortDir} onToggle={onToggle} className={cellCls('commReceivedUsd')} />
            <SortableTh label="Accrual (USD)"  sortId="commAccrualUsd"        activeKey={sortKey} activeDir={sortDir} onToggle={onToggle} className={cellCls('commAccrualUsd')} />
            <SortableTh label="Total Pay"      sortId="totalPayUsd"           activeKey={sortKey} activeDir={sortDir} onToggle={onToggle} className={cellCls('totalPayUsd')} />
            <SortableTh label="Total Ads"      sortId="totalAdsUsd"           activeKey={sortKey} activeDir={sortDir} onToggle={onToggle} className={cellCls('totalAdsUsd')} />
            <SortableTh label="(i) Credit"     sortId="thresholdCreditUsd"    activeKey={sortKey} activeDir={sortDir} onToggle={onToggle} className={cellCls('thresholdCreditUsd')} />
            <SortableTh label="(ii) Advantage" sortId="thresholdAdvantageUsd" activeKey={sortKey} activeDir={sortDir} onToggle={onToggle} className={cellCls('thresholdAdvantageUsd')} />
            <SortableTh label="(iii) Unpaid"   sortId="unpaidUsd"             activeKey={sortKey} activeDir={sortDir} onToggle={onToggle} className={cellCls('unpaidUsd')} />
            <SortableTh label="Found"          sortId="foundCount"            activeKey={sortKey} activeDir={sortDir} onToggle={onToggle} className={cellCls('foundCount')} />
            <SortableTh label="CIDs"           sortId="assignedCidCount"      activeKey={sortKey} activeDir={sortDir} onToggle={onToggle} className={cellCls('assignedCidCount')} />
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <tr key={r.employeeId} className="border-b border-decorative/60 hover:bg-nav-active/20">
              <td className="text-left px-2 py-2">
                <div className="font-medium text-primary">{r.name}</div>
                <div className="text-xs text-secondary">{r.role} · {r.status}</div>
              </td>
              <td className={cellCls('commReceivedUsd')}>{fmtUsd(r.commReceivedUsd)}</td>
              <td className={cellCls('commAccrualUsd')}>{fmtUsd(r.commAccrualUsd)}</td>
              <td className={cellCls('totalPayUsd')}>{fmtUsd(r.totalPayUsd)}</td>
              <td className={cellCls('totalAdsUsd')}>{fmtUsd(r.totalAdsUsd)}</td>
              <td className={cellCls('thresholdCreditUsd')}>{fmtUsd(r.thresholdCreditUsd)}</td>
              <td className={cellCls('thresholdAdvantageUsd')}>{fmtUsd(r.thresholdAdvantageUsd)}</td>
              <td className={cellCls('unpaidUsd')}>{fmtUsd(r.unpaidUsd)}</td>
              <td className={cellCls('foundCount')}>{fmtInt(r.foundCount)}</td>
              <td className={cellCls('assignedCidCount')}>{fmtInt(r.assignedCidCount)}</td>
            </tr>
          ))}
          {sorted.length === 0 && (
            <tr>
              <td colSpan={10} className="text-center px-2 py-6 text-secondary italic">
                Chưa có nhân viên nào — cổng dữ liệu chưa mở.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </section>
  );
}
