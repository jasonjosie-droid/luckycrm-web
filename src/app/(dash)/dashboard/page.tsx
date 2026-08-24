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
// §HF-SYNC-SILENT · V5 · CHUÔNG (D245).
// FIX-1 (24/08): import banner từ NHÀ CHUẨN `src/components/data-health/`
// (ARCH §5) — bản trước import chéo `analytics-hub/_components/` là cạnh
// page→page vi phạm §7, MASTER phán FIX-1 dời sang nhà chung.
// FIX-2 (24/08): dashboard mặc định cho MỌI người đã login (`requireSession`).
// Chuông báo lỗi token LPP không phải chuyện của mọi vai — token LPP là công
// cụ FOUNDER cấp/thu, con số N gộp xuyên nhóm (SyncLog KHÔNG có
// `workspaceId`, dòng opaque `cid=null`) — hiển thị cho STAFF là dán trách
// nhiệm sai người + rò tín hiệu chéo nhóm. Gate FOUNDER+ bằng
// `evaluateWsRole` (BUILDING BLOCK, KHÔNG phải cửa · §K1 rbac-gate).
// 0 permKey mới (D044 registry KHÔNG đụng).
import DataHealthBanner from '@/components/data-health/DataHealthBanner';
import { readSyncAlerts24h } from '@/lib/sync-health/alerts';
import { evaluateWsRole } from '@/lib/rbac-gate';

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

  // §HF-SYNC-SILENT · V5 · FIX-2 — chỉ FOUNDER+ mới đọc + thấy chuông.
  // STAFF/LEADER: `alerts` = [] ⇒ banner tự ẩn (hasAlerts=false + staleCount=0
  // ⇒ `return null`). Không cần render conditional trong JSX — kênh tự tắt.
  const { allowed: canSeeSyncAlerts } = await evaluateWsRole(session, 'FOUNDER');
  const syncAlerts = canSeeSyncAlerts ? await readSyncAlerts24h() : [];

  return (
    <>
      <DataHealthBanner staleCount={0} alerts={syncAlerts} />
      <DashboardV1Client data={data} timeframe={tf} tpMode={tp} />
    </>
  );
}
