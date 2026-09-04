'use client';

// IA v2 · N3 (2026-08-14) → K8b · D34 (2026-08-15) — Bảng Leaderboard 2 TRỤC.
//
// SortableTh từ @/components/table/SortableTh (bảng chung N9). CẤM ag-grid
// (đã gỡ ở N9 `1c1c0bb`). Default sort = commReceivedUsd desc (N4: "chia
// tiền chỉ dùng cột đã nhận"). Highlight cột active bằng bg nhẹ.
//
// K8b · D34 bỏ trục Pay/Ads và trục Threshold (thresholdCredit + unpaid) —
// sau D31 · D31b, cột (ii) Advantage và cột (iii) legacy-debt CÙNG SỐ và
// đều là **Total Bonus** (khuyến mãi Google). Giữ 1 cột duy nhất, gọi đúng
// bản chất. Pay/Ads visibility cho Founder sẽ do K6 (PC v2) tick lại nếu cần.
//
// Bảng CHỈ SORT — không edit ô, không server round-trip. Server đã trả sẵn
// mọi cột dưới USD frozen; UI chỉ trình bày.

import { useMemo, useState } from 'react';
import SortableTh, { type SortDir } from '@/components/table/SortableTh';
import type { LeaderboardRow } from '@/lib/team/leaderboard';
import { MONEY_LABELS } from '@/lib/field-registry';

const nfUsd = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
function fmtUsd(v: number): string {
  if (!Number.isFinite(v) || v === 0) return '—';
  const sign = v < 0 ? '-' : '';
  return `${sign}$${nfUsd.format(Math.abs(v))}`;
}
// §K6-β3-b-2 · D226 · totalBonusUsd nullable: null = không quyền, render '—'.
function fmtUsdNullable(v: number | null): string {
  return v == null ? '—' : fmtUsd(v);
}
function fmtInt(v: number): string {
  if (!Number.isFinite(v) || v === 0) return '—';
  return String(v);
}

type SortKey =
  | 'name'
  | 'commReceivedUsd' | 'commAccrualUsd'
  | 'totalBonusUsd'
  | 'foundCount' | 'assignedCidCount';

export default function LeaderboardTable({ rows }: { rows: LeaderboardRow[] }) {
  // Default sort = commReceivedUsd desc — K8b D34: "Total Commissions
  // (MẶC ĐỊNH sắp xếp)"; N4: chia tiền chỉ dùng cột đã nhận.
  const [sortKey, setSortKey] = useState<SortKey>('commReceivedUsd');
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
      // §K6-β3-b-2 · D226 · totalBonusUsd có thể null (không quyền) — treat null
      // như -Infinity khi desc / +Infinity khi asc để dồn xuống cuối bảng.
      const av = (a[sortKey] as number | null) ?? (sortDir === 'asc' ? Infinity : -Infinity);
      const bv = (b[sortKey] as number | null) ?? (sortDir === 'asc' ? Infinity : -Infinity);
      return sortDir === 'asc' ? av - bv : bv - av;
    });
    return out;
  }, [rows, sortKey, sortDir]);

  const cellCls = (key: SortKey) =>
    'text-right px-2 py-2 tabular-nums'
    + (sortKey === key ? ' bg-nav-active/40' : '');

  return (
    <section className="rounded-box border border-decorative bg-surface-panel p-4 overflow-x-auto">
      <table className="lp-table min-w-full text-sm hidden md:table">
        <thead>
          {/* Header dòng 1 · NHÃN TRỤC cho từng nhóm cột (K8b · D34 · 2 trục) */}
          <tr className="border-b border-decorative text-secondary text-[11px] uppercase tracking-wide">
            <th className="text-left px-2 py-1"></th>
            <th className="text-center px-2 py-1" colSpan={2}>Commissions · theo kỳ (earnedMonth)</th>
            <th className="text-center px-2 py-1" colSpan={1}>{MONEY_LABELS.totalBonus.label} · K8b · D34</th>
            <th className="text-center px-2 py-1" colSpan={2}>Found / CID</th>
          </tr>
          {/* Header dòng 2 · tên cột dùng SortableTh */}
          <tr className="border-b border-decorative text-secondary text-xs uppercase tracking-wide">
            <SortableTh label="Employee"       sortId="name"                  activeKey={sortKey} activeDir={sortDir} onToggle={onToggle} className="text-left px-2 py-2" />
            <SortableTh label="Received (USD)" sortId="commReceivedUsd"       activeKey={sortKey} activeDir={sortDir} onToggle={onToggle} className={cellCls('commReceivedUsd')} />
            <SortableTh label="Accrual (USD)"  sortId="commAccrualUsd"        activeKey={sortKey} activeDir={sortDir} onToggle={onToggle} className={cellCls('commAccrualUsd')} />
            <SortableTh label={MONEY_LABELS.totalBonus.label}    sortId="totalBonusUsd"         activeKey={sortKey} activeDir={sortDir} onToggle={onToggle} className={cellCls('totalBonusUsd')} />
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
              <td className={cellCls('totalBonusUsd')}>{fmtUsdNullable(r.totalBonusUsd)}</td>
              <td className={cellCls('foundCount')}>{fmtInt(r.foundCount)}</td>
              <td className={cellCls('assignedCidCount')}>{fmtInt(r.assignedCidCount)}</td>
            </tr>
          ))}
          {sorted.length === 0 && (
            <tr>
              <td colSpan={6} className="text-center px-2 py-6 text-secondary italic">
                Chưa có nhân viên nào — cổng dữ liệu chưa mở.
              </td>
            </tr>
          )}
        </tbody>
      </table>
      <ul className="lp-mobile-card-list md:hidden">
        {sorted.length === 0 ? (
          <li className="lp-mobile-card muted text-center py-6 italic">
            Chưa có nhân viên nào — cổng dữ liệu chưa mở.
          </li>
        ) : sorted.map((r) => (
          <li key={r.employeeId} className="lp-mobile-card">
            <div className="lp-mobile-card-header">
              <span className="font-medium text-primary">{r.name}</span>
              <span className="text-xs text-secondary">{r.role} · {r.status}</span>
            </div>
            <div className="lp-mobile-card-row">
              <span className="lp-mobile-card-label">Received (USD)</span>
              <span className="lp-mobile-card-value tabular-nums">{fmtUsd(r.commReceivedUsd)}</span>
            </div>
            <div className="lp-mobile-card-row">
              <span className="lp-mobile-card-label">Accrual (USD)</span>
              <span className="lp-mobile-card-value tabular-nums">{fmtUsd(r.commAccrualUsd)}</span>
            </div>
            <div className="lp-mobile-card-row">
              <span className="lp-mobile-card-label">{MONEY_LABELS.totalBonus.label}</span>
              <span className="lp-mobile-card-value tabular-nums">{fmtUsdNullable(r.totalBonusUsd)}</span>
            </div>
            <div className="lp-mobile-card-row">
              <span className="lp-mobile-card-label">Found</span>
              <span className="lp-mobile-card-value tabular-nums">{fmtInt(r.foundCount)}</span>
            </div>
            <div className="lp-mobile-card-row">
              <span className="lp-mobile-card-label">CIDs</span>
              <span className="lp-mobile-card-value tabular-nums">{fmtInt(r.assignedCidCount)}</span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
