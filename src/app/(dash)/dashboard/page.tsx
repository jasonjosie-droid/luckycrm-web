// Dashboard V1 · Phase C · Route root (RSC).
// Consumes Phase B fetchDashboardData() — this file MUST NOT wrap the call
// in unstable_cache (fetchDashboardData owns its own cache boundary).
// See [[feedback_next15_unstable_cache_cookies]] for the Phase B blocker
// that motivates this constraint.

import { requireSession } from '@/lib/auth';
import { fetchDashboardData, MembershipInactiveError } from '@/lib/dashboard/fetch-data';
import { isTimeframe, type Timeframe } from '@/lib/dashboard/timeframe';
import type { TopProjectsMode } from '@/lib/dashboard/types';
import { redirect } from 'next/navigation';
import DashboardV1Client from './DashboardV1Client';

export const dynamic = 'force-dynamic';

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ tf?: string; tp_mode?: string }>;
}) {
  const session = await requireSession();
  const params = await searchParams;

  const tf: Timeframe = isTimeframe(params.tf) ? params.tf : '4W';
  const tp: TopProjectsMode = params.tp_mode === 'detail' ? 'DETAIL_REF' : 'AGGREGATE_DOMAIN';

  let data;
  try {
    data = await fetchDashboardData(session, tf, tp);
  } catch (e) {
    if (e instanceof MembershipInactiveError) redirect('/limbo');
    throw e;
  }

  return <DashboardV1Client data={data} timeframe={tf} tpMode={tp} />;
}
