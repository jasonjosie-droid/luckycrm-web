// [HARD] K1 · RBAC-SURFACE (2026-08-14) — trang gate LEADER+ (D28-REV: ẨN HOÀN
// TOÀN qua nav, hit trực tiếp URL → 403 + audit + Telegram SECURITY). Biểu thức
// gate import từ @/lib/rbac-gate — CẤM khai lại (RULE-3). CẤM dùng showMoney để
// gate — che tiền ≠ chặn trang ([[feedback_role_borrowing_antipattern]]).

import Link from 'next/link';
import { Icon } from '@/components/shell/icons';
import { requireSession, type Role } from '@/lib/auth';
import { evaluateWsRole } from '@/lib/rbac-gate';
import { recordRoleEscalation } from '@/lib/access-alert';
import { fundRepo, expenseRepo, topupRepo, cashFlowSummary, computeRateMatrix } from '@/lib/treasury';
import { scopeWorkspaceId } from '@/lib/ws-scope';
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
      actualRole: wsRole ?? session.role ?? 'MEMBER',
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

  // P-B.3 fix: EXPLICIT workspace filter (reliable, no ALS dependency). A regular
  // owner sees only their workspace; SYSTEM (undefined) sees all. This includes
  // the summary/"data tổng" via cashFlowSummary({ workspaceId }).
  const ws = await scopeWorkspaceId(session);
  const [contributions, topups, withdrawals, summary, rateMatrix] = await Promise.all([
    fundRepo.list({ workspaceId: ws }),
    topupRepo.list({ workspaceId: ws }),
    expenseRepo.list({ category: 'Rút quỹ', workspaceId: ws }),
    cashFlowSummary({ workspaceId: ws }),
    computeRateMatrix(ws ?? null, 6),   // K3a-v2 · V4 · GIÁ MUA per tháng × loạiTK × đơn vị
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
      sessionRole={session.role}
    />
  );
}
