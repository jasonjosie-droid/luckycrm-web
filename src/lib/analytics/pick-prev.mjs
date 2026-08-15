// Analytics · MỘT thân hàm cho họ pickPrev*Baseline (K10-FIX-1 · 2026-08-15).
//
// 🟥 File này là `.mjs` (ESM JS) + có `.d.mts` sidecar. Lý do giống
// `formulas.mjs` (project-cockpit Phase C): tests/*.test.mjs chạy Node ESM
// thô, KHÔNG bundle TS được — nếu để `.ts` thì test phải MIRROR INLINE, drift
// theo [[feedback_second_copy_always_drifts]] (LUẬT MẸ). Đường tránh: 1 nguồn
// `.mjs`, cả TS (period-diff.ts) lẫn tests đều import từ đây.
//
// Trước FIX: period-diff.ts có 3 hàm SAO CHÉP THÂN — pickPrevBaseline (v1 ·
// spend, giờ đã xoá vì 0 caller) · pickPrevNetCostBaseline (K8a · netCost) ·
// pickPrevPaymentsBaseline (K10 · payments). Cùng vòng lặp, cùng biên
// `t <= fromMs && t > bestT`, cùng luật bỏ null, cùng cách chọn mốc mới nhất.
// Khác đúng tên trường ⇒ sửa biên ở một chỗ ⇒ hai chỗ kia drift ÂM THẦM
// (PLAN §2 RULE-3). Wrapper mới tách phần `read` ra ⇒ 1 thân, 2 lối gọi.
//
// Contract: `pickLatestBefore(snapshots, from, read)` chọn snapshot có
// `capturedAt <= from` mới nhất, đọc giá trị qua `read(s)`. Bỏ những snapshot
// mà `read(s) == null`. Không có snapshot hợp lệ ⇒ trả `null`.

/**
 * @param {ReadonlyArray<{ capturedAt: Date }>} snapshots
 * @param {Date} from
 * @param {(s: { capturedAt: Date }) => number | null | undefined} read
 * @returns {number | null}
 */
export function pickLatestBefore(snapshots, from, read) {
  const fromMs = from.getTime();
  let best = null;
  let bestT = -Infinity;
  for (const s of snapshots) {
    const t = s.capturedAt.getTime();
    const v = read(s);
    if (t <= fromMs && t > bestT && v != null) {
      bestT = t;
      best = v;
    }
  }
  return best;
}
