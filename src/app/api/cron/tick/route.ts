// GET /api/cron/tick — điểm vào GỌI TAY cho tickJobs().
//
// money-backlog · M8 (2026-08-07) — Đường tự động giờ là src/instrumentation.ts
// (setInterval trong tiến trình web). Route này GIỮ LẠI để:
//   - Gọi tay khi dò lỗi (curl -H "Authorization: Bearer $CRON_TOKEN" .../tick).
//   - Đường lui nếu tắt scheduler in-process bằng SCHEDULER_DISABLED=1
//     (cắm lại crontab cũ 5 phút gọi endpoint này).
//
// LỊCH SỬ: M6 (2026-08-07 · D13) đã bỏ dòng crontab per-job cũ, dồn về
// MỘT dòng crontab gọi /api/cron/tick mỗi 5min. M8 bỏ NỐT crontab đó —
// Jason muốn UI là bề mặt duy nhất, không SSH.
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
