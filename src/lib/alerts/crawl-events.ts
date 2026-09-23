// Crawl event alerts (P5) — emit notification khi có new/dead offer đáng chú ý.
// Wired into persist.ts sau khi diff xong. Thresholds cấu hình đơn giản để avoid spam.

import { emitEvent } from '../event-bus';
import { prisma } from '../db';
// K11 (D95): dẫn xuất danh sách vai TỪ ROLE_RANK — không gõ tay tên vai vào code alert.
// Ngưỡng FOUNDER: chỉ Founder mới nhận thông báo crawl (Mastermind cover riêng qua isElevated).
import { ROLE_RANK, hasAtLeastRank } from '../role-rank.mjs';

const NEW_THRESHOLD = 5;    // ≥5 offer mới → notify
const DEAD_THRESHOLD = 3;   // ≥3 offer dead → notify

// K11: danh sách bậc ≥ FOUNDER trong thang (bao gồm cả SYSTEM để Mastermind cover).
// Dẫn xuất một lần từ ROLE_RANK — thêm bậc mới không phải cập nhật ở đây.
const NOTIFY_ROLES = Object.keys(ROLE_RANK).filter((r) => hasAtLeastRank(r, 'FOUNDER'));

// Notify tất cả FOUNDER+ khi crawl có biến động lớn.
async function notifyAdmins(severity: 'info' | 'warning', title: string, body: string, link: string) {
  const admins = await prisma.user.findMany({
    where: { role: { in: NOTIFY_ROLES }, status: 'ACTIVE' },
    select: { id: true },
  });
  for (const u of admins) {
    emitEvent({ type: 'notification', userId: u.id, severity, title, body, link });
  }
}

export async function fireCrawlDiffAlerts(opts: {
  platform: string;
  jobId: string;
  created: number;
  dead: number;
  total: number;
}): Promise<void> {
  const { platform, jobId, created, dead, total } = opts;
  if (created >= NEW_THRESHOLD) {
    await notifyAdmins(
      'info',
      `🆕 ${created} offer mới trên ${platform}`,
      `Crawl job ${jobId.slice(0, 8)} phát hiện ${created} program mới (tổng ${total}).`,
      `/affiliate?platform=${encodeURIComponent(platform)}&filter=new`,
    );
  }
  if (dead >= DEAD_THRESHOLD) {
    await notifyAdmins(
      'warning',
      `⚠️ ${dead} offer đã inactive trên ${platform}`,
      `Job ${jobId.slice(0, 8)} phát hiện ${dead} program không còn xuất hiện — có thể program đã đóng.`,
      `/affiliate?platform=${encodeURIComponent(platform)}&filter=dead`,
    );
  }
}
