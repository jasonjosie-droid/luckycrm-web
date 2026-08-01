import { NextResponse } from 'next/server';
import { checkCronToken } from '@/lib/cron/secret';
import { tickDiscoveryCron } from '@/lib/cron/dispatcher';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// GET /api/cron/discovery — main discovery cron entry, gọi mỗi 5min bởi droplet cron.
// Đọc CrawlSchedule → filter due → tạo CrawlJob queued (worker dispatch wire ở P1+).
export async function GET(req: Request) {
  const denied = checkCronToken(req);
  if (denied) return denied;
  try {
    const result = await tickDiscoveryCron();
    return NextResponse.json({ ok: true, ts: new Date().toISOString(), ...result });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 500 });
  }
}
