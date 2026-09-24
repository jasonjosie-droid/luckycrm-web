// GET  /api/schedule                   — list tất cả CrawlSchedule (view)
// POST /api/schedule                   — upsert per platform (FOUNDER only)
//        body: { platform, cadence, hourUtc, dayOfWeek, enabled }

import { NextResponse } from 'next/server';
import { getSession, hasAtLeast , hasWsRole } from '@/lib/auth';
import { checkCrawlApiRole } from '@/lib/access/crawler-gate';
import { isKnownJobKey, listJobKeys } from '@/lib/cron/job-registry';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await getSession();
  const auth = await checkCrawlApiRole('view', session);
  if (auth instanceof Response) return auth;
  const schedules = await prisma.crawlSchedule.findMany({ orderBy: { platform: 'asc' } });
  return NextResponse.json({ ok: true, schedules });
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  // D470 (HF-1): rank gate by REAL membership role — no isElevated override.
  if (!await hasWsRole(session, 'FOUNDER')) {
    return NextResponse.json({ ok: false, error: 'forbidden', need: 'FOUNDER' }, { status: 403 });
  }

  const body = await req.json();
  const platform = String(body?.platform || '').trim();
  const cadence = String(body?.cadence || 'manual');
  if (!platform || !['manual', 'daily', 'weekly'].includes(cadence)) {
    return NextResponse.json({ ok: false, error: 'invalid cadence' }, { status: 400 });
  }
  // money-backlog · M6 (2026-08-07 · D13) — mở rộng cho jobKey ngoài crawler.
  // Trước M6: chỉ CRAWLER_PLATFORMS được phép ⇒ không đăng ký được 'alerts'.
  // Sau M6: mọi jobKey ∈ JOB_REGISTRY được phép (bao gồm CRAWLER_PLATFORMS +
  // system jobs như 'alerts'). Cột DB `platform` giữ nguyên (không rename) —
  // chỉ đổi cách hiểu thành `jobKey`, 0 migration.
  if (!isKnownJobKey(platform)) {
    return NextResponse.json({
      ok: false, error: 'unknown jobKey',
      allowed: listJobKeys(),
    }, { status: 400 });
  }
  const hourUtc = body.hourUtc == null ? null : Math.max(0, Math.min(23, Number(body.hourUtc)));
  const dayOfWeek = body.dayOfWeek == null ? null : Math.max(0, Math.min(6, Number(body.dayOfWeek)));

  const existing = await prisma.crawlSchedule.findUnique({ where: { platform } });
  const data = {
    platform,
    cadence,
    hourUtc: cadence === 'manual' ? null : hourUtc ?? 0,
    dayOfWeek: cadence === 'weekly' ? dayOfWeek ?? 1 : null,
    enabled: body.enabled !== false,
    updatedBy: session.sub,
  };
  const row = existing
    ? await prisma.crawlSchedule.update({ where: { platform }, data })
    : await prisma.crawlSchedule.create({ data });
  return NextResponse.json({ ok: true, schedule: row });
}
