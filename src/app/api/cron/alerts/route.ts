// GET /api/cron/alerts — vòng đời alert (money-backlog · M1 · 2026-08-07).
//
//  1) evaluateAllAccountsForStaleness()  → sinh ACCOUNT_NOT_SYNCED cho CID còn sống
//     mà lastSyncAt > 1h (đã lọc CANCELLED/DEACTIVE ở rules.ts).
//  2) expireEventAlerts()                → RESOLVED cho SỰ KIỆN có lastSeenAt < 7d.
//
// Auto-resolve TRẠNG THÁI (D1) không nằm ở đây — nó chạy ngay trong evaluateAccount
// sau mỗi lần sync (engine.ts). Cron chỉ lo hai luồng cần vòng-lặp riêng.

import { NextResponse } from 'next/server';
import { checkCronToken } from '@/lib/cron/secret';
import { runAsSystem } from '@/lib/ws-context';
import { evaluateAllAccountsForStaleness, evaluateCommissionsForOverdue } from '@/lib/alerts/engine';
import { expireEventAlerts } from '@/lib/alerts/lifecycle';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export async function GET(req: Request) {
  const denied = checkCronToken(req);
  if (denied) return denied;

  // evaluateAllAccountsForStaleness chạy cross-workspace → runAsSystem để bỏ
  // qua workspace filter (khớp pattern đã dùng ở /api/alerts/run).
  const created = await runAsSystem(() => evaluateAllAccountsForStaleness());
  const eventExpired = await expireEventAlerts();
  // K4a-REMIND (2026-08-30) · scan PENDING commission entry quá hạn 3 ngày;
  // auto-resolve alerts cho entry không còn quá hạn (status thay đổi hoặc dời expectedAt).
  const commission = await runAsSystem(() => evaluateCommissionsForOverdue());

  return NextResponse.json({
    ok: true,
    ts: new Date().toISOString(),
    staleCreated: created.length,
    eventExpired,
    commissionOverdueCreated: commission.created.length,
    commissionOverdueResolved: commission.resolvedCount,
  });
}
