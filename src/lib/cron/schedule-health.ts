// money-backlog · M6-b (2026-08-07 · F2) — chip cảnh báo lịch câm.
//
// Vấn đề: nếu crontab dán dòng cũ (`Bearer $CRON_TOKEN` rỗng vì cron không đọc
// ~/.bashrc), tickJobs KHÔNG bao giờ chạy → cột lastRunAt luôn null → UI hiển
// thị "—" cho cả 2 cột thời gian mà không hint tại sao. Chip này biến lỗi
// hỏng-âm-thầm thành hỏng-nhìn-thấy.
//
// Hàm thuần — không đọc DB, không dùng Date.now() ẩn (tham số `now` truyền vào),
// dễ test biên.

export type ScheduleHealth =
  | { level: 'error'; label: string }    // đỏ — chưa bao giờ chạy
  | { level: 'warn'; label: string }     // vàng — có vẻ không chạy nữa
  | null;                                 // không cảnh báo

type Cadence = 'manual' | 'daily' | 'weekly' | string;

/** Ngưỡng "lịch câm" — 2× chu kỳ. Cron chạy đúng thì lastRunAt cách nhau đúng 1 chu kỳ. */
const DAILY_STALE_MS = 48 * 60 * 60 * 1000;      // 48h
const WEEKLY_STALE_MS = 14 * 24 * 60 * 60 * 1000; // 14 ngày

/**
 * Xét sức khoẻ 1 dòng schedule.
 *
 * - `enabled === false` → luôn null (schedule tắt, không có kỳ vọng chạy)
 * - `cadence === 'manual'` → luôn null (không có lịch tự động)
 * - `enabled + lastRunAt == null` → 'error' "Chưa từng chạy"
 * - `enabled + lastRunAt cũ hơn 2× chu kỳ` → 'warn' "Lịch có vẻ không chạy"
 */
export function scheduleHealth(row: {
  enabled: boolean;
  cadence: Cadence;
  lastRunAt: Date | string | null;
}, now: Date = new Date()): ScheduleHealth {
  if (!row.enabled) return null;
  if (row.cadence === 'manual') return null;

  if (row.lastRunAt == null) {
    return { level: 'error', label: 'Chưa từng chạy — kiểm cron' };
  }

  const lastTs = row.lastRunAt instanceof Date
    ? row.lastRunAt.getTime()
    : new Date(row.lastRunAt).getTime();
  if (!Number.isFinite(lastTs)) {
    return { level: 'error', label: 'Chưa từng chạy — kiểm cron' };
  }
  const age = now.getTime() - lastTs;

  if (row.cadence === 'daily' && age > DAILY_STALE_MS) {
    return { level: 'warn', label: 'Lịch có vẻ không chạy' };
  }
  if (row.cadence === 'weekly' && age > WEEKLY_STALE_MS) {
    return { level: 'warn', label: 'Lịch có vẻ không chạy' };
  }
  return null;
}

// Hằng export cho test bên ngoài verify biên chính xác.
export const HEALTH_THRESHOLDS = {
  DAILY_STALE_MS,
  WEEKLY_STALE_MS,
} as const;
