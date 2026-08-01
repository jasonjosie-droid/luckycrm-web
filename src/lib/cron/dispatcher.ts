// Cron dispatcher (P0.5) — invoked bởi /api/cron/discovery mỗi 5min.
// Trách nhiệm: đọc CrawlSchedule → filter due → dispatch crawler → update nextRunAt/lastRunAt.
// Dedupe: 1 platform đang chạy (CrawlJob.status='running') → skip lần này.
// TODO (P1+): wire actual crawler.run() khi có, hiện chỉ tạo CrawlJob record để verify cron sống.

import { prisma } from '../db';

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
