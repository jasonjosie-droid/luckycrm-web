import { NextResponse } from 'next/server';
import { runDueReports } from '@/lib/reports';
import { runAsSystem } from '@/lib/ws-context';
import { log } from '@/lib/logger';

export const runtime = 'nodejs';
export const maxDuration = 60;

/**
 * Endpoint cron — gọi từ external scheduler mỗi 5-15 phút.
 * Auth bằng header `Authorization: Bearer <CRON_TOKEN>`.
 *
 * docker-compose: cài 1 sidecar container (alpine + curl + crond) gọi:
 *   curl -fsS -H "Authorization: Bearer $CRON_TOKEN" https://crm.example.com/api/cron/reports
 *
 * Hoặc dùng GitHub Actions / Cloudflare Cron Trigger / fly.io machines.
 */
export async function POST(req: Request) {
  const token = process.env.CRON_TOKEN;
  const got = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim();
  if (!token || got !== token) return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  // P-B.5: scheduled reports span every workspace by design → explicit system scope.
  const out = await runAsSystem(() => runDueReports());
  log.info(`[cron] ran ${out.ran} reports`);
  return NextResponse.json({ ok: true, ...out });
}

export const GET = POST;
