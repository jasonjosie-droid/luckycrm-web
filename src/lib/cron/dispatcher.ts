// Cron dispatcher (P0.5) — invoked bởi /api/cron/discovery mỗi 5min.
// Trách nhiệm: đọc CrawlSchedule → filter due → dispatch crawler → update nextRunAt/lastRunAt.
// Dedupe: 1 platform đang chạy (CrawlJob.status='running') → skip lần này.
// TODO (P1+): wire actual crawler.run() khi có, hiện chỉ tạo CrawlJob record để verify cron sống.

import { prisma } from '../db';
import { JOB_REGISTRY, isKnownJobKey } from './job-registry';

export type DueSchedule = {
  platform: string;
  cadence: 'daily' | 'weekly';
  hourUtc: number;
  dayOfWeek: number | null;
};

// Trả nextRunAt sau khi tick lần này chạy — dùng cho scheduler restart-tolerant.
export function computeNextRunAt(cadence: 'daily' | 'weekly', hourUtc: number, dayOfWeek: number | null, from = new Date()): Date {
  const next = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate(), hourUtc, 0, 0));
  if (cadence === 'daily') {
    if (next.getTime() <= from.getTime()) next.setUTCDate(next.getUTCDate() + 1);
    return next;
  }
  // weekly: nhắm ngày trong tuần chỉ định
  const target = dayOfWeek ?? 0;
  const currentDow = next.getUTCDay();
  let deltaDays = (target - currentDow + 7) % 7;
  if (deltaDays === 0 && next.getTime() <= from.getTime()) deltaDays = 7;
  next.setUTCDate(next.getUTCDate() + deltaDays);
  return next;
}

// Check xem 1 schedule có due chưa (nextRunAt <= now).
export function isDue(nextRunAt: Date | null, cadence: string, hourUtc: number | null, dayOfWeek: number | null, now = new Date()): boolean {
  if (!nextRunAt) {
    // Chưa từng chạy → chỉ due nếu vào window đúng giờ (± 5 min).
    if (hourUtc == null) return false;
    if (now.getUTCHours() !== hourUtc) return false;
    if (cadence === 'weekly' && dayOfWeek != null && now.getUTCDay() !== dayOfWeek) return false;
    return now.getUTCMinutes() < 6;
  }
  return nextRunAt.getTime() <= now.getTime();
}

// Main tick — gọi bởi /api/cron/discovery.
// Trả danh sách platform được trigger (để log + alert).
export async function tickDiscoveryCron(): Promise<{ triggered: string[]; skipped: { platform: string; reason: string }[] }> {
  const now = new Date();
  const schedules = await prisma.crawlSchedule.findMany({
    where: { enabled: true, cadence: { in: ['daily', 'weekly'] } },
  });

  const triggered: string[] = [];
  const skipped: { platform: string; reason: string }[] = [];

  for (const s of schedules) {
    if (!isDue(s.nextRunAt, s.cadence, s.hourUtc, s.dayOfWeek, now)) {
      skipped.push({ platform: s.platform, reason: 'not-due' });
      continue;
    }
    const running = await prisma.crawlJob.findFirst({
      where: { platform: s.platform, status: { in: ['queued', 'running'] } },
      select: { id: true },
    });
    if (running) {
      skipped.push({ platform: s.platform, reason: 'already-running' });
      continue;
    }
    // Tạo CrawlJob queued — worker thực tế wire ở P1+ (chưa dispatch runner).
    await prisma.crawlJob.create({
      data: {
        platform: s.platform,
        triggeredBy: s.updatedBy,                                // dùng updatedBy như trigger identity
        triggerType: `cron-${s.cadence}`,
        status: 'queued',
        options: (s.cadence === 'weekly'
          ? { cadence: 'weekly', hourUtc: s.hourUtc, dayOfWeek: s.dayOfWeek }
          : { cadence: 'daily', hourUtc: s.hourUtc }) as object,
      },
    });
    const nextRunAt = s.cadence === 'daily' || s.cadence === 'weekly'
      ? computeNextRunAt(s.cadence, s.hourUtc ?? 0, s.dayOfWeek, now)
      : null;
    await prisma.crawlSchedule.update({
      where: { id: s.id },
      data: { lastRunAt: now, nextRunAt },
    });
    triggered.push(s.platform);
  }

  return { triggered, skipped };
}

