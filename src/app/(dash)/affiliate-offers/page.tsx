// IA/N1b-1 (2026-08-12) — List Affiliate Offers + Summary strip (D19).
//
// V1: 4 tab vòng đời (Research/Running/Blacklist/All) + search + stage filter
//     + 12 cột + badge status + badge "thiếu domain" ở tab All.
// V2: Summary strip đầu trang — tổng Ads/Pay/Comm (moneyVisible) + băng đỏ
//     `inv1.unresolvedCids/Usd` + <ExplainButton topic="billing-canon" />
//     + nút "Xem chi tiết →" → /cid-risk?status=unresolved.
//
// [HARD] Ràng buộc:
//   · Băng đỏ ĐỌC `inv1.unresolvedCids/Usd`, CẤM `violatingCids` (rỗng theo
//     cấu trúc — memory `project_cockpit_d_shipped` ràng buộc #1).
//   · Nút "Xem chi tiết →", CẤM nhãn "Resolve →" (§4.5e).
//   · STAFF: mask cột `commissionPct` + strip Pay/Comm (đã null server-side).

import Link from 'next/link';
import { requireSession } from '@/lib/auth';
import { listOffers, type OfferTab, type OfferListItem } from '@/lib/offers/list';
import { fetchWorkspaceSummary } from '@/lib/cockpit/fetch-data';
import { fmtDate, fmtMoney } from '@/lib/format';
import { prisma } from '@/lib/db';
import ExplainButton from '@/components/ExplainButton';
import { Icon } from '@/components/shell/icons';
import { MONEY_LABELS } from '@/lib/field-registry';

export const dynamic = 'force-dynamic';

type PgProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const TABS: Array<{ key: OfferTab; label: string }> = [
  { key: 'research', label: 'Nghiên cứu' },
  { key: 'running', label: 'Đang chạy' },
  { key: 'blacklist', label: 'Blacklist' },
  { key: 'all', label: 'Tất cả' },
];

// K7b (2026-08-17 · V2): dropdown Stage ĐỌC `Taxonomy` kind='STAGE' — bỏ hằng
// `['Dừng Test', 'Đang Test', 'Scale']` (bộ CŨ · D55 đã bỏ). Guard K7a-v2 (d)/(i)
// sẽ ĐỎ nếu tái phát mảng cứng.

function coerceTab(raw: string | undefined): OfferTab {
  if (raw === 'research' || raw === 'running' || raw === 'blacklist' || raw === 'all') return raw;
  return 'all';
}

export default async function ProjectsPage({ searchParams }: PgProps) {
  const session = await requireSession();
  const sp = await searchParams;

  const tab = coerceTab(typeof sp.tab === 'string' ? sp.tab : undefined);
  const q = typeof sp.q === 'string' ? sp.q.trim() : '';
  const stage = typeof sp.stage === 'string' ? sp.stage : '';

  const [{ items, showMoney }, summary, stageOptions] = await Promise.all([
    listOffers(session, { tab, q }),
    fetchWorkspaceSummary(session),
    prisma.taxonomy.findMany({
      where: { kind: 'STAGE', active: true, workspaceId: null },
      orderBy: { order: 'asc' },
      select: { value: true },
    }),
  ]);

  // Stage filter làm client-side (bảng ≤500 hàng · trần listOffers). Tránh
  // đè lên tab semantics (tab = vòng đời SQL; stage = nhãn nhập tay).
  const filtered = stage ? items.filter((r) => r.stage === stage) : items;

  const preserveQs = new URLSearchParams();
  if (q) preserveQs.set('q', q);
  if (stage) preserveQs.set('stage', stage);
  const preserveSuffix = preserveQs.toString();

  return (
    <div className="max-w-[1400px] mx-auto px-3 md:px-5 py-5 space-y-4">
      <header className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold text-primary">Affiliate Offers</h1>
          <p className="text-xs text-secondary mt-1">
            Trục dự án — vòng đời AffiliateOffer, ref con, gán CID, hoa hồng.
          </p>
        </div>
        <Link
          href="/affiliate-offers/new"
          className="lp-btn"
          style={{ height: 32, padding: '0 14px', fontSize: 13 }}
        >
          ＋ Dự án mới
        </Link>
      </header>

      {/* V2 · SUMMARY STRIP — 4 số + băng đỏ + ExplainButton (D19 · §4.6 1/4 bề mặt mới) */}
      <SummaryStrip summary={summary} />

      {/* V1 · TAB NAV */}
      <div className="flex items-center gap-2 flex-wrap text-xs">
        {TABS.map(({ key, label }) => {
          const active = key === tab;
          const href = `/affiliate-offers?tab=${key}${preserveSuffix ? '&' + preserveSuffix : ''}`;
          return (
            <Link
              key={key}
              href={href}
              className={
                active
                  ? 'min-h-[32px] px-3 py-1 rounded-md bg-action-primary text-white font-semibold flex items-center justify-center'
                  : 'min-h-[32px] px-3 py-1 rounded-md border border-decorative bg-surface-panel text-primary hover:bg-surface-raised flex items-center justify-center'
              }
            >
              {label}
            </Link>
          );
        })}
      </div>

      {/* V1 · Toolbar: search + stage filter (form GET, preserve tab) */}
      <form method="GET" className="flex items-center gap-2 flex-wrap text-xs">
        <input type="hidden" name="tab" value={tab} />
        <input
          type="text"
          name="q"
          defaultValue={q}
          placeholder="Tìm projectCode / domain / offer name…"
          className="lp-input"
          style={{ height: 32, minWidth: 260, padding: '0 10px' }}
        />
        <select
          name="stage"
          defaultValue={stage}
          className="lp-input"
          style={{ height: 32, padding: '0 8px' }}
        >
          <option value="">Stage: tất cả</option>
          {stageOptions.map((s) => (
            <option key={s.value} value={s.value}>{s.value}</option>
          ))}
        </select>
        <button
          type="submit"
          className="lp-btn"
          style={{ height: 32, padding: '0 12px', fontSize: 12 }}
        >
          Áp dụng
        </button>
        {(q || stage) && (
          <Link
            href={`/affiliate-offers?tab=${tab}`}
            className="text-secondary hover:underline"
          >
            Xoá filter
          </Link>
        )}
      </form>

      {/* V1 · TABLE — 12 cột */}
      <OffersTable rows={filtered} tab={tab} showMoney={showMoney} totalRaw={items.length} filteredCount={filtered.length} />
    </div>
  );
}

