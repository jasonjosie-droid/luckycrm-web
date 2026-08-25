// Analytics Hub · Phase A · shared shell (RSC).
// Renders: Header + TimeframePillShared + TabBar + ExportButton + {children}.
//
// RULE-4/R14: this file MUST NOT wrap children in unstable_cache. Any tab
// page.tsx that consumes Phase B fetchDashboardData() inherits that cache
// boundary from Phase B. Introducing a wrapper here would risk the
// cookies()-inside-cache landmine (see [[feedback_next15_unstable_cache_cookies]]).
//
// RULE-5/R15: no touch to sibling routes. Layout scoped to /analytics-hub only.

import { requireSession } from '@/lib/auth';
import { evaluateWsRole } from '@/lib/rbac-gate';
// Phase D · gỡ `isTimeframe` (không còn call site sau Phase C). Giữ Timeframe
// cho annotation `defaultTf: Timeframe = '30D'` bên dưới.
import type { Timeframe } from '@/lib/dashboard/timeframe';
import TabBar from './_components/TabBar';
import TimeframePillShared from './_components/TimeframePillShared';
import ExportButton from './_components/ExportButton';

export const dynamic = 'force-dynamic';

export default async function AnalyticsHubLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Session gate — Analytics Hub is not gated (RULE-5) but still requires auth.
  const session = await requireSession();

  // K6-α V5 · 1 nguồn evaluateWsRole (D92a) — bỏ inline isSystem||hasAtLeast (RULE-3).
  // [FIX silent bug] (CONFESS ship report): TabBar TRƯỚC K6-α dùng `session.role`
  // (User.role JWT claim - DEPRECATED per RBAC R-D3 · auth.ts:64). Đúng ra dùng
  // `wsRole` từ Membership của workspace hiện tại. K6-α V5 migrate = FIX design,
  // KHÔNG regression: bậc thang quyền THẬT là Membership.role (§3.3 K11 shipped).
  const { allowed: leaderOrAbove } = await evaluateWsRole(session, 'LEADER');

  // Timeframe is URL-driven (D7 · ?tf sync) but layout does not have
  // access to searchParams. Client TimeframePillShared reads it from
  // useSearchParams() itself; server passes default for aria label only.
  // §HF-2 · V5 · D241 · mặc định toàn hệ đổi sang 'MTD' (tháng này) —
  // trước đây là '30D' (Phase C 2026-08-07). D244 đòi Top Projects phải
  // chạy được cho kỳ trùng biên tháng · MTD là mặc định phải hiện số.
  const defaultTf: Timeframe = 'MTD';

  return (
    <div className="max-w-[1400px] mx-auto px-3 md:px-5 py-5 bg-surface-page min-h-full">
      <header className="mb-4 flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold text-primary">Analytics Hub</h1>
          <div className="text-xs text-secondary mt-1">
            Drill-down 17 widget về data granular per-entry, per-CID, per-refCode, per-category.
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <TimeframePillShared defaultActive={defaultTf} />
          <ExportButton />
        </div>
      </header>

      <TabBar leaderOrAbove={leaderOrAbove} />

      <main className="mt-4">{children}</main>
    </div>
  );
}
