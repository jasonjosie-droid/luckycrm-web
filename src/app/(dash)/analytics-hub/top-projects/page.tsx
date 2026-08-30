// Analytics Hub · Top Projects tab (RSC · Phase B).
// Header aggregate/detail toggle from payload.w11_topProjects. List body per-domain deep.
// D30 · deep-link ?tp_mode agg|detail.

import { requireSession } from '@/lib/auth';
import { evaluateWsRole } from '@/lib/rbac-gate';
import { recordProbe } from '@/lib/access-alert';
import { fetchDashboardData, MembershipInactiveError } from '@/lib/dashboard/fetch-data';
// Timeframe v2 · Phase C — `parsed.tf` là TimeframeInput; dùng thẳng.
// (Không import gì từ timeframe.ts vì file này chỉ chuyển tf xuống
// fetchDashboardData, không compute range trực tiếp.)
import type { TopProjectsMode } from '@/lib/dashboard/types';
import { redirect, notFound } from 'next/navigation';
import { parseDeepLink } from '@/lib/analytics/deep-link-schema';
import { resolveSort } from '@/lib/analytics/whitelist-sort';
import { fmtUsd } from '../_components/format';
import PaginationControl from '../_components/PaginationControl';
import TrackPageView from '../_components/TrackPageView';
import { MONEY_LABELS } from '@/lib/field-registry';

export const dynamic = 'force-dynamic';

type PgProps = { searchParams: Promise<Record<string, string | string[] | undefined>>; };

