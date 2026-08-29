// K3a-ACT-CORE · D308 · D307 (2026-08-29) — Activity retention purge.
//
// D307 MULTI:2: "activity log: no staff notice; three-month retention" — purge
// cron xoá row `ActivityEvent` với `serverTime < now - 90d`. Writer THẬT tại đây
// (memory `feedback_data_gate_needs_a_writer` HARD): cần một hàm chạy được, gọi
// từ `src/lib/cron/job-registry.ts` entry 'activity-purge', không phải comment
// TODO. Guard test giáng đột biến (DELETE → return null) → assertion đỏ đúng
// tên "purge có writer" — chứng minh writer sống, không phải cấu hình rỗng.
//
// Cross-workspace: retention áp cho TOÀN bảng (không per-workspace) — cron chạy
// bên ngoài session, không có workspace context. runAsSystem bọc caller để nếu
// tương lai `activityEvent.deleteMany` join user-scoped model, guard vẫn xanh.
// Hiện tại deleteMany chỉ where by serverTime ⇒ không cross-workspace leak.

import { prisma } from '../db';

/** Số ngày giữ. Đóng — thay đổi = D-record mới (D307 supersedes candidate). */
export const ACTIVITY_RETENTION_DAYS = 90;

export type ActivityPurgeResult = {
  deleted: number;
  cutoffIso: string;
};

export async function purgeExpiredActivity(): Promise<ActivityPurgeResult> {
  const cutoff = new Date();
  cutoff.setUTCDate(cutoff.getUTCDate() - ACTIVITY_RETENTION_DAYS);
  const res = await prisma.activityEvent.deleteMany({
    where: { serverTime: { lt: cutoff } },
  });
  return {
    deleted: res.count,
    cutoffIso: cutoff.toISOString(),
  };
}
