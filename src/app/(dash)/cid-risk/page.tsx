// Analytics Hub · Phase C · CID Risk (all roles, MEMBER masks loginEmail).
// D3 · flat root Accounts section slug.
// Data: Prisma direct + visibleAccountsFilter. Header count reuses
// payload.side.cidRisk length (RULE-9). Row click → /accounts/[cid].
//
// FIX-P5 · TrackPageView audit `accounts.cid-risk.view` on mount.
// FIX-G1 role mask · MEMBER never sees full loginEmail.

import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { requireSession, getEffectiveRole, hasAtLeast } from '@/lib/auth';
import { visibleAccountsFilter } from '@/lib/access';
import { fetchDashboardData, MembershipInactiveError } from '@/lib/dashboard/fetch-data';
import { moneyRisk, NGUONG_NO_CAO_USD, NGUONG_DU_THAP_USD } from '@/lib/money-risk';
import { parseDeepLink } from '@/lib/analytics/deep-link-schema';
import { fmtUsd, fmtDate, fmtNative } from '../analytics-hub/_components/format';
import PaginationControl from '../analytics-hub/_components/PaginationControl';
import TrackPageView from '../analytics-hub/_components/TrackPageView';

export const dynamic = 'force-dynamic';

type PgProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

// Local mask (MEMBER only) — mirrors fetch-data.ts::maskEmail w/o pulling the
// Dashboard payload helper graph into this route bundle.
function maskEmailForRole(email: string | null | undefined, isMember: boolean): string {
  if (!email) return '—';
  if (!isMember) return email;
  const [local, domain] = email.split('@');
  if (!domain) return '••••••';
  const head = local.slice(0, 1);
  const tail = local.slice(-2);
  return `${head}${'*'.repeat(Math.max(3, local.length - 3))}${tail}@${domain}`;
}

// M2-b (2026-08-07 · FIX-M2): thêm PAYMENT_ISSUE để đồng bộ với W12 dangerStatus
// (fetch-data.ts). Trước fix: CID PAYMENT_ISSUE (rank 0 ở W12, đang có alert
// CRITICAL) KHÔNG hiện ở /cid-risk — 4 danh sách lệch nhau (dangerStatus /
// RISK_STATUSES / STATUSES / CID_RISK_STATUS).
const RISK_STATUSES = ['LIMITED', 'SUSPENDED', 'CANCELLED', 'LOW_BAL', 'PAUSED', 'DEACTIVE', 'PAYMENT_ISSUE'];

