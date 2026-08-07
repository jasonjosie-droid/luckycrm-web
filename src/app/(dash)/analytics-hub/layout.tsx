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

  // Timeframe is URL-driven (D7 · ?tf sync) but layout does not have
  // access to searchParams. Client TimeframePillShared reads it from
  // useSearchParams() itself; server passes default for aria label only.
  // Phase C (2026-08-07): '4W' → '30D' — '4W' là thuật ngữ đã chết ở bộ v2,
  // resolveTimeframe map thẳng '4W'→'30D' nên đổi nhãn không đổi hành vi.
  const defaultTf: Timeframe = '30D';

  return (
    <div className="max-w-[1400px] mx-auto px-3 md:px-5 py-5 bg-dash-bg min-h-full">
      <header className="mb-4 flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold text-dash-ink-strong">Analytics Hub</h1>
          <div className="text-xs text-dash-muted mt-1">
            Drill-down 17 widget về data granular per-entry, per-CID, per-refCode, per-category.
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <TimeframePillShared defaultActive={defaultTf} />
          <ExportButton />
        </div>
      </header>

      <TabBar leaderOrAbove={isLeaderOrAbove(session.role, !!session.isSystem)} />

      <main className="mt-4">{children}</main>
    </div>
  );
}

function isLeaderOrAbove(role: string, isSystem: boolean): boolean {
  if (isSystem) return true;
  return role === 'SYSTEM' || role === 'FOUNDER' || role === 'LEADER'
    || role === 'OWNER' || role === 'ADMIN' || role === 'MANAGER';
}
