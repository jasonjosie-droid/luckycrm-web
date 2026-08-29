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
  // K3c-ACT-UI (2026-08-29 · D297·D301·D307 · PLAN §14.3 G4) — daily activity
  // digest per workspace at scheduleTime (default 13:00 Asia/Ho_Chi_Minh).
  // Cron tick every 5 min ⇒ handler checks per-workspace scheduleTime window
  // and dispatches via telegram sender (single sender · RULE-3 no bản 2).
  ['activity-digest', {
    label: 'Digest nhật ký hoạt động (13:00 hằng ngày · per-workspace)',
    kind: 'system',
    run: async () => {
      const { dispatchActivityDigests } = await import('../telegram');
      return await dispatchActivityDigests();
    },
  }],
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
  // F5 (2026-08-11) · rollup pipeline — trước 11/08 chỉ chạy khi ai đó bấm tay
  // /api/cron/rollup. Kiến trúc M6 D13 phương án B: KHÔNG thêm crontab/container,
  // ĐĂNG KÝ TẠI ĐÂY để tickJobs dispatch định kỳ. Cửa sổ mặc định 7 ngày (khớp
  // rollupRecent), backfill khoảng ngày cụ thể vẫn qua /api/cron/rollup?from=&to=.
  // Xem [[project-rollup-pipeline-broken]] mắt 3.
  ['rollup', {
    label: 'Rollup nightly (DailyRollup + DailyRollupByOffer)',
    kind: 'system',
    run: async () => {
      // Dynamic import theo đúng pattern 'alerts' — bundle nhẹ cho UI schedule.
      // rollupRecent BÊN TRONG đã bọc pg_advisory_lock ⇒ không cần runAsSystem
      // ở tầng gọi (rollup buckets cross-workspace bằng thiết kế, không đọc
      // wsCtx). Nhưng /api/cron/rollup dùng runAsSystem để đồng nhất scope
      // với các cron khác — bám theo để nếu tương lai rollupDaily join user-
      // scoped model, cả 2 đường (tick + manual) khớp nhau.
      const [{ rollupRecent }, { runAsSystem }] = await Promise.all([
        import('../rollup'),
        import('../ws-context'),
      ]);
      const result = await runAsSystem(() => rollupRecent());
      return result as unknown as JobRunResult;
    },
  }],
  // K3a-ACT-CORE · D308 + D307 (2026-08-29) — Activity retention purge.
  // 3-month rolling window, xoá row `ActivityEvent` với serverTime < now-90d.
  // Writer thật ở `src/lib/activity/purge.ts` (memory feedback_data_gate_needs
  // _a_writer HARD · guard test giáng đột biến DELETE → return null).
  // Cross-workspace bằng thiết kế (retention áp toàn bảng, không per-ws) — bọc
  // runAsSystem đồng nhất scope với cron khác (nếu tương lai purge join user-
  // scoped model, 2 đường tick+manual khớp).
  ['activity-purge', {
    label: 'Activity purge (3-month retention · D307)',
    kind: 'system',
    run: async () => {
      const [{ purgeExpiredActivity }, { runAsSystem }] = await Promise.all([
        import('../activity/purge'),
        import('../ws-context'),
      ]);
      const result = await runAsSystem(() => purgeExpiredActivity());
      return result as unknown as JobRunResult;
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
