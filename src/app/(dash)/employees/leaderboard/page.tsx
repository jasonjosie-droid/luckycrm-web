// IA v2 · N3 (2026-08-14) — Leaderboard 3 trục · nested tab /employees/leaderboard.
//
// [HARD] Trang gate leaderOnly (RBAC-1 mặc định bảo thủ, DEMO_NOTES §5).
// STAFF hit trực tiếp URL → 403 audit + Telegram SECURITY (recordRoleEscalation).
// KHÔNG dùng `showMoney` để gate (luật [[feedback_role_borrowing_antipattern]]).
//
// 3 nhóm cột · 3 nhãn trục hiển thị ngay header (BILLING_CANON §5 luật ghép hệ):
//   · Commission (kỳ earnedMonth)
//   · Pay/Ads (luỹ kế snapshot)
//   · Threshold (D6 · 3 candidate song song, default sort (ii))
//
// Nút `?` topic="billing-canon" cạnh tiêu đề — đóng D24 bề mặt 4/4 (Leaderboard).
// Bảng dùng SortableTh (bảng chung N9) — CẤM ag-grid, đã gỡ ở N9 (`1c1c0bb`).

import Link from 'next/link';
import { Icon } from '@/components/shell/icons';
import { requireSession, type Role } from '@/lib/auth';
import { evaluateWsRole } from '@/lib/rbac-gate';
import { recordRoleEscalation } from '@/lib/access-alert';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import ExplainButton from '@/components/ExplainButton';
import { fetchLeaderboard, defaultLeaderboardPeriod } from '@/lib/team/leaderboard';
import LeaderboardTable from './_components/LeaderboardTable';

export const dynamic = 'force-dynamic';

const LEADER_MIN: Role = 'LEADER';

export default async function LeaderboardPage() {
  const session = await requireSession();
  // K1 (2026-08-14) — biểu thức gate import từ @/lib/rbac-gate (RULE-3 · chống bản-thứ-hai).
  const { allowed, wsRole } = await evaluateWsRole(session, LEADER_MIN);

  if (!allowed) {
    await recordRoleEscalation(session, {
      target: '/employees/leaderboard',
      requiredRole: LEADER_MIN,
      actualRole: wsRole ?? session.role ?? 'STAFF',
    }).catch(() => {});

    return (
      <div className="max-w-2xl mx-auto py-sp-10 px-sp-2">
        <div className="rounded-box border border-status-bad-line bg-status-bad-bg p-8 text-center">
          <div className="flex justify-center mb-3 text-secondary"><Icon name="lock" size={36} /></div>
          <div className="text-lg font-semibold text-status-bad-fg mb-1">403 · Không đủ quyền</div>
          <p className="text-sm text-data-neg">
            Leaderboard chỉ dành cho LEADER trở lên. Nếu cần quyền, liên hệ Owner workspace.
          </p>
          <div className="mt-6">
            <Link
              href="/employees"
              className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-field border border-status-bad-line bg-white text-data-neg font-semibold hover:bg-status-bad-bg focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
            >
              ← Employees
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const ws = await scopeWorkspaceId(session);
  const period = defaultLeaderboardPeriod();
  // §K6-β3-b-2 · D226 · fetchLeaderboard nhận session để gate permKey `totalBonus`
  // tại entry point (D170/D171 CỬA 1 — wsId từ phiên, không truyền ngoài).
  const result = await fetchLeaderboard(session, ws, period);

  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-semibold">Leaderboard</h1>
          <ExplainButton topic="billing-canon" />
        </div>
        <p className="muted text-sm mt-1">
          Ba trục khác hệ — không cộng thành điểm tổng. Commission theo kỳ ({period.fromYm} → {period.toYm}).
          Pay/Ads/Threshold là luỹ kế snapshot (ảnh chụp kỳ mới nhất).
        </p>
        <div className="mt-2 inline-flex items-center gap-2 rounded-field border border-decorative bg-surface-panel px-2 py-1 text-xs text-secondary">
          <Icon name="info" size={12} />
          <span>D6 tạm chốt (ii) · 12/08 — bổ sung sau · RBAC conservative default — RBAC pending</span>
        </div>
        <div className="mt-1 text-xs text-secondary">
          {result.employeeCount} nhân viên · {result.assignedOfferCount} offer đã gán (bảng gần rỗng là đúng thực trạng, không bịa)
        </div>
      </div>

      <LeaderboardTable rows={result.rows} />
    </div>
  );
}
