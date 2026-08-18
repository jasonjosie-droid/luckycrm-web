// HF-SNAPSHOT-DEDUPE · D140 · D141 (Jason chốt 18/08 · L77).
//
// 🟥 File này là `.mjs` (ESM JS) + có `.d.mts` sidecar (khuôn giống
// [[analytics/pick-prev.mjs]], [[cockpit/formulas.mjs]]). Lý do: tests
// `*.test.mjs` chạy Node ESM thô, KHÔNG bundle TS — nếu để `.ts` thì test phải
// MIRROR INLINE ⇒ drift theo LUẬT MẸ. Một nguồn `.mjs`, cả TS (sync-upsert.ts,
// script dọn) lẫn test đều import từ đây. Luật 8e (§0.2 · K3a-v2 landmine):
// KHÔNG có `dedupe.ts` cùng thư mục — chỉ `dedupe.mjs` + `dedupe.d.mts`.
//
// Ba trách nhiệm:
//   (1) computeNetCostNative(native) — công thức Σ(spend+other+adj+fees)
//       được chép ở computeUsdFrozen từ trước. Nay MỘT nguồn (RULE-3), cả
//       computeUsdFrozen và writer đều import.
//   (2) BUSINESS_FIELDS + sameBusinessValues(prev, next) — quyết định "hai
//       snapshot có cùng giá trị TÀI KHOẢN không". So NATIVE, bỏ qua *Usd /
//       rate / capturedAt (D141b).
//   (3) pickIncomingBusinessValues(accountData, netCostNative) — chép 10 field
//       nghiệp vụ từ accountData sang shape của snapshot, để writer và guard
//       ĐỘ PHỦ đọc TỪ CÙNG một nguồn (chống drift khi thêm cột mới).
//
// 🟥 CẤM đưa cột `*Usd` / `convRateUsd` / `convRateAt` / `capturedAt` vào
// BUSINESS_FIELDS — đó là "chụp lúc nào, bằng tỷ giá nào", KHÔNG phải "tài
// khoản đang thế nào". Wise-frozen đổi mỗi sync ⇒ dùng để dedupe ⇒ vô dụng.
//
// 🟥 Thêm cột NGHIỆP VỤ mới vào BillingSnapshot ⇒ PHẢI cập nhật cả
// BUSINESS_FIELDS + pickIncomingBusinessValues. Guard nhóm (b) ĐỘ PHỦ đọc
// danh sách trường TỪ CHÍNH lời gọi `prisma.billingSnapshot.create` trong
// sync-upsert.ts và chứng minh mọi trường nghiệp vụ đều nằm ở đây — quên là
// ĐỎ ngay (E13 · E21).

/**
 * Field NUMERIC (Decimal @db.Decimal(18,6)) — so bằng Number() để nuốt drift
 * Prisma Decimal ↔ number. Nguồn cùng LPP payload, cùng normalizePaymentsSign
 * ⇒ nếu không đổi thì bit-identical qua Number().
 */
const NUMERIC_FIELDS = [
  'balanceAmount',
  'currentThresholdAmount',
  'hiddenLimitAmount',
  'totalSpendAmount',
  'netCost',
  'paymentsTotal',
];

/** Field TEXT — so bằng ===, null tương đương undefined qua `?? null`. */
const TEXT_FIELDS = [
  'paymentMethodType',
  'paymentMethodLast4',
  'paymentStatus',
  'billingDate',
];

/**
 * Danh sách 10 field nghiệp vụ dùng để dedupe. Export để guard đọc.
 * Thứ tự có ý nghĩa: numeric trước, text sau (thuận cho log/table nếu cần).
 */
export const BUSINESS_FIELDS = [...NUMERIC_FIELDS, ...TEXT_FIELDS];

/** Field nhất định KHÔNG so — Wise-frozen + thời điểm chụp + id/relation. */
export const EXCLUDED_FIELDS = [
  'id',
  'accountId',
  'capturedAt',
  'convRateUsd',
  'convRateAt',
  'balanceAmountUsd',
  'totalSpendAmountUsd',
  'netCostUsd',
  'paymentsTotalUsd',
];