export default async function CidRiskPage({ searchParams }: PgProps) {
  const session = await requireSession();
  const { wsRole } = await getEffectiveRole(session);
  const isMember = !session.isSystem && !(wsRole && hasAtLeast(wsRole, 'LEADER'));

  const spRaw = await searchParams;
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(spRaw)) {
    if (typeof v === 'string') sp.set(k, v);
  }
  const parsed = parseDeepLink('cid-risk', sp);

  // Header count via dashboard payload (RULE-9 reuse).
  let headerCount = 0;
  try {
    const payload = await fetchDashboardData(session, '4W', 'AGGREGATE_DOMAIN');
    headerCount = payload.side.cidRisk.length;
  } catch (e) {
    if (e instanceof MembershipInactiveError) redirect('/limbo');
    throw e;
  }

  const filter = await visibleAccountsFilter(session);

  // Risk bucket predicate — same semantics as DATA_CONTRACT §7.6.
  // M2 (2026-08-07 · money-backlog D6/D7 · CANON §3):
  //   Dấu balance = chỉ báo loại tài khoản. Hai nhánh OR đối xứng theo dấu:
  //     prepay còn dư sắp cạn: bal ∈ (-20, 0)   — biên -20 dùng `gt` KHÔNG cảnh báo
  //     postpay nợ cao:        bal > +75         — biên +75 dùng `gt` KHÔNG cảnh báo
  //   Đồng bộ ngưỡng với W12 (fetch-data.ts) qua money-risk.ts.
  //   Trước M2: bracket đơn (bal >= 0 AND bal dưới ngưỡng cũ) chỉ bắt bal DƯƠNG nhỏ ⇒ gắn cờ nhầm postpay
  //   vừa mới nợ (an toàn) và bỏ sót cả prepay sắp cạn (bal âm) lẫn postpay nợ
  //   cao gần ngưỡng. Nhãn "Sắp hết dư · nợ $X" tự mâu thuẫn cũng đã xoá.
  const riskBucket: Prisma.GoogleAdsAccountWhereInput = parsed.status === 'risk' || parsed.status === undefined
    ? {
        OR: [
          { computedStatus: { in: RISK_STATUSES } },
          { status: { in: RISK_STATUSES } },
          // prepay còn dư sắp cạn — (-NGUONG_DU_THAP_USD, 0)
          {
            AND: [
              { balanceAmountUsd: { lt: 0 } },
              { balanceAmountUsd: { gt: -NGUONG_DU_THAP_USD } },
            ],
          },
          // postpay nợ cao — bal > NGUONG_NO_CAO_USD
          { balanceAmountUsd: { gt: NGUONG_NO_CAO_USD } },
        ],
      }
    : {
        OR: [
          { computedStatus: parsed.status },
          { status: parsed.status },
        ],
      };

  const currencyFilter: Prisma.GoogleAdsAccountWhereInput = parsed.currency
    ? { currency: parsed.currency }
    : {};

  const where: Prisma.GoogleAdsAccountWhereInput = {
    AND: [filter, riskBucket, currencyFilter],
  };

  const sortCol = parsed.sort;
  const order = parsed.order;
  const orderBy: Prisma.GoogleAdsAccountOrderByWithRelationInput =
    sortCol === 'balanceNative' ? { balanceAmount: order }
    : sortCol === 'lastPaymentDate' ? { lastPaymentDate: order }
    : sortCol === 'closedAt' ? { closedAt: order }
    : sortCol === 'cid' ? { cid: order }
    : { balanceAmountUsd: order }; // default balanceUsd

  const skip = (parsed.page - 1) * parsed.pageSize;

  const [rows, totalRows] = await Promise.all([
    prisma.googleAdsAccount.findMany({
      where,
      select: {
        id: true,
        cid: true,
        currency: true,
        status: true,
        computedStatus: true,
        balanceAmount: true,
        balanceAmountUsd: true,
        paymentThresholdAmount: true,
        currentThresholdAmount: true,
        lastPaymentDate: true,
        closedAt: true,
        loginEmail: { select: { loginEmail: true } },
      },
      orderBy,
      take: parsed.pageSize,
      skip,
    }),
    prisma.googleAdsAccount.count({ where }),
  ]);

  function riskReason(status: string | null | undefined, balUsd: number | null): string {
    const s = (status || '').toUpperCase();
    // M2-b (2026-08-07 · FIX-M2): PAYMENT_ISSUE phải bắt TRƯỚC moneyRisk() —
    // nếu để rơi xuống sẽ ra 'Cần kiểm tra' (nhãn rác), mất context nghiệp vụ
    // (thẻ VCC lỗi).
    if (s === 'PAYMENT_ISSUE') return 'Thanh toán lỗi · kiểm thẻ VCC';
    if (s === 'SUSPENDED') return 'Account bị Google đình chỉ';
    // CANON §4c · nhãn "Đã huỷ (chờ hoàn)" — không dùng "bị khoá" vì chủ động.
    if (s === 'CANCELLED') return 'Account đã huỷ · chờ hoàn tiền';
    // C9 (2026-08-06 · CANON §4c): DEACTIVE cùng nghiệp vụ chờ hoàn tiền.
    if (s === 'DEACTIVE') return 'Account deactivate · chờ hoàn tiền';
    if (s === 'LIMITED') return 'Account bị giới hạn budget';
    if (s === 'PAUSED') return 'Campaign paused chủ động';
    // M2 (2026-08-07): nhãn từ moneyRisk() — phân biệt "còn dư sắp cạn" (bal âm)
    // vs "nợ cao" (bal dương lớn) theo dấu balance. Xoá nhãn cũ tự mâu thuẫn
    // "Sắp hết dư · nợ $X" ("hết dư" và "nợ" là hai chiều ngược nhau).
    const risk = moneyRisk(balUsd);
    if (risk) return risk.label;
    return 'Cần kiểm tra';
  }

  return (
    <div className="max-w-[1400px] mx-auto px-3 md:px-5 py-5 bg-surface-page min-h-full space-y-4">
      <TrackPageView action="accounts.cid-risk.view" />

      <header className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold text-primary">CID Risk</h1>
          <div className="text-xs text-secondary mt-1">
            Danh sách CID cần chú ý · balance thấp, status bất thường, gần close. Click CID để mở account chi tiết.
          </div>
        </div>
        <div className="rounded-lg border border-decorative bg-surface-panel px-3 py-1.5 text-xs text-secondary">
          Hero: <span className="font-semibold text-primary">{headerCount}</span> CID nổi cờ (payload snapshot)
        </div>
      </header>

      {/* Filters row */}
      <FiltersRow status={parsed.status ?? 'risk'} currency={parsed.currency ?? ''} />

      <section className="rounded-xl border border-decorative bg-surface-panel overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-decorative text-secondary text-xs uppercase tracking-wide">
              <th scope="col" className="text-left px-3 py-2">CID</th>
              <th scope="col" className="text-left px-3 py-2">Email login</th>
              <th scope="col" className="text-left px-3 py-2">Status</th>
              <th scope="col" className="text-right px-3 py-2">Số dư / Nợ (native)</th>
              <th scope="col" className="text-right px-3 py-2">Số dư / Nợ (USD)</th>
              <th scope="col" className="text-right px-3 py-2">Threshold</th>
              <th scope="col" className="text-left px-3 py-2">Last pay</th>
              <th scope="col" className="text-left px-3 py-2">Closed</th>
              <th scope="col" className="text-left px-3 py-2">Lý do</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={9} className="text-center text-secondary py-8">
                  Không có CID nào khớp filter — bộ CID trong scope đang lành mạnh.
                </td>
              </tr>
            ) : (
              rows.map((r) => {
                const status = r.computedStatus || r.status || 'UNKNOWN';
                const balNative = r.balanceAmount == null ? null : Number(r.balanceAmount);
                const balUsd = r.balanceAmountUsd == null ? null : Number(r.balanceAmountUsd);
                const currency = (r.currency || 'USD').toUpperCase();
                const thresholdNative = r.currentThresholdAmount == null
                  ? r.paymentThresholdAmount == null ? null : Number(r.paymentThresholdAmount)
                  : Number(r.currentThresholdAmount);
                return (
                  <tr key={r.id} className="border-b border-decorative last:border-0">
                    <td className="text-left px-3 py-2">
                      <Link
                        href={`/accounts/${r.cid}`}
                        className="text-link font-semibold hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                      >
                        {r.cid}
                      </Link>
                    </td>
                    <td className="text-left px-3 py-2 text-primary">
                      {maskEmailForRole(r.loginEmail?.loginEmail ?? null, isMember)}
                    </td>
                    <td className="text-left px-3 py-2">
                      <StatusChip status={status} />
                    </td>
                    <td className="text-right px-3 py-2 tabular-nums">
                      {balNative == null
                        ? '—'
                        : balNative < 0
                          ? <span className="text-data-pos">còn dư {fmtNative(Math.abs(balNative), currency)}</span>
                          : balNative > 0
                            ? <span className="text-data-neg">nợ {fmtNative(balNative, currency)}</span>
                            : fmtNative(0, currency)}
                    </td>
                    <td className="text-right px-3 py-2 tabular-nums">
                      {balUsd == null
                        ? '—'
                        : balUsd < 0
                          ? <span className="text-data-pos">còn dư {fmtUsd(Math.abs(balUsd))}</span>
                          : balUsd > 0
                            ? <span className="text-data-neg">nợ {fmtUsd(balUsd)}</span>
                            : fmtUsd(0)}
                    </td>
                    <td className="text-right px-3 py-2 tabular-nums text-secondary">
                      {thresholdNative == null ? '—' : fmtNative(thresholdNative, currency)}
                    </td>
                    <td className="text-left px-3 py-2 text-secondary">
                      {r.lastPaymentDate ?? '—'}
                    </td>
                    <td className="text-left px-3 py-2 text-secondary">
                      {r.closedAt ? fmtDate(r.closedAt) : '—'}
                    </td>
                    <td className="text-left px-3 py-2 text-secondary">
                      {riskReason(status, balUsd)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </section>

      <PaginationControl page={parsed.page} pageSize={parsed.pageSize} totalRows={totalRows} />
    </div>
  );
}

function StatusChip({ status }: { status: string }) {
  const s = status.toUpperCase();
  // M2-b (2026-08-07 · FIX-M2): PAYMENT_ISSUE cùng nhóm đỏ với SUSPENDED — cả
  // hai đều là "tài khoản có sự cố cần can thiệp" (severity CRITICAL từ rules.ts).
  const cls = s === 'SUSPENDED' || s === 'PAYMENT_ISSUE' ? 'border-status-bad-line bg-status-bad-bg text-status-bad-fg'
    /* L2 fix: CANCELLED = final/inactive. Dùng utility Tier 2 (border-decorative /
       bg-surface-raised / text-secondary) thay alias legacy — text-secondary = n-600
       (giữ kỷ luật 2 bậc chữ Phase A-R, không mượn n-700 làm bậc thứ 3). */
    : s === 'CANCELLED' ? 'border-decorative bg-surface-raised text-secondary'
    : s === 'LIMITED' || s === 'PAUSED' ? 'border-status-warn-line bg-status-warn-bg text-status-warn-fg'
    /* K2: LOW_BAL merge với warn semantic (needs action tương tự PAUSED). */
    : s === 'LOW_BAL' ? 'border-status-warn-line bg-status-warn-bg text-status-warn-fg'
    : s === 'DEACTIVE' ? 'border-decorative bg-surface-raised text-secondary'
    : 'border-status-good-line bg-status-good-bg text-status-good-fg';
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${cls}`}>
      {s}
    </span>
  );
}

function FiltersRow({ status, currency }: { status: string; currency: string }) {
  // M2-b (2026-08-07 · FIX-M2): PAYMENT_ISSUE đặt CẠNH SUSPENDED (cùng nhóm
  // đỏ CRITICAL) — Jason chốt vị trí này.
  const STATUSES = ['risk', 'LIMITED', 'SUSPENDED', 'PAYMENT_ISSUE', 'CANCELLED', 'PAUSED', 'LOW_BAL', 'DEACTIVE', 'ACTIVE'];
  return (
    <div className="flex items-center gap-2 flex-wrap text-xs">
      <span className="text-secondary">Status:</span>
      {STATUSES.map((s) => {
        const active = s === status;
        return (
          <Link
            key={s}
            href={`/cid-risk?status=${encodeURIComponent(s)}${currency ? `&currency=${encodeURIComponent(currency)}` : ''}`}
            className={
              active
                ? 'min-h-[32px] px-3 py-1 rounded-md bg-action-primary text-white font-semibold flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-focus'
                : 'min-h-[32px] px-3 py-1 rounded-md border border-decorative bg-surface-panel text-primary hover:bg-surface-raised flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-focus'
            }
          >
            {s}
          </Link>
        );
      })}
    </div>
  );
}
