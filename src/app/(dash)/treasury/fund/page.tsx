// [HARD] K1 · RBAC-SURFACE (2026-08-14) — trang gate LEADER+ (D28-REV: ẨN HOÀN
// TOÀN qua nav, hit trực tiếp URL → 403 + audit + Telegram SECURITY). Biểu thức
// gate import từ @/lib/rbac-gate — CẤM khai lại (RULE-3). CẤM dùng showMoney để
// gate — che tiền ≠ chặn trang ([[feedback_role_borrowing_antipattern]]).
//
// K4 · FUND v2 (D114 · 17/08) · 2 nguồn dữ liệu founders + profitSplits.
// K4b · FUND UI/UX (D115 · D116 · 17/08) · thêm currentUserId + currentWorkspaceId
// cho hook `useCollapsedTiers` (localStorage key theo (userId, workspaceId) · D115c).

import Link from 'next/link';
import { Icon } from '@/components/shell/icons';
import { requireSession, type Role } from '@/lib/auth';
import { evaluateWsRole, requireTreasuryWrite } from '@/lib/rbac-gate';
import { recordRoleEscalation } from '@/lib/access-alert';
import { fundRepo, expenseRepo, topupRepo, profitSplitRepo, cashFlowSummary, computeRateMatrix } from '@/lib/treasury';
import { scopeWorkspaceId, writeWorkspaceId } from '@/lib/ws-scope';
import { prisma } from '@/lib/db';
import FundWorkspace from './FundWorkspace';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const LEADER_MIN: Role = 'LEADER';

export default async function FundPage() {
  const session = await requireSession();
  const { allowed, wsRole } = await evaluateWsRole(session, LEADER_MIN);

  if (!allowed) {
    await recordRoleEscalation(session, {
      target: '/treasury/fund',
      requiredRole: LEADER_MIN,
      actualRole: wsRole ?? session.role ?? 'STAFF',
    }).catch(() => {});

    return (
      <div className="max-w-2xl mx-auto py-16 px-4">
        <div className="rounded-xl border border-status-bad-line bg-status-bad-bg p-8 text-center">
          <div className="flex justify-center mb-3 text-secondary"><Icon name="lock" size={36} /></div>
          <div className="text-lg font-semibold text-status-bad-fg mb-1">403 · Không đủ quyền</div>
          <p className="text-sm text-data-neg">
            Fund chỉ dành cho LEADER trở lên. Nếu cần quyền, liên hệ Owner workspace.
          </p>
          <div className="mt-6">
            <Link
              href="/dashboard"
              className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-md border border-status-bad-line bg-white text-data-neg font-semibold hover:bg-status-bad-bg focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
            >
              ← Dashboard
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // K4b · D116b · HAI LỚP QUYỀN — canWrite (LEADER+) mở CỬA THÊM.
  const canWrite = (await requireTreasuryWrite(session)).allowed;

  // K4 · D114 · canManageContrib (FOUNDER+) gác ProfitSplit ĐỊNH GIÁ TIỀN.
  const writeWsId = await writeWorkspaceId(session);
  const founderMembership = session.isSystem
    ? null
    : await prisma.membership.findFirst({
        where: { workspaceId: writeWsId, userId: session.sub },
        select: { role: true },
      });
  const canManageContrib = session.isSystem || (founderMembership?.role === 'FOUNDER');

  const ws = await scopeWorkspaceId(session);
  const founders = writeWsId != null
    ? await prisma.membership.findMany({
        where: { workspaceId: writeWsId, role: 'FOUNDER' },
        include: { user: { select: { id: true, name: true, email: true } } },
        orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
      })
    : [];
  const founderOptions = founders.map((m) => ({ id: m.user.id, name: m.user.name, email: m.user.email }));

  // K4c · V4 · TÁCH TRUY VẤN: withdrawals (Rút quỹ) ↔ expenses (khác) — một dòng
  // Expense xuất hiện ở đúng MỘT tab. Vế "Đã rút" trong HoldingsPanel giữ nguyên
  // bộ lọc category='Rút quỹ' (bất biến K4b · guard (k)).
  const [contributions, topups, withdrawals, expenses, summary, rateMatrix, profitSplits, currencies, accountTypes, expenseCategories, affiliateOffers] = await Promise.all([
    fundRepo.list({ workspaceId: ws }),
    topupRepo.list({ workspaceId: ws }),
    expenseRepo.list({ category: 'Rút quỹ', workspaceId: ws }),
    prisma.expense.findMany({
      where: {
        ...(ws !== undefined ? { workspaceId: ws } : {}),
        NOT: { category: 'Rút quỹ' },
      },
      orderBy: { date: 'desc' },
    }),
    cashFlowSummary({ workspaceId: ws }),
    computeRateMatrix(ws ?? null, 6),
    writeWsId != null ? profitSplitRepo.list({ workspaceId: writeWsId }) : Promise.resolve([]),
    prisma.currency.findMany({ where: { active: true }, select: { id: true, code: true, name: true, decimals: true }, orderBy: [{ order: 'asc' }, { code: 'asc' }] }),
    prisma.taxonomy.findMany({
      where: { kind: 'ACCOUNT_TYPE', active: true, OR: [{ workspaceId: null }, ...(ws != null ? [{ workspaceId: ws }] : [])] },
      select: { value: true },
      orderBy: { order: 'asc' },
    }),
    // K4c · D118 ruling: danh mục khoản chi ĐỌC từ Taxonomy (K7a-v2 nạp seed).
    // CẤM hằng danh sách trong code (V6c · guard (m)).
    prisma.taxonomy.findMany({
      where: { kind: 'EXPENSE_CATEGORY', active: true, OR: [{ workspaceId: null }, ...(ws != null ? [{ workspaceId: ws }] : [])] },
      select: { value: true },
      orderBy: { order: 'asc' },
    }),
    prisma.affiliateOffer.findMany({
      where: { ...(ws != null ? { workspaceId: ws } : {}) },
      select: { id: true, offerName: true },
      orderBy: { offerName: 'asc' },
      take: 500,
    }),
  ]);

  const serialize = (rows: unknown[]) =>
    JSON.parse(JSON.stringify(rows, (_k, v) => (typeof v === 'bigint' ? String(v) : v)));

  return (
    <FundWorkspace
      initialContributions={serialize(contributions)}
      initialTopups={serialize(topups)}
      initialWithdrawals={serialize(withdrawals)}
      initialExpenses={serialize(expenses)}
      initialSummary={JSON.parse(JSON.stringify(summary))}
      initialRateMatrix={rateMatrix}
      initialProfitSplits={serialize(profitSplits)}
      currencies={currencies}
      accountTypes={accountTypes.map((t) => t.value)}
      expenseCategories={expenseCategories.map((t) => t.value)}
      affiliateOffers={affiliateOffers}
      founders={founderOptions}
      canWrite={canWrite}
      canManageContrib={canManageContrib}
      currentUserId={session.sub}
      currentWorkspaceId={writeWsId ?? null}
    />
  );
}
