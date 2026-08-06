// money-backlog · M6 (2026-08-07) — job registry cho scheduler.
//
// Kiến trúc (D13 · Jason chốt phương án B):
//   Container Next.js không có đồng hồ nội bộ, chỉ thức khi có request HTTP.
//   Trên droplet chỉ MỘT dòng crontab duy nhất gọi `/api/cron/tick` mỗi 5 min.
//   `tickJobs()` đọc `CrawlSchedule` → filter due → dispatch handler qua registry.
//   Mỗi job mới thêm ở đây, KHÔNG cần thêm dòng crontab.
//
// Cột DB `CrawlSchedule.platform` giữ nguyên (nội dung có thể là platform crawler
// hoặc jobKey chung như 'alerts'). Type-alias tại tầng ứng dụng — 0 migration.
//
// 🟥 KHÔNG import gì "heavy" tại top-level — module này được UI import gián tiếp
// qua /api/schedule (validate jobKey). Handler nặng (alerts/*.ts) chỉ import
// dynamic bên trong `run()` để giữ bundle nhẹ.
import { CRAWLER_PLATFORMS } from '../crawlers/registry';

export type JobRunResult = Record<string, unknown>;

export type JobDefinition = {
  /** Nhãn hiển thị trên UI /settings/discovery-schedule. */
  label: string;
  /** Chạy handler. Trả object metadata (số lượng xử lý, chi tiết) — được gộp
   *  vào output của `tickJobs()` dưới key `results[jobKey]`. */
  run: () => Promise<JobRunResult>;
  /** Non-crawler = 'system' (dispatch trong process). Crawler = 'crawler'
   *  (đẻ CrawlJob queued, worker thực dispatch ở P1+ — giữ hành vi cũ). */
  kind: 'system' | 'crawler';
};

// Nhóm crawler bê nguyên từ CRAWLER_PLATFORMS — không sửa hành vi (chỉ đẻ CrawlJob
// queued để `tickDiscoveryCron` cũ vẫn xử lý được).
const CRAWLER_JOB_ENTRIES: Array<[string, JobDefinition]> = CRAWLER_PLATFORMS.map((p) => [
  p,
  {
    label: `Crawler · ${p}`,
    kind: 'crawler',
    // Handler no-op — nhóm crawler đi qua `tickDiscoveryCron` cũ, chưa dispatch runner (P1+).
    run: async () => ({ note: 'crawler dispatch qua tickDiscoveryCron (giữ hành vi cũ)' }),
  },
]);

// Job non-crawler mới — chạy trực tiếp trong process qua handler async.
//
// 'alerts': evaluateAllAccountsForStaleness sinh ACCOUNT_NOT_SYNCED cho CID còn
// sống mà lastSyncAt > 1h + expireEventAlerts đóng SỰ KIỆN > 7 ngày.
// Đường vào tay: /api/cron/alerts (giữ nguyên cho debug). Đường tự động: /tick.
const SYSTEM_JOB_ENTRIES: Array<[string, JobDefinition]> = [
  ['alerts', {
    label: 'Vòng đời alert (staleness + expire event)',
    kind: 'system',
    run: async () => {
      // Dynamic import để giữ registry lightweight — module này được UI import
      // (page.tsx /settings) qua /api/schedule chỉ để lấy label.
      const [{ evaluateAllAccountsForStaleness }, { expireEventAlerts }, { runAsSystem }] = await Promise.all([
        import('../alerts/engine'),
        import('../alerts/lifecycle'),
        import('../ws-context'),
      ]);
      // evaluateAllAccountsForStaleness chạy cross-workspace → BẮT BUỘC bọc
      // runAsSystem (khớp pattern /api/cron/alerts:26 và /api/alerts/run).
      const created = await runAsSystem(() => evaluateAllAccountsForStaleness());
      const eventExpired = await expireEventAlerts();
      return { staleCreated: created.length, eventExpired };
    },
  }],
];

export const JOB_REGISTRY: Record<string, JobDefinition> = Object.fromEntries([
  ...SYSTEM_JOB_ENTRIES,
  ...CRAWLER_JOB_ENTRIES,
]);

export function isKnownJobKey(k: string): boolean {
  return Object.prototype.hasOwnProperty.call(JOB_REGISTRY, k);
}

export function listJobKeys(): string[] {
  return Object.keys(JOB_REGISTRY);
}

/** Trả danh sách (jobKey, label, kind) cho UI. */
export function listJobDefinitions(): Array<{ jobKey: string; label: string; kind: 'system' | 'crawler' }> {
  return Object.entries(JOB_REGISTRY).map(([jobKey, def]) => ({
    jobKey,
    label: def.label,
    kind: def.kind,
  }));
}
