// §HF-3 · HF-ACCOUNT-SET-PARITY (28/08) — trần findMany dùng chung dashboard + cockpit.
//
// 🟥 NHÀ CHUNG (ARCH §5 · D148 THỪA KẾ): mọi `take:` của dashboard/cockpit
// đọc hằng ở đây, KHÔNG literal, KHÔNG hằng cục bộ. Trước HF-3 dashboard
// gõ cứng 500 còn cockpit khai LIMIT_CIDS_OF_REFS=5000 → hai đường một số
// lệch trần 10 lần (Q64 · D268 gỡ mốc kích hoạt).
//
// 🟥 CLIENT-SAFE (không server-only): hằng thuần cho phép route/analytics
// view hỏi trần mà không kéo Prisma. Server-only chỉ ở take-with-warn.ts +
// timeout.ts (D275 hai cửa).
//
// Đổi giá trị trần = quyết định riêng có D-id. Sửa dòng ở đây mà không đổi
// D-record = vi phạm PR-03.

/**
 * Trần findMany cho GoogleAdsAccount trong cặp đường chính (workspace +
 * per-offer). Đo prod 23/08 (Q64): max 106/ws. 5000 dư sức + takeWithWarn
 * canh tương lai. Chỉ cho GoogleAdsAccount CẶP-ACCOUNT — INV1 (mục đích
 * riêng, tập nhỏ) giữ cap riêng bên dưới.
 */
export const CAP_ACCOUNTS = 5000;

/** Trần CommissionEntry — khối findMany chính (kỳ + monthlyPL + cockpit). */
export const CAP_COMMISSION = 10_000;

/** Trần INV1 unresolved — mục đích riêng (chỉ CID có topAds + null offer). */
export const CAP_INV1_UNRESOLVED = 500;

/** Trần Expense findMany. */
export const CAP_EXPENSES = 5000;

/** Trần DailyRollup / DailyRollupByOffer findMany. */
export const CAP_ROLLUP = 20_000;

/** Trần DailyRollupByOffer trong queryTopProjects (nhóm rollup theo offer). */
export const CAP_ROLLUP_BY_OFFER = 5000;

/** Trần AccountStatementPeriod findMany. */
export const CAP_STATEMENT_ROWS = 20_000;

/** Trần Employee findMany. */
export const CAP_EMPLOYEES = 500;

/** Trần Task findMany (side tasks widget). */
export const CAP_TASKS = 8;

/** Trần Alert findMany (top summary). */
export const CAP_ALERTS_TOP = 3;

/** Trần AffiliateProgram findMany (new projects widget). */
export const CAP_NEW_PROJECTS = 10;

/** Trần SyncLog findMany (team activity widget). */
export const CAP_SYNC_LOG_ACTIVITY = 10;
