import Link from 'next/link';
import { prisma } from '@/lib/db';
import { requireSession, canWrite, hasAtLeast , hasWsRole } from '@/lib/auth';
import { visibleAccountsFilter, visibleEmployeesFilter } from '@/lib/access';
import { withWorkspaceScope, scopeWorkspaceId } from '@/lib/ws-scope';
import { serialize } from '@/lib/prisma-serialized';
import AccountsFilter, { STATUS_LABEL } from './AccountsFilter';
import AccountsTableClient from './AccountsTableClient';
import { MONEY_LABELS } from '@/lib/field-registry';

export const dynamic = 'force-dynamic';

const STATUS_OPTIONS = ['OK', 'PAYMENT_DUE_SOON', 'PAYMENT_ISSUE', 'SUSPENDED', 'CANCELLED', 'LIMITED', 'NO_DATA', 'SYNC_ERROR'];

// K5b · V0 · D127a·c · Loại TK theo Taxonomy MỞ (D90). Filter `at`:
//   sp.at === ''      ⇒ tất cả
//   sp.at === 'null'  ⇒ CID chưa phân loại (accountType IS NULL) — tường minh
//   sp.at === '<val>' ⇒ CID mang đúng giá trị đó
// Ngoài scope filter, page cũng ĐẾM ĐỘC LẬP CID chưa phân loại của cả WS để
// hiện cảnh báo cần gán (D99 vế 3 · lối vào phải có).
export default async function AccountsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; employee?: string; country?: string; type?: string; hideZero?: string; at?: string }> }) {
  const session = await requireSession();
  const sp = await searchParams;
  const baseWhere = await visibleAccountsFilter(session);

  // K5b · V0 · filter accountType (Loại TK). 'null' là giá trị được duyệt riêng
  // (không phải chuỗi 'null' của DB) — tường minh cho "chưa phân loại".
  const atFilter =
    sp.at === 'null' ? { accountType: null } :
    (sp.at && sp.at.length > 0 ? { accountType: sp.at } : {});

  const where = {
    ...baseWhere,
    ...(sp.q ? { OR: [{ cid: { contains: sp.q } }, { accountName: { contains: sp.q } }] } : {}),
    ...(sp.status ? { computedStatus: sp.status } : {}),
    ...(sp.employee ? { assignedEmployeeId: Number(sp.employee) } : {}),
    ...(sp.country ? { country: sp.country } : {}),
    ...(sp.type === 'mcc' ? { isManager: true } : sp.type === 'standard' ? { isManager: false } : {}),
    ...atFilter,
    ...(sp.hideZero === '1' ? {
      NOT: {
        OR: [
          { spendTotal: { gt: 0 } },
          { campaignsCost: { gt: 0 } },
          { totalSpendAmount: { gt: 0 } },
        ],
      },
    } : {}),
  };

  // go-live-3f X4: explicit filter (ALS extension unreliable across Next.js prod bundles,
  // per P-B.3 lesson). Employee dropdown scopes by active workspace.
  const empFilter = await visibleEmployeesFilter(session);
  // K5b · V0 · WS scope cho Taxonomy đọc: cùng luật với loadExpenseInputs (RULE-3).
  const wsForTax = await scopeWorkspaceId(session);
  // K5b · V0 · FOUNDER+ cho hành động gán Loại TK — gác Ở MÁY CHỦ (M3b · D124a).
  // Truyền xuống client CHỈ để ẩn cần gạt (client hint), quyết định vẫn ở API.
  const canAssignAccountType = await hasWsRole(session, 'FOUNDER');
  // §ACCTYPE-2AXIS · V5 (D260 · 25/08) · Trục Trách nhiệm thanh toán cùng bậc FOUNDER —
  // quyết cách tính Bonus (writers/ads-cost.ts). Client hint; server /api/accounts/bulk gác thật.
  const canAssignPayResponsibility = canAssignAccountType;
  const [accounts, employees, statusCounts, countryRows, accountTypeRows, unclassifiedCount] = await withWorkspaceScope(session, () => Promise.all([
    prisma.googleAdsAccount.findMany({
      where, orderBy: { updatedAt: 'desc' },
      include: {
        loginEmail: { select: { loginEmail: true } },
        assignedEmployee: { select: { name: true } },
        // IA/N1b-1 (2026-08-12): cột Offer (§4.5c) — trả lại vị trí cột `Project`
        // mà N0 gỡ cùng model Project. Chỉ hiển thị, không bulk gán (§4.5d).
        affiliateOffer: { select: { id: true, offerName: true } },
        _count: { select: { campaigns: true } },
      },
    }),
    prisma.employee.findMany({ where: { AND: [empFilter, { status: 'ACTIVE' }] }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
    prisma.googleAdsAccount.groupBy({ by: ['computedStatus'], _count: true, where: baseWhere }),
    prisma.googleAdsAccount.groupBy({ by: ['country'], _count: true, where: { ...baseWhere, country: { not: null } }, orderBy: { _count: { country: 'desc' } } }),
    // K5b · V0 · D127a·c · Taxonomy(ACCOUNT_TYPE) — cùng khuôn loadExpenseInputs.
    prisma.taxonomy.findMany({
      where: {
        kind: 'ACCOUNT_TYPE',
        active: true,
        OR: [{ workspaceId: null }, ...(wsForTax != null ? [{ workspaceId: wsForTax }] : [])],
      },
      select: { value: true },
      orderBy: { order: 'asc' },
    }),
    // K5b · V0 · ĐẾM ĐỘC LẬP CID chưa phân loại toàn WS (không lồng filter khác)
    // để hiện cảnh báo + lối đi. baseWhere đã kèm workspace visibility.
    prisma.googleAdsAccount.count({ where: { ...baseWhere, accountType: null } }),
  ]));
  const countries = countryRows.map((r) => r.country).filter((c): c is string => !!c);
  const accountTypes = accountTypeRows.map((t) => t.value);

  const counts = Object.fromEntries(statusCounts.map((s) => [s.computedStatus || 'NO_DATA', s._count])) as Record<string, number>;
  const total = Object.values(counts).reduce((s, n) => s + n, 0);

  const qs = new URLSearchParams(sp as Record<string, string>).toString();

  return (
    <div>
      <h1 className="text-2xl font-strong mb-1">Accounts</h1>
      <p className="muted text-sm mb-4">Quản lý CID, billing, threshold, payment. {total} tài khoản trong phạm vi quyền của bạn.</p>

      <div className="grid grid-cols-4 md:grid-cols-8 gap-2 mb-4">
        {STATUS_OPTIONS.map((s) => (
          <Link key={s} href={`/accounts?status=${s}`} className="card px-3 py-2 text-center hover:opacity-90" style={{ borderColor: sp.status === s ? 'var(--ink)' : undefined }}>
            <div className="text-xl font-strong font-mono" style={{ color: ['SUSPENDED', 'CANCELLED', 'PAYMENT_ISSUE', 'LIMITED', 'PAYMENT_DUE_SOON', 'SYNC_ERROR'].includes(s) ? 'var(--badge-bad-bg)' : (s === 'OK' ? 'var(--badge-good-bg)' : 'var(--text-secondary)') }}>{counts[s] || 0}</div>
            <div className="text-xs muted">{STATUS_LABEL[s] ?? s.replace(/_/g, ' ')}</div>
          </Link>
        ))}
      </div>

      <AccountsFilter employees={employees} countries={countries} accountTypes={accountTypes} sp={sp} />

      {/* K5b · V0 · D127a·c · Cảnh báo CID chưa phân loại (D99 vế 3 · lối đi tiếp).
          Trạng thái RỖNG hôm nay là bình thường (155/155 rỗng, D127) — hiện tường
          minh, KHÔNG bịa loại. FOUNDER+ thấy nút "Gán ngay"; vai thấp chỉ đọc. */}
      {unclassifiedCount > 0 && (
        <div className="card p-3 mt-3 flex items-center gap-3 flex-wrap" style={{ borderColor: 'var(--status-warn-border)', background: 'var(--status-warn-bg)' }}>
          <div className="flex-1 text-sm">
            <b>{unclassifiedCount} tài khoản chưa gán Loại TK.</b>{' '}
            <span className="muted">Loại TK (Invoice · Ngưỡng · …) là khoá quy đổi tiền — CID chưa gán sẽ KHÔNG xuất hiện trong {MONEY_LABELS.adsCost.label} VNĐ, chỉ hiện ở phần USD.</span>
          </div>
          <Link href="/accounts?at=null" className="lp-btn" title="Lọc để chỉ hiện CID chưa phân loại">Xem {unclassifiedCount} CID</Link>
        </div>
      )}

      <div className="mt-4">
        <AccountsTableClient
          rows={serialize(accounts.map((a) => ({
            ...a,
            lastSyncAt: a.lastSyncAt ? a.lastSyncAt.toISOString() : null,
          })))}
          employees={employees}
          accountTypes={accountTypes}
          canWrite={await hasWsRole(session, 'STAFF')}
          canDelete={await hasWsRole(session, 'LEADER')}
          canAssignAccountType={canAssignAccountType}
          canAssignPayResponsibility={canAssignPayResponsibility}
          queryString={qs}
        />
      </div>

    </div>
  );
}