// money-backlog · M6 (2026-08-07 · D13) — dispatcher đa loại job qua registry.
//
// Đường vào duy nhất tự động: /api/cron/tick (1 dòng crontab mỗi 5 min). Job
// non-crawler (VD 'alerts') chạy IN-PROCESS qua handler async từ JOB_REGISTRY.
// Job crawler đi qua nhánh cũ (đẻ CrawlJob queued) — hành vi bảo toàn 100%.
//
// Chốt chống chạy chồng cho non-crawler: dùng `updateMany({where: {id, nextRunAt:{lte:now}}})`
// (nguyên tử) để đẩy `nextRunAt` NGAY TRƯỚC khi chạy handler. 2 request /tick
// gần nhau → chỉ 1 request có `updateMany.count === 1` (winner), request còn
// lại count === 0 → skip 'raced-out'. Handler chạy 1 lần duy nhất.
export type TickSkip = { jobKey: string; reason: string };
export type TickResult = {
  ts: string;
  triggered: string[];
  skipped: TickSkip[];
  results: Record<string, unknown>;
  errors: Record<string, string>;
};

export async function tickJobs(now = new Date()): Promise<TickResult> {
  const schedules = await prisma.crawlSchedule.findMany({
    where: { enabled: true, cadence: { in: ['daily', 'weekly'] } },
  });

  const triggered: string[] = [];
  const skipped: TickSkip[] = [];
  const results: Record<string, unknown> = {};
  const errors: Record<string, string> = {};

  for (const s of schedules) {
    const jobKey = s.platform;

    // Job không nằm trong registry: platform lạ (VD schedule cũ trước rename).
    // Skip có lý do rõ ràng — KHÔNG bỏ silent (bug ngầm).
    if (!isKnownJobKey(jobKey)) {
      skipped.push({ jobKey, reason: 'unknown-job-key' });
      continue;
    }
    if (!isDue(s.nextRunAt, s.cadence, s.hourUtc, s.dayOfWeek, now)) {
      skipped.push({ jobKey, reason: 'not-due' });
      continue;
    }

    const def = JOB_REGISTRY[jobKey];

    // Nhóm crawler: bê nguyên hành vi cũ — kiểm CrawlJob đang queued/running,
    // đẻ CrawlJob mới, update lastRunAt+nextRunAt. Reuse code path của
    // tickDiscoveryCron để chống drift.
    if (def.kind === 'crawler') {
      const running = await prisma.crawlJob.findFirst({
        where: { platform: jobKey, status: { in: ['queued', 'running'] } },
        select: { id: true },
      });
      if (running) {
        skipped.push({ jobKey, reason: 'already-running' });
        continue;
      }
      await prisma.crawlJob.create({
        data: {
          platform: jobKey,
          triggeredBy: s.updatedBy,
          triggerType: `cron-${s.cadence}`,
          status: 'queued',
          options: (s.cadence === 'weekly'
            ? { cadence: 'weekly', hourUtc: s.hourUtc, dayOfWeek: s.dayOfWeek }
            : { cadence: 'daily', hourUtc: s.hourUtc }) as object,
        },
      });
      const nextRunAt = computeNextRunAt(s.cadence as 'daily' | 'weekly', s.hourUtc ?? 0, s.dayOfWeek, now);
      await prisma.crawlSchedule.update({
        where: { id: s.id },
        data: { lastRunAt: now, nextRunAt },
      });
      triggered.push(jobKey);
      results[jobKey] = { status: 'queued' };
      continue;
    }

    // Nhóm system: chốt chống chạy chồng qua updateMany nguyên tử.
    // Điều kiện winner: nextRunAt cũ === nextRunAt lúc load (dùng optimistic
    // lock qua chính giá trị). Đơn giản hơn: filter nextRunAt <= now (chưa ai
    // đẩy). update lastRunAt+nextRunAt cùng lúc.
    const nextRunAt = computeNextRunAt(s.cadence as 'daily' | 'weekly', s.hourUtc ?? 0, s.dayOfWeek, now);
    const claim = await prisma.crawlSchedule.updateMany({
      where: {
        id: s.id,
        OR: [
          { nextRunAt: null },
          { nextRunAt: { lte: now } },
        ],
      },
      data: { lastRunAt: now, nextRunAt },
    });
    if (claim.count === 0) {
      // Request khác đã claim trước — /tick chạy chồng hoặc ranh giới thời gian.
      skipped.push({ jobKey, reason: 'raced-out' });
      continue;
    }

    try {
      const out = await def.run();
      results[jobKey] = out;
      triggered.push(jobKey);
    } catch (err) {
      // Handler lỗi: KHÔNG rollback nextRunAt (nếu rollback thì /tick lần sau
      // sẽ retry ngay và kẹt cứng nếu handler broken). Ghi lỗi, đi tiếp.
      errors[jobKey] = (err as Error).message;
    }
  }

  return { ts: now.toISOString(), triggered, skipped, results, errors };
}