export default async function TopProjectsPage({ searchParams }: PgProps) {
  const session = await requireSession();
  // L-2 gate · reveals per-domain commission + net profit → LEADER+. Non-LEADER → opaque 404.
  // K6-α V5 · 1 nguồn evaluateWsRole (D92a) — bỏ inline isSystem||hasAtLeast pattern (RULE-3).
  const { allowed: isLeaderOrAbove } = await evaluateWsRole(session, 'LEADER');
  if (!isLeaderOrAbove) {
    await recordProbe(session, { kind: 'RESTRICTED_ROUTE', target: '/analytics-hub/top-projects' }).catch(() => {});
    notFound();
  }
  const spRaw = await searchParams;
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(spRaw)) if (typeof v === 'string') sp.set(k, v);
  const parsed = parseDeepLink('top-projects', sp);
  const tf = parsed.tf; // TimeframeInput (preset | custom)
  const tp: TopProjectsMode = parsed.tp_mode === 'detail' ? 'DETAIL_REF' : 'AGGREGATE_DOMAIN';

  let payload;
  try { payload = await fetchDashboardData(session, tf, tp); }
  catch (e) { if (e instanceof MembershipInactiveError) redirect('/limbo'); throw e; }

  const w11 = payload.w11_topProjects;
  const { col, order } = resolveSort('top-projects', parsed.sort, parsed.order);

  // Client sort per whitelist col; payload already scoped by reveal.
  let rows = [...w11.rows];
  if (parsed.domain) rows = rows.filter((r) => r.landingDomain === parsed.domain);
  rows.sort((a, b) => {
    const av = getSortValue(a, col);
    const bv = getSortValue(b, col);
    return order === 'asc' ? av - bv : bv - av;
  });

  // Server pagination on payload rows (payload already caps by row count).
  const totalRows = rows.length;
  const paged = rows.slice((parsed.page - 1) * parsed.pageSize, parsed.page * parsed.pageSize);

  return (
    <div className="space-y-4">
      <TrackPageView action="analytics-hub.top-projects.view" />

      <section className="rounded-xl border border-decorative bg-surface-panel p-5">
        <div className="text-xs text-secondary uppercase tracking-wide">
          Top Projects · Mode {w11.mode === 'DETAIL_REF' ? 'DETAIL (per-ref)' : 'AGGREGATE (per-domain)'}
        </div>
        <div className="mt-2 text-sm text-secondary">
          Toggle mode qua URL: <code>?tp_mode=agg</code> hoặc <code>?tp_mode=detail</code>.
          Aggregate luôn USD (H2).
        </div>
      </section>

      <section className="rounded-xl border border-decorative bg-surface-panel p-4 overflow-x-auto">
        <table className="lp-table min-w-full text-sm">
          <thead>
            <tr className="border-b border-decorative text-secondary text-xs uppercase tracking-wide">
              <th className="text-left px-2 py-2">Domain</th>
              <th className="text-left px-2 py-2">RefCodes</th>
              {/* [HARD] G4 (11/08) · HAI cột hoa hồng (N4 hai cột lãi). ROI-1 và
                  Net Profit TÍNH TRÊN cột "gồm dự kiến" (accrual) — không phải
                  cột "đã nhận" (cash). Header ghi rõ để người xem không phải đoán. */}
              <th className="text-right px-2 py-2" title={`${MONEY_LABELS.hoaHong.label} đã nhận về ví (RECEIVED-only) — hệ tiền mặt`}>
                {MONEY_LABELS.hoaHong.label} (đã nhận)
              </th>
              <th className="text-right px-2 py-2" title={`${MONEY_LABELS.hoaHong.label} gồm PENDING + APPROVED (accrual) — dùng làm tử số ROI-1/Net Profit`}>
                {MONEY_LABELS.hoaHong.label} (gồm dự kiến)
              </th>
              <th
                className="text-right px-2 py-2"
                title="Đã thanh toán trong các kỳ sao kê nằm trong khoảng đã chọn (đã trừ hoàn tiền)."
              >
                {MONEY_LABELS.totalPay.label} (USD)
              </th>
              {/* §HF-2 · D207 vế ③ đóng · D235 · cột chi phí = Total Ads (netCost
                  kỳ), không phải γ spend nữa. */}
              <th
                className="text-right px-2 py-2"
                title="netCost các kỳ sao kê nằm trong khoảng đã chọn — gồm ads cost + tax + fee + adjustment."
              >
                {MONEY_LABELS.totalAds.label} (USD)
              </th>
              <th className="text-right px-2 py-2" title={`Tính trên cột hoa hồng GỒM DỰ KIẾN (accrual) / ${MONEY_LABELS.totalAds.label}`}>
                {MONEY_LABELS.roi.label}-1
              </th>
              <th className="text-right px-2 py-2" title={`Tính trên cột hoa hồng GỒM DỰ KIẾN (accrual) − ${MONEY_LABELS.totalAds.label}`}>
                Net Profit (USD)
              </th>
            </tr>
          </thead>
          <tbody>
            {paged.map((r) => {
              // §HF-2 · V3 · truy ngược được (D244 GUARD "cơ chế đo đạc phải chuẩn").
              // Nhãn "đang chạy" TRÊN HÀNG, có tên tháng (D251 GUARD).
              const runningPart = r.runningMonth
                ? ` · tháng ${r.runningMonth.month} · đang chạy`
                : '';
              const missingPart = r.missingCidCount > 0 ? ` · ${r.missingCidCount} CID thiếu sao kê` : '';
              const traceSubtext = `gồm ${r.statementPeriodCount} kỳ · ${r.statementCidCount} CID${missingPart}${runningPart}`;
              return (
              <tr key={r.key} className="border-b border-decorative last:border-0">
                <td className="text-left px-2 py-1.5">{r.landingDomain}</td>
                <td className="text-left px-2 py-1.5 text-[11px] text-secondary">{r.refCodes.slice(0, 3).join(', ')}{r.refCodes.length > 3 ? ` +${r.refCodes.length - 3}` : ''}</td>
                <td className="text-right px-2 py-1.5 tabular-nums">{fmtUsd(r.commissionUsd)}</td>
                <td className="text-right px-2 py-1.5 tabular-nums">{fmtUsd(r.commissionAccrualUsd)}</td>
                <td className="text-right px-2 py-1.5 tabular-nums">
                  {r.totalPayPeriodUsd == null ? '—' : fmtUsd(r.totalPayPeriodUsd)}
                </td>
                {/* §HF-2 · D235 · Total Ads = netCost kỳ. null khi gate hoặc thiếu sao kê/rate. */}
                <td className="text-right px-2 py-1.5 tabular-nums">
                  <div>{r.netCostPeriodUsd == null ? '—' : fmtUsd(r.netCostPeriodUsd)}</div>
                  <div className="text-[10px] text-secondary mt-0.5" title={traceSubtext}>{traceSubtext}</div>
                </td>
                {/* L-2c · r.roi1 + r.pnlUsd nullable at payload boundary; page
                     is LEADER-gated so values are numeric here, coalesce for TS. */}
                <td className="text-right px-2 py-1.5 tabular-nums">{((r.roi1 ?? 0) * 100).toFixed(2)}%</td>
                <td className={`text-right px-2 py-1.5 tabular-nums font-semibold ${(r.pnlUsd ?? 0) >= 0 ? 'text-status-good-line' : 'text-status-bad-line'}`}>
                  {fmtUsd(r.pnlUsd)}
                </td>
              </tr>
            );
            })}
            {paged.length === 0 ? (
              <tr><td colSpan={8} className="text-center px-2 py-6 text-secondary italic">Chưa có project trong scope.</td></tr>
            ) : null}
          </tbody>
        </table>
        <PaginationControl page={parsed.page} pageSize={parsed.pageSize} totalRows={totalRows} />
      </section>
    </div>
  );
}

function getSortValue(
  // §HF-2 · D227 · D208 · cột chi phí + cột Total Pay đổi grain sang kỳ (D232/D235).
  // Tên field đã được mã hoá cả 2 trục (component + grain) — chỉ trong scope
  // của TopProjectRow theo D227 GUARD (không tràn ngoài).
  // page LEADER-gated · các field số nullable ở payload boundary — coalesce.
  r: {
    pnlUsd: number | null;
    totalPayPeriodUsd: number | null;
    netCostPeriodUsd: number | null;
    commissionUsd: number | null;
    commissionAccrualUsd: number | null;
    roi1: number | null;
  },
  col: string,
): number {
  switch (col) {
    case 'totalPayPeriodUsd': return r.totalPayPeriodUsd ?? 0;
    case 'netCostPeriodUsd': return r.netCostPeriodUsd ?? 0;
    case 'commissionUsd': return r.commissionUsd ?? 0;
    case 'commissionAccrualUsd': return r.commissionAccrualUsd ?? 0;
    case 'roi1': return r.roi1 ?? 0;
    default: return r.pnlUsd ?? 0;
  }
}
