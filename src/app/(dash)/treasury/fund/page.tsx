// [HARD] K1 · RBAC-SURFACE (2026-08-14) — trang gate LEADER+ (D28-REV: ẨN HOÀN
// TOÀN qua nav, hit trực tiếp URL → 403 + audit + Telegram SECURITY). Biểu thức
// gate import từ @/lib/rbac-gate — CẤM khai lại (RULE-3). CẤM dùng showMoney để
// gate — che tiền ≠ chặn trang ([[feedback_role_borrowing_antipattern]]).
//
// K4 · FUND v2 (D114 · 17/08) · thêm 2 nguồn dữ liệu:
//   - founders: FOUNDER+ của workspace hiện tại (Membership.role) → dropdown Người Góp.
//   - profitSplits: chia lãi tháng × người (D38 · D72) → panel M10.
// Cả hai đọc Ở MÁY CHỦ, pass qua props (không mở API mới cho client).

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

  // K3a-v2-HOTFIX-2 · V-H2-1 · D94: canWrite tính Ở MÁY CHỦ qua CÙNG `TREASURY_WRITE`
  // mà 2 route /api/treasury/{fund,topup} POST đang dùng (rbac-gate.ts:42). Cổng trang ·
  // nút bấm · cửa API đọc MỘT nguồn — K6 đổi nguồn sang `Permission` (M11) thì cả ba
  // đi theo, call-site không phải sửa lần hai (cùng khuôn Currency D89 / Taxonomy D90).
  // K11 (D95): canWrite qua TREASURY_WRITE — server đọc thang 3 bậc từ role-rank.mjs.
  // ⇒ tài khoản FOUNDER thấy trang nhưng không có nút nào để nhập (4 nút ẩn + 2 nút khoá).
  const canWrite = (await requireTreasuryWrite(session)).allowed;

  // K4 · FUND v2 (D114): FOUNDER+ có quyền ghi vốn góp / chia lãi ProfitSplit.
  // Kiểm ở MÁY CHỦ trên Membership.role của workspace ghi (writeWorkspaceId), không đọc User.role.
  const writeWsId = await writeWorkspaceId(session);
  const founderMembership = session.isSystem
    ? null
    : await prisma.membership.findFirst({
        where: { workspaceId: writeWsId, userId: session.sub },
        select: { role: true },
      });
  const canManageContrib = session.isSystem || (founderMembership?.role === 'FOUNDER');

  // P-B.3 fix: EXPLICIT workspace filter (reliable, no ALS dependency). A regular
  // owner sees only their workspace; SYSTEM (undefined) sees all. This includes
  // the summary/"data tổng" via cashFlowSummary({ workspaceId }).
  const ws = await scopeWorkspaceId(session);
  // K4 · V1: danh sách người góp = FOUNDER+ của workspace ghi hiện tại (D114 · D45).
  //   - Nguồn RBAC = Membership.role (KHÔNG đọc User.role — nợ hai nguồn K6).
  //   - workspaceId của dropdown lấy từ writeWsId (workspace mà row sẽ được gắn vào).
  //   - Nếu writeWsId null ⇒ không có founder ⇒ dropdown rỗng ⇒ UI hiện cảnh báo.
  const founders = writeWsId != null
    ? await prisma.membership.findMany({
        where: { workspaceId: writeWsId, role: 'FOUNDER' },
        include: { user: { select: { id: true, name: true, email: true } } },
        orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
      })
    : [];
  const founderOptions = founders.map((m) => ({ id: m.user.id, name: m.user.name, email: m.user.email }));

  const [contributions, topups, withdrawals, summary, rateMatrix, profitSplits, currencies, accountTypes, affiliateOffers] = await Promise.all([
    fundRepo.list({ workspaceId: ws }),
    topupRepo.list({ workspaceId: ws }),
    expenseRepo.list({ category: 'Rút quỹ', workspaceId: ws }),
    cashFlowSummary({ workspaceId: ws }),
    computeRateMatrix(ws ?? null, 6),   // K3a-v2 · V4 · GIÁ MUA per tháng × loạiTK × đơn vị
    // K4 · V2: chia lãi tháng × người (D38 · D72). Chỉ đọc trong writeWsId (đã kiểm quyền).
    // Nếu session không có writeWsId (SYSTEM view=all) → list rỗng để UI không lộ leak.
    writeWsId != null ? profitSplitRepo.list({ workspaceId: writeWsId }) : Promise.resolve([]),
    // K3a-v2-FIX-2 · V-F2-1 · dropdown Currency (D89 · dùng chung toàn hệ, không scope ws)
    prisma.currency.findMany({ where: { active: true }, select: { id: true, code: true, name: true, decimals: true }, orderBy: [{ order: 'asc' }, { code: 'asc' }] }),
    // K3a-v2-FIX-2 · V-F2-1 · dropdown Loại TK (D90 · Taxonomy, global + per-ws)
    prisma.taxonomy.findMany({
      where: { kind: 'ACCOUNT_TYPE', active: true, OR: [{ workspaceId: null }, ...(ws != null ? [{ workspaceId: ws }] : [])] },
      select: { value: true },
      orderBy: { order: 'asc' },
    }),
    // K3a-v2-FIX-2 · V-F2-1 · dropdown Project (tuỳ chọn field affiliateOfferId — required in schema)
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
      initialSummary={JSON.parse(JSON.stringify(summary))}
      initialRateMatrix={rateMatrix}
      initialProfitSplits={serialize(profitSplits)}
      currencies={currencies}
      accountTypes={accountTypes.map((t) => t.value)}
      affiliateOffers={affiliateOffers}
      founders={founderOptions}
      canWrite={canWrite}
      canManageContrib={canManageContrib}
    />
  );
}
