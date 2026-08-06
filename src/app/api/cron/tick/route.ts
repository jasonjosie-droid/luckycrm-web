// GET /api/cron/tick — điểm vào DUY NHẤT của scheduler tự động.
//
// money-backlog · M6 (2026-08-07 · D13) — Jason chốt phương án B.
// Trên droplet chỉ MỘT dòng crontab:
//   */5 * * * * curl -sf -H "Authorization: Bearer $CRON_TOKEN" \
//                 https://aff.luckycrm.net/api/cron/tick >/dev/null 2>&1
// Mỗi job mới thêm ở src/lib/cron/job-registry.ts, KHÔNG cần dòng crontab thêm.
//
// GIỮ /api/cron/alerts và /api/cron/discovery — vẫn dùng gọi tay khi dò lỗi.

import { NextResponse } from 'next/server';
import { checkCronToken } from '@/lib/cron/secret';
import { tickJobs } from '@/lib/cron/dispatcher';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export async function GET(req: Request) {
  const denied = checkCronToken(req);
  if (denied) return denied;
  try {
    const result = await tickJobs();
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 500 });
  }
}
