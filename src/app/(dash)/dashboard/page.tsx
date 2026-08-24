// Dashboard V1 · Phase C · Route root (RSC).
// Consumes Phase B fetchDashboardData() — this file MUST NOT wrap the call
// in unstable_cache (fetchDashboardData owns its own cache boundary).
// See [[feedback_next15_unstable_cache_cookies]] for the Phase B blocker
// that motivates this constraint.

import { requireSession } from '@/lib/auth';
import { fetchDashboardData, MembershipInactiveError } from '@/lib/dashboard/fetch-data';
import { parseTimeframeParam } from '@/lib/dashboard/timeframe';
import type { TopProjectsMode } from '@/lib/dashboard/types';
import { redirect } from 'next/navigation';
import DashboardV1Client from './DashboardV1Client';
// §HF-SYNC-SILENT · V5 · CHUÔNG (D245). Cửa gác đã có sẵn: `requireSession()`
// dòng dưới — đã login là thấy. 0 permKey mới (D044 registry KHÔNG đụng).
// Banner tự ẩn khi 0 alerts (không spam bề mặt). Import chéo `analytics-hub/
// _components` là ĐÚNG intent V5 "tái dùng nhà có sẵn, đừng dựng cái mới".
import DataHealthBanner from '../analytics-hub/_components/DataHealthBanner';
import { readSyncAlerts24h } from '@/lib/sync-health/alerts';

export const dynamic = 'force-dynamic';

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ tf?: string; tp_mode?: string; from?: string; to?: string; tfy?: string; cmp?: string }>;
}) {
  const session = await requireSession();
  const params = await searchParams;

  // Timeframe v2 · Phase B B0.1 — dùng parseTimeframeParam để nhận cả
  // preset (?tf) lẫn custom range (?from + ?to) và ?tfy cho Q1..Q4.
  const sp = new URLSearchParams();
  if (params.tf)   sp.set('tf', params.tf);
  if (params.from) sp.set('from', params.from);
  if (params.to)   sp.set('to', params.to);
  if (params.tfy)  sp.set('tfy', params.tfy);
  const { timeframe: tf } = parseTimeframeParam(sp);
  const tp: TopProjectsMode = params.tp_mode === 'detail' ? 'DETAIL_REF' : 'AGGREGATE_DOMAIN';
  // Phase D (2026-08-07) — cờ so-sánh kỳ trước.
  const compare = params.cmp === '1';

  let data;
  try {
    data = await fetchDashboardData(session, tf, tp, compare);
  } catch (e) {
    if (e instanceof MembershipInactiveError) redirect('/limbo');
    throw e;
  }

  // §HF-SYNC-SILENT · V5 — đọc chuông sync-health, banner tự ẩn khi 0 alerts.
  const syncAlerts = await readSyncAlerts24h();

  return (
    <>
      <DataHealthBanner staleCount={0} alerts={syncAlerts} />
      <DashboardV1Client data={data} timeframe={tf} tpMode={tp} />
    </>
  );
}