// ─── SummaryStrip (V2) ──────────────────────────────────────────────────

function SummaryStrip({
  summary,
}: {
  summary: {
    moneyVisible: boolean;
    netCostWorkspaceUsd: number;
    totalPayUsd: number;
    commAccrualUsd: number;
    unresolvedCids: string[];
    unresolvedUsd: number;
  };
}) {
  const unresolvedCount = summary.unresolvedCids.length;
  const hasUnresolved = unresolvedCount > 0;
  return (
    <section className="rounded-xl border border-decorative bg-surface-panel p-4 space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-baseline gap-6 flex-wrap">
          <div>
            <div className="text-xs text-secondary uppercase tracking-wide">{MONEY_LABELS.totalAds.label} (USD)</div>
            <div className="text-lg font-semibold tabular-nums text-primary">
              {fmtMoney(summary.netCostWorkspaceUsd, 'USD')}
            </div>
          </div>
          {summary.moneyVisible ? (
            <>
              <div>
                <div className="text-xs text-secondary uppercase tracking-wide">{MONEY_LABELS.totalPay.label} (USD)</div>
                <div className="text-lg font-semibold tabular-nums text-primary">
                  {fmtMoney(summary.totalPayUsd, 'USD')}
                </div>
              </div>
              <div>
                <div className="text-xs text-secondary uppercase tracking-wide">Commission (accrual, USD)</div>
                <div className="text-lg font-semibold tabular-nums text-primary">
                  {fmtMoney(summary.commAccrualUsd, 'USD')}
                </div>
              </div>
            </>
          ) : (
            <div className="text-xs text-secondary italic">Pay/Commission ẩn với vai trò STAFF</div>
          )}
        </div>
        {/* D24 · 1/4 bề mặt tiền mới — nút Explain topic billing-canon */}
        <ExplainButton topic="billing-canon" />
      </div>

      {/* [HARD] Băng đỏ INV-1 — đọc unresolvedCids/Usd, CẤM violatingCids */}
      {hasUnresolved && (
        <div className="rounded-md border border-status-bad-line bg-status-bad-bg text-status-bad-fg px-3 py-2 flex items-center justify-between flex-wrap gap-2">
          <div className="text-sm font-medium inline-flex items-center gap-1.5">
            <Icon name="warning" size={14} /> <span className="tabular-nums">{unresolvedCount}</span> CID chưa gán ref ·{' '}
            <span className="tabular-nums">{fmtMoney(summary.unresolvedUsd, 'USD')}</span> chưa vào dự án nào
          </div>
          {/* [HARD] §4.5e · Nhãn "Xem chi tiết →" — CẤM "Resolve →" (không có UI gán tay) */}
          <Link
            href="/cid-risk?status=unresolved"
            className="text-sm font-semibold underline hover:no-underline"
          >
            Xem chi tiết →
          </Link>
        </div>
      )}
    </section>
  );
}

// ─── OffersTable (V1) ───────────────────────────────────────────────────

