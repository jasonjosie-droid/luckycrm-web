// GET /api/cron/orphan-cleanup — housekeeping (P9.C).
// - AdCreative retention 3 tháng (approved 2026-08-01)
// - TrafficSnapshot expiresAt trong quá khứ
// - CrawlJob completed/failed > 90 ngày (giữ audit log ngắn hạn thôi)
// Chạy 1 lần/tuần qua cron.

import { NextResponse } from 'next/server';
import { checkCronToken } from '@/lib/cron/secret';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const AD_CREATIVE_RETENTION_DAYS = 90;      // 3 tháng per approval
const CRAWL_JOB_RETENTION_DAYS = 90;

export async function GET(req: Request) {
  const denied = checkCronToken(req);
  if (denied) return denied;

  const now = new Date();
  const adCutoff = new Date(now.getTime() - AD_CREATIVE_RETENTION_DAYS * 86400_000);
  const jobCutoff = new Date(now.getTime() - CRAWL_JOB_RETENTION_DAYS * 86400_000);

  const adDeleted = await prisma.adCreative.deleteMany({ where: { crawledAt: { lt: adCutoff } } });
  const trafficDeleted = await prisma.trafficSnapshot.deleteMany({ where: { expiresAt: { lt: now } } });
  const jobDeleted = await prisma.crawlJob.deleteMany({
    where: { status: { in: ['completed', 'failed', 'cancelled'] }, completedAt: { lt: jobCutoff } },
  });

  return NextResponse.json({
    ok: true,
    ts: now.toISOString(),
    deleted: {
      adCreatives: adDeleted.count,
      trafficSnapshots: trafficDeleted.count,
      crawlJobs: jobDeleted.count,
    },
  });
}