function toNum(v) {
  if (v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/**
 * Σ 4 vế của CANON §2 · netCost (chép nguyên từ computeUsdFrozen:86-96 để
 * RULE-3 chỉ còn MỘT thân). Ca gốc: root[9] otherCost trước đây bỏ sót — CID
 * 462 kỳ 2025-10: spend=0 nhưng otherCost=39.6tr ₫ (B15, 2026-08-06).
 * @param {{ spendTotal: number|null, otherCost?: number|null, adjustmentTotal: number|null, feesTotal: number|null }} native
 * @returns {number | null}
 */
export function computeNetCostNative(native) {
  const parts = [
    native.spendTotal,
    native.otherCost ?? null,
    native.adjustmentTotal,
    native.feesTotal,
  ];
  if (!parts.some((x) => x != null)) return null;
  return parts.reduce((a, b) => (a || 0) + (b || 0), 0);
}

/**
 * So hai snapshot theo tập BUSINESS_FIELDS. Trả `true` iff mọi field khớp.
 *   - NUMERIC: Number(prev) === Number(next); null === null
 *   - TEXT: (prev ?? null) === (next ?? null)
 * `prev` là dòng Prisma vừa `findFirst` (Decimal đã unwrap qua toNum);
 * `next` là shape `pickIncomingBusinessValues` trả ra.
 * @param {Record<string, unknown>} prev
 * @param {Record<string, unknown>} next
 * @returns {boolean}
 */
export function sameBusinessValues(prev, next) {
  for (const f of NUMERIC_FIELDS) {
    if (toNum(prev[f]) !== toNum(next[f])) return false;
  }
  for (const f of TEXT_FIELDS) {
    const a = prev[f] == null ? null : prev[f];
    const b = next[f] == null ? null : next[f];
    if (a !== b) return false;
  }
  return true;
}

/**
 * Chép 10 field nghiệp vụ từ `accountData` (bag phẳng ở sync-upsert.ts:493)
 * và `netCostNative` (đã tính bởi computeNetCostNative). Writer dùng để đưa
 * vào `create({data:{...}})`; nhánh dedupe dùng để so với `latest`.
 * @param {Record<string, unknown>} accountData
 * @param {number | null} netCostNative
 * @returns {Record<string, unknown>}
 */
export function pickIncomingBusinessValues(accountData, netCostNative) {
  return {
    balanceAmount:          accountData.balanceAmount ?? null,
    currentThresholdAmount: accountData.currentThresholdAmount ?? null,
    hiddenLimitAmount:      accountData.hiddenLimitAmount ?? null,
    totalSpendAmount:       accountData.totalSpendAmount ?? null,
    netCost:                netCostNative,
    paymentsTotal:          accountData.paymentsTotal ?? null,
    paymentMethodType:      accountData.paymentMethodType ?? null,
    paymentMethodLast4:     accountData.paymentMethodLast4 ?? null,
    paymentStatus:          accountData.paymentStatus ?? null,
    billingDate:            accountData.billingDate ?? null,
  };
}

/**
 * Field WISE-FROZEN (`*Usd`) mà `period-diff` của K5b·K8a·K10 đọc. NULL cho
 * dòng cũ vì cột này thêm ở AU4/K8a/K10 sau — nhưng ~0,66% dòng cũ CÓ giá trị
 * (Jason đo prod 18/08: 6.264/951.477 · ~99,3% NULL). Dùng để KIỂM "dòng có
 * mang thông tin period-diff không", KHÔNG dùng để so dedupe (③ D141).
 */
const MONEY_USD_FIELDS = ['netCostUsd', 'paymentsTotalUsd'];

/**
 * DƯƠNG · dòng có bất kỳ `netCostUsd`/`paymentsTotalUsd` != NULL ⇒ mang thông
 * tin period-diff. Xoá là mất bản ghi duy nhất còn lại — KHÔNG hồi được (D79
 * không backfill).
 * @param {Record<string, unknown>} snapshot
 * @returns {boolean}
 */
export function isMoneyBearing(snapshot) {
  for (const f of MONEY_USD_FIELDS) {
    const v = snapshot[f];
    if (v != null) return true;
  }
  return false;
}

/**
 * Luật GIỮ của script dọn (V3 · D140 luật 2+4 · D141 việc 3 · D145).
 *   (a) dòng đầu tiên (initial state per CID) — không có "trước" để so
 *   (b) dòng có business values ≠ dòng liền trước theo capturedAt ASC
 *   (c) dòng CUỐI mỗi tháng theo (year, month của capturedAt) — mốc
 *       pickLatestBefore của K5b/K8a/K10, sai luật này là hỏng mô hình tiền
 *   (d) dòng MỚI NHẤT per CID
 *   (e) 🟥 dòng MANG TIỀN (`isMoneyBearing`) — GIỮ VÔ ĐIỀU KIỆN (D145).
 *       Vế này KHÔNG phải dedupe theo giá trị. Nó là:
 *       *"dòng nào là BẰNG CHỨNG DUY NHẤT còn lại thì không đụng vào."*
 *       Hai cột native mới (`netCost`/`paymentsTotal`) NULL trên mọi dòng
 *       cũ (D79 không backfill) ⇒ (b) mù với chuyển động tiền quá khứ; mà
 *       `netCostUsd`/`paymentsTotalUsd` CÓ giá trị ở 0,66% dòng và chính là
 *       cột period-diff. Xoá là mất mô hình tiền, không hồi được. Giá: ≤6.264
 *       dòng — gần như miễn phí. Người sau ĐỪNG "tối ưu" vế này đi.
 * Trả set các `id` cần GIỮ. Input: mảng snapshot đã sắp `capturedAt ASC`,
 * cùng một CID.
 * @param {ReadonlyArray<{ id: number, capturedAt: Date } & Record<string, unknown>>} snapshotsAsc
 * @returns {Set<number>}
 */
export function chooseSnapshotsToKeep(snapshotsAsc) {
  const keep = new Set();
  if (snapshotsAsc.length === 0) return keep;
  // (a) initial
  keep.add(snapshotsAsc[0].id);
  // (d) latest
  keep.add(snapshotsAsc[snapshotsAsc.length - 1].id);
  // (b) value-changed vs previous
  for (let i = 1; i < snapshotsAsc.length; i++) {
    if (!sameBusinessValues(snapshotsAsc[i - 1], snapshotsAsc[i])) {
      keep.add(snapshotsAsc[i].id);
    }
  }
  // (c) last-of-month
  const lastOfMonth = new Map(); // key `${y}-${m}` → snapshot id
  for (const s of snapshotsAsc) {
    const d = s.capturedAt instanceof Date ? s.capturedAt : new Date(s.capturedAt);
    const key = `${d.getUTCFullYear()}-${d.getUTCMonth()}`;
    lastOfMonth.set(key, s.id);
  }
  for (const id of lastOfMonth.values()) keep.add(id);
  // (e) 🟥 D145 · dòng MANG TIỀN — GIỮ VÔ ĐIỀU KIỆN
  for (const s of snapshotsAsc) {
    if (isMoneyBearing(s)) keep.add(s.id);
  }
  return keep;
}