function OffersTable({
  rows,
  tab,
  showMoney,
  totalRaw,
  filteredCount,
}: {
  rows: OfferListItem[];
  tab: OfferTab;
  showMoney: boolean;
  totalRaw: number;
  filteredCount: number;
}) {
  return (
    <section className="rounded-xl border border-decorative bg-surface-panel overflow-x-auto">
      <div className="px-3 py-2 text-xs text-secondary border-b border-decorative">
        {filteredCount === totalRaw
          ? <>Hiển thị <span className="font-semibold text-primary tabular-nums">{filteredCount}</span> offer</>
          : <>Hiển thị <span className="font-semibold text-primary tabular-nums">{filteredCount}</span>/{totalRaw} offer (lọc theo stage)</>}
      </div>
      <table className="lp-table min-w-full text-sm">
        <thead>
          <tr className="border-b border-decorative text-secondary text-xs uppercase tracking-wide">
            <th scope="col" className="text-left px-3 py-2">Offer</th>
            <th scope="col" className="text-left px-3 py-2">Code</th>
            <th scope="col" className="text-left px-3 py-2">Stage</th>
            <th scope="col" className="text-left px-3 py-2">Niche</th>
            <th scope="col" className="text-right px-3 py-2">Traffic/mo</th>
            <th scope="col" className="text-left px-3 py-2">Network</th>
            <th scope="col" className="text-right px-3 py-2">%Comm</th>
            <th scope="col" className="text-right px-3 py-2">Refs</th>
            <th scope="col" className="text-right px-3 py-2">CIDs</th>
            <th scope="col" className="text-left px-3 py-2">Người chạy</th>
            <th scope="col" className="text-left px-3 py-2">Người tìm</th>
            <th scope="col" className="text-left px-3 py-2">Cập nhật</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={12} className="text-center text-secondary py-8">
                {tab === 'blacklist'
                  ? 'Chưa có offer nào bị blacklist (chờ N4a mở luồng).'
                  : 'Không có offer nào khớp bộ lọc hiện tại.'}
              </td>
            </tr>
          ) : (
            rows.map((r) => (
              <tr key={r.id} className="border-b border-decorative last:border-0">
                {/* Offer + status badge + badge "thiếu domain" nếu tab All */}
                <td className="text-left px-3 py-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Link
                      href={`/affiliate-offers/${r.id}`}
                      className="text-link font-semibold hover:underline"
                    >
                      {r.offerName || '—'}
                    </Link>
                    <StatusBadge status={r.status} />
                    {tab === 'all' && r.hasEmptyDomain && (
                      <span className="inline-flex items-center rounded-md border border-status-warn-line bg-status-warn-bg text-status-warn-fg px-1.5 py-0.5 text-xs font-medium">
                        thiếu domain
                      </span>
                    )}
                  </div>
                  {r.landingDomain ? (
                    <div className="text-xs text-secondary mt-0.5">{r.landingDomain}</div>
                  ) : null}
                </td>
                <td className="text-left px-3 py-2 font-mono text-xs text-secondary">
                  {r.projectCode || '—'}
                </td>
                <td className="text-left px-3 py-2 text-secondary text-xs">{r.stage || '—'}</td>
                <td className="text-left px-3 py-2 text-secondary text-xs">{r.niche || '—'}</td>
                <td className="text-right px-3 py-2 tabular-nums text-secondary">
                  {r.trafficMonthly != null ? r.trafficMonthly.toLocaleString('en-US') : '—'}
                </td>
                <td className="text-left px-3 py-2 text-secondary text-xs">
                  {r.affiliateNetwork || '—'}
                </td>
                <td className="text-right px-3 py-2 tabular-nums">
                  {showMoney
                    ? (r.commissionPct != null ? `${Number(r.commissionPct).toFixed(2)}%` : '—')
                    : <span className="text-secondary italic">ẩn</span>}
                </td>
                <td className="text-right px-3 py-2 tabular-nums text-secondary">
                  {r._count.childOffers}
                </td>
                <td className="text-right px-3 py-2 tabular-nums text-secondary">
                  {r._count.assignedAccounts}
                </td>
                <td className="text-left px-3 py-2 text-secondary text-xs">
                  {r.assignedEmployee?.name || '—'}
                </td>
                <td className="text-left px-3 py-2 text-secondary text-xs">
                  {r.createdByName || '—'}
                </td>
                <td className="text-left px-3 py-2 text-secondary text-xs">
                  {fmtDate(r.updatedAt)}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </section>
  );
}

function StatusBadge({ status }: { status: string }) {
  const s = (status || 'ACTIVE').toUpperCase();
  const cls = s === 'BLACKLISTED'
    ? 'border-status-bad-line bg-status-bad-bg text-status-bad-fg'
    : s === 'PAUSED'
    ? 'border-status-warn-line bg-status-warn-bg text-status-warn-fg'
    : 'border-status-good-line bg-status-good-bg text-status-good-fg';
  return (
    <span className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-xs font-medium ${cls}`}>
      {s}
    </span>
  );
}
