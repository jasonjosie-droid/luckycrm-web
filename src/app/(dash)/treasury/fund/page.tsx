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
import { hasPermission } from '@/lib/permissions/server';
import { evaluateWsRole, canWriteTreasury } from '@/lib/rbac-gate';
import { recordRoleEscalation } from '@/lib/access-alert';
import { fundRepo, expenseRepo, topupRepo, profitSplitRepo, cashFlowSummary, computeRateMatrix, adsCostForPeriod } from '@/lib/treasury';
import { loadExpenseInputs } from '@/lib/treasury/expense-inputs';
import { scopeWorkspaceId, writeWorkspaceId } from '@/lib/ws-scope';
import { prisma } from '@/lib/db';
import FundWorkspace from './FundWorkspace';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const LEADER_MIN: Role = 'LEADER';

// K5b · V5 · Kỳ MẶC ĐỊNH khi URL không mang ?from=&to= — 12 tháng gần nhất
// (khớp /expenses · DateRangePicker sẻ chia — RULE-3 · một nguồn cho bộ chọn kỳ).
function defaultRange(): { from: string; to: string } {
  const now = new Date();
  const toY = now.getUTCFullYear();
  const toM = String(now.getUTCMonth() + 1).padStart(2, '0');
  const toD = String(now.getUTCDate()).padStart(2, '0');
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
  const fromY = start.getUTCFullYear();
  const fromM = String(start.getUTCMonth() + 1).padStart(2, '0');
  return { from: `${fromY}-${fromM}-01`, to: `${toY}-${toM}-${toD}` };
}
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
function normDate(raw: string | string[] | undefined): string | null {
  const s = Array.isArray(raw) ? raw[0] : raw;
  if (!s || !DATE_RE.test(s)) return null;
  return s;
}

