import { NextResponse } from 'next/server';
import { checkCronToken } from '@/lib/cron/secret';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET /api/cron/heartbeat — nhẹ, dùng cho external monitor (UptimeRobot, DO cron log) verify service còn sống.
// Trả `{ok, ts, uptimeSec}`. Cron token auth (skip dev nếu chưa set).
export async function GET(req: Request) {
  const denied = checkCronToken(req);
  if (denied) return denied;
  return NextResponse.json({
    ok: true,
    ts: new Date().toISOString(),
    uptimeSec: Math.round(process.uptime()),
  });
}