export default async function FundPage(
  { searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> },
) {
  const session = await requireSession();
  // §K6-β3-b-2 · D225 · gate `/treasury/fund/` OR-mở: role LEADER+ (mặc định
  // giữ, FOUNDER+ luôn qua) HOẶC caller được cấp permKey `fund`. LEADER dự
  // bị/STAFF được tick `fund` qua PC v2 sẽ vào được trang mà không cần role
  // LEADER cứng. FOUNDER giữ nguyên (D045 · D039) — evaluateWsRole('LEADER')
  // đã bao FOUNDER+. Page CẤM khai lại hasAtLeast (RULE-3 · kt-k1) — dùng
  // thẳng `allowed` từ evaluateWsRole.
  const { allowed: roleAllowed, wsRole } = await evaluateWsRole(session, LEADER_MIN);
  const fundVisible = await hasPermission(session, 'fund');
  const allowed = roleAllowed || fundVisible;

  if (!allowed) {
    await recordRoleEscalation(session, {
      target: '/treasury/fund',
      requiredRole: LEADER_MIN,
      actualRole: wsRole ?? session.role ?? 'STAFF',
    }).catch(() => {});

    return (
      <div className="max-w-2xl mx-auto py-sp-10 px-sp-2">
        <div className="rounded-box border border-status-bad-line bg-status-bad-bg p-8 text-center">
          <div className="flex justify-center mb-3 text-secondary"><Icon name="lock" size={36} /></div>
          <div className="text-lg font-semibold text-status-bad-fg mb-1">403 · Không đủ quyền</div>
          <p className="text-sm text-data-neg">
            Fund chỉ dành cho LEADER trở lên. Nếu cần quyền, liên hệ Owner workspace.
          </p>
          <div className="mt-6">
            <Link
              href="/dashboard"
              className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-field border border-status-bad-line bg-white text-data-neg font-semibold hover:bg-status-bad-bg focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
            >
              ← Dashboard
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // K4b · D116b · HAI LỚP QUYỀN — canWrite mở CỬA THÊM. K6-α-FIX-1 (D169) · dùng
  // building block canWriteTreasury (đọc CHÍNH TREASURY_WRITE_MIN nội bộ rbac-gate.ts).
  // Page KHÔNG biết bậc — K6-β đổi nguồn sang Permission table, page 0 dòng.
  const canWrite = await canWriteTreasury(session);

  // §K6-β3-b-2 · D226 · gate tab "Chi phí" trong FundWorkspace ExpenseLedger
  // embed. Component thuần: check tại host page, truyền boolean xuống.
  const expenseVisible = await hasPermission(session, 'expense');

  // K4 · D114 · canManageContrib (FOUNDER+) gác ProfitSplit ĐỊNH GIÁ TIỀN.
  const writeWsId = await writeWorkspaceId(session);
  const founderMembership = session.isSystem
    ? null
    : await prisma.membership.findFirst({
        where: { workspaceId: writeWsId, userId: session.sub },
        select: { role: true },
      });
  const canManageContrib = session.isSystem || (founderMembership?.role === 'FOUNDER');
  // K-TOPUP-CRUD-α+ δ (D356 · Jason phán 05/09 Q86 = FOUNDER-only): mirrors K9b
  // server sàn (checkApiRole('FOUNDER')). Same predicate as canManageContrib —
  // both are workspace-scoped FOUNDER+, kept as a separate name so the intent
  // (client gate for inline "+ Tạo mới nơi giữ tiền") is legible at the callsite.
  const canCreateTreasuryAccount = canManageContrib;

  const ws = await scopeWorkspaceId(session);

  // K5b · V5 · KỲ đọc từ URL, fallback 12 tháng gần nhất. Kỳ CHỈ áp cho Tầng 2·3·4
  // và ô "Lãi/Lỗ kỳ" ở Tầng 0 (D126a). LUỸ KẾ (Quỹ Giữ · Còn giữ · Số dư ròng ·
  // HoldingsPanel Tầng 1) KHÔNG cắt — D126: cắt Quỹ Giữ = bóp méo D69.
  const sp = (await searchParams) ?? {};
  const def = defaultRange();
  const from = normDate(sp.from) ?? def.from;
  const to = normDate(sp.to) ?? def.to;

  // K5a · V4 · MỘT nguồn cho hai truy vấn dùng chung ở hai trang có ExpenseLedger.
  // Danh mục EXPENSE_CATEGORY + FOUNDER options khai ở `@/lib/treasury/expense-inputs`,
  // `/expenses` cùng import — chép where sang trang thứ hai = lệch nhau khi ai sửa.
  const inputsP = loadExpenseInputs(ws, writeWsId);

  // K4c · V4 · TÁCH TRUY VẤN: withdrawals (Rút quỹ) ↔ expenses (khác) — một dòng
  // Expense xuất hiện ở đúng MỘT tab. Vế "Đã rút" trong HoldingsPanel giữ nguyên
  // bộ lọc category='Rút quỹ' (bất biến K4b · guard (k)).
  // K5b · V5 · Kỳ áp cho: expenses (date filter), commissions (earnedMonth),
  // adsCost. contributions/profitSplits KHÔNG cắt (D126 · luỹ kế).
  const fromMonth = from.slice(0, 7);
  const toMonth = to.slice(0, 7);

  const [contributions, topups, withdrawals, expenses, summary, rateMatrix, profitSplits, currencies, accountTypes, inputs, affiliateOffers, treasuryAccounts, contributionsInPeriod, commissionsInPeriod, adsCost] = await Promise.all([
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
    inputsP,
    prisma.affiliateOffer.findMany({
      where: { ...(ws != null ? { workspaceId: ws } : {}) },
      select: { id: true, offerName: true },
      orderBy: { offerName: 'asc' },
      take: 500,
    }),
    // K-TOPUP-CRUD-α+ δ (D354 vế ii · D058 · D041): TreasuryAccount list feeds
    // the new "Nạp vào" dropdown in TopupFormModal + delete-confirm modal shows
    // the destinationAccount name. Only active accounts + scoped to current ws.
    prisma.treasuryAccount.findMany({
      where: { ...(ws != null ? { workspaceId: ws } : {}), active: true },
      select: { id: true, kind: true, name: true, active: true },
      orderBy: [{ kind: 'asc' }, { name: 'asc' }],
    }),
    // K5b · V5 · D126b · "Góp trong kỳ" cho HoldingsPanel — subset contributions
    // theo `date` trong [from,to]. KHÔNG dùng để tính Quỹ Giữ (đó là luỹ kế).
    // Field `date` khớp ContributionRow (ContributionLedger.tsx:23).
    fundRepo.list({ workspaceId: ws }).then((all) => all.filter((c) => {
      const d = (c as { date?: string }).date ?? '';
      return d >= from && d <= to;
    })),
    // K5b · V4 · Commissions phát sinh trong kỳ (accrual · earnedMonth) — chỉ
    // dùng cho widget P&L, KHÔNG đè lên Analytics Hub. Cột VNĐ tính TẠI CHỖ:
    // cur=VND ⇒ grossAmount; cur≠VND đã bán ⇒ grossAmount × saleRateVnd; else
    // cảnh báo (chưa bán = float · CẤM quy đổi · D31).
    prisma.commissionEntry.findMany({
      where: {
        ...(ws !== undefined ? { workspaceId: ws } : {}),
        earnedMonth: { gte: fromMonth, lte: toMonth },
      },
      select: { id: true, currency: true, grossAmount: true, saleRateVnd: true, soldAt: true },
    }),
    // K5b · V4 · Ads Cost VNĐ trong kỳ — HÀM DUY NHẤT (RULE-3). Bonus × 0 bởi
    // paymentsTotalUsd là settled (không chứa Bonus).
    adsCostForPeriod(ws ?? null, from, to),
  ]);
  const founderOptions = inputs.founderOptions;
  const expenseCategories = inputs.categories;

  // K5b · V4 · P&L KỲ tính server-side. VNĐ nhất quán — CẤM Wise-frozen cho kế
  // toán (D30a). Bonus KHÔNG vào bất kỳ vế nào (D31b · R9): paymentsTotalUsd
  // là settled (không chứa Bonus) · Expense/Commission không có Bonus.
  // Ba vế:
  //   Commission VNĐ (kỳ)   = Σ (earnedMonth ∈ kỳ · cur=VND) grossAmount
  //                         + Σ (earnedMonth ∈ kỳ · cur≠VND · đã bán) grossAmount × saleRateVnd
  //   Ads Cost VNĐ (kỳ)     = adsCost.period.totalVnd
  //   Chi phí khác VNĐ (kỳ) = Σ (Expense, date ∈ kỳ, cur=VND, category ≠ 'Rút quỹ',
  //                              excludeFromFund=false) amount
  // Lãi/Lỗ VNĐ (kỳ) = Commission − Ads Cost − Chi phí khác.
  let commissionsVnd = 0;
  let commissionsUnsoldCount = 0;
  for (const c of commissionsInPeriod) {
    const cur = (c.currency || 'VND').toUpperCase();
    const gross = Number(c.grossAmount);
    if (!Number.isFinite(gross)) continue;
    if (cur === 'VND') { commissionsVnd += gross; continue; }
    const rate = c.saleRateVnd != null ? Number(c.saleRateVnd) : null;
    if (c.soldAt != null && rate != null && Number.isFinite(rate)) {
      commissionsVnd += gross * rate;
    } else {
      commissionsUnsoldCount += 1;
    }
  }
  const otherExpenseInPeriod = await prisma.expense.findMany({
    where: {
      ...(ws !== undefined ? { workspaceId: ws } : {}),
      date: { gte: from, lte: to },
      NOT: { category: 'Rút quỹ' },
    },
    select: { amount: true, currency: true, excludeFromFund: true },
  });
  let otherExpenseVnd = 0;
  let expenseNonVndCount = 0;
  let expenseExcludedCount = 0;
  for (const e of otherExpenseInPeriod) {
    const cur = (e.currency || 'VND').toUpperCase();
    if (cur !== 'VND') { expenseNonVndCount += 1; continue; }
    if (e.excludeFromFund) { expenseExcludedCount += 1; continue; }   // D30b — không trừ vào quỹ chung
    const n = Number(e.amount);
    if (Number.isFinite(n)) otherExpenseVnd += n;
  }
  const adsCostVndInPeriod = adsCost.period.totalVnd;
  const netVnd = commissionsVnd - adsCostVndInPeriod - otherExpenseVnd;
  // D142 · V3 · Widget CHỈ ra số khi CẢ BA vế tính được đầy đủ (`hoặc` → `và`).
  // Trước đây dùng `hoặc` ⇒ có 1 vế là in ra P&L bịa (ngầm coi vế thiếu = 0).
  // Vi phạm D127b — số bịa ở đây chảy thẳng vào chia tiền.
  //
  // Mặt DƯƠNG (E17): đủ ba vế ⇒ VẪN ra số bình thường, không siết đến câm vĩnh viễn.
  //   hasAdsData         = có row Ads Cost đã quy đổi được (≥1 tháng có tỷ giá)
  //   hasCommissionData  = mọi commission trong kỳ đều tính được VNĐ (0 unsold non-VND)
  //   hasOtherExpenseData= mọi chi phí khác trong kỳ đều tính được VNĐ (0 non-VND uncounted)
  // Kỳ rỗng (0 commission / 0 expense) ⇒ mặc định hasData=true (0 là câu trả lời hợp lệ).
  const pnlHasAdsData = adsCost.period.coveredRowCount > 0;
  const pnlHasCommissionData = commissionsUnsoldCount === 0;
  const pnlHasOtherExpenseData = expenseNonVndCount === 0;

  const serialize = (rows: unknown[]) =>
    JSON.parse(JSON.stringify(rows, (_k, v) => (typeof v === 'bigint' ? String(v) : v)));

  // K-TREASURY-FUND-V2-α (D383): route footer "Đồng bộ lần cuối" pill — spec:441.
  // Computed SERVER-SIDE (0 new query, vế⑥) so SSR + client hydration render
  // the SAME string (client `new Date()` in a 'use client' component would
  // mismatch between server-render and hydration pass).
  const lastSyncTime = new Date().toLocaleTimeString('en-GB', { hour12: false });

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
      expenseCategories={expenseCategories}
      affiliateOffers={affiliateOffers}
      treasuryAccounts={treasuryAccounts}
      canCreateTreasuryAccount={canCreateTreasuryAccount}
      founders={founderOptions}
      canWrite={canWrite}
      canManageContrib={canManageContrib}
      expenseVisible={expenseVisible}
      currentUserId={session.sub}
      currentWorkspaceId={writeWsId ?? null}
      period={{ from, to }}
      contributionsInPeriod={serialize(contributionsInPeriod)}
      pnl={{
        commissionsVnd,
        adsCostVnd: adsCostVndInPeriod,
        otherExpenseVnd,
        netVnd,
        hasAdsData: pnlHasAdsData,
        hasCommissionData: pnlHasCommissionData,     // D142 · V3
        hasOtherExpenseData: pnlHasOtherExpenseData, // D142 · V3
        warnings: {
          commissionsUnsoldCount,
          expenseNonVndCount,
          expenseExcludedCount,
          adsUnclassifiedCidCount: adsCost.period.unclassifiedAccountIds.length,
          adsMissingRateRowCount: adsCost.period.missingRateRowCount,
        },
      }}
      lastSyncTime={lastSyncTime}
    />
  );
}
