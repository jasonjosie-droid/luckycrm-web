// K4 · FUND v2 · helper thuần (luật 8d · luật 8e — tên gốc `fund-holdings`
// KHÁC mọi `.ts` cùng thư mục: rate.ts · repo.ts · service.ts · types.ts · index.ts).
//
// Cung cấp cửa TÍNH duy nhất cho "Quỹ Giữ per người" của D69 · D114f.
// Cả UI (FundWorkspace) lẫn test hành vi (kt-k4-fund-v2.test.mjs) import chung
// từ đây — không mirror inline (LUẬT MẸ · feedback_second_copy_always_drifts).
//
// D69 (Jason chốt 14/08):
//   Quỹ Giữ(X) = số tiền X ĐÃ GÓP vào quỹ (đơn giản)
//   - Giang chưa góp = 0 (KHÔNG phải −442.948.917,7 như sheet)
//   - Giang góp 221.474.459 ⇒ Giang 221,4tr / Châu 442,9tr — CẢ HAI DƯƠNG
// 🟥 CẤM chép công thức sheet: sheet đang tính CÔNG NỢ TƯƠNG ĐỐI giữa 2 người
//    (ra ±442,9tr đối xứng ngược dấu) — Jason đã chốt sheet sai.
//
// D114f (Jason chốt 17/08):
//   Vốn góp = Σ FundContribution + Σ ProfitSplit(toCapital=true)
//   MASTER chọn SUY RA thay vì tự đẻ dòng FundContribution khi tick — tự đẻ dòng
//   thì sửa/xoá lần chia lãi phải đồng bộ dòng đã đẻ ⇒ hai nguồn cho một số
//   (LUẬT MẸ). Suy ra thì sửa ProfitSplit là tổng tự đúng.
//
// D72 (Jason chốt 14/08):
//   toCapital=true ⇒ vào Quỹ Giữ; toCapital=false ⇒ chia về túi, vẫn là chưa góp.
//   Bỏ tick ⇒ tổng Quỹ Giữ GIẢM ĐÚNG khoản đó (test hành vi ⑤).
//
// Đơn vị: VNĐ (Jason chốt 17/08 PASS ACK 5.3).
//   - FundContribution có `currency` (mặc định VND) — hiện tại 99% dữ liệu là VND
//     (Jason thao tác thực tế); non-VND ⇒ TÁCH ra `nonVndByCurrency` để UI cảnh báo,
//     KHÔNG cộng vào Quỹ Giữ (không có tỷ giá thật cùng kỳ = bịa số, cấm bởi §N6 · D30a).
//   - ProfitSplit.amount LUÔN VND (schema, không currencyId) — cộng thẳng.
//
// 🟥 CẤM: tính Quỹ Giữ bằng hiệu 2 người (RULE-4). Guard V5 (a-b test hành vi)
//    chứng minh bằng đột biến: đổi công thức sang hiệu ⇒ ca D69 ĐỎ.

/**
 * @typedef {Object} ContributionRow
 * @property {number|null} contributorUserId  soft FK · null = user đã xoá
 * @property {string|number} amount           Decimal serialized (từ Prisma)
 * @property {string} [currency]              mặc định 'VND'
 */

/**
 * @typedef {Object} ProfitSplitRow
 * @property {number} contributorUserId  soft FK
 * @property {string|number} amount      Decimal serialized · VNĐ
 * @property {boolean} toCapital         D72 tick từng lần
 */

/**
 * @typedef {Object} HoldingsResult
 * @property {Map<number|null, {vnd: number, contributionsVnd: number, profitCapitalVnd: number}>} byUser
 * @property {Record<string, number>} nonVndByCurrency  đóng góp non-VND bỏ ngoài — UI cảnh báo
 */

function toNum(v) {
  if (v == null) return 0;
  const n = typeof v === 'string' ? Number(v) : v;
  return Number.isFinite(n) ? n : 0;
}

/**
 * Tính Quỹ Giữ per người theo D69 · D114f.
 * @param {{contributions: ContributionRow[], profitSplits: ProfitSplitRow[]}} input
 * @returns {HoldingsResult}
 */
export function sumHoldingsByUser({ contributions = [], profitSplits = [] } = {}) {
  /** @type {Map<number|null, {vnd: number, contributionsVnd: number, profitCapitalVnd: number}>} */
  const byUser = new Map();
  /** @type {Record<string, number>} */
  const nonVndByCurrency = {};

  const bump = (userId, key, value) => {
    if (!byUser.has(userId)) byUser.set(userId, { vnd: 0, contributionsVnd: 0, profitCapitalVnd: 0 });
    const row = byUser.get(userId);
    row[key] += value;
    row.vnd = row.contributionsVnd + row.profitCapitalVnd;
  };

  for (const c of contributions) {
    const amount = toNum(c.amount);
    const currency = String(c.currency || 'VND').toUpperCase();
    if (currency !== 'VND') {
      nonVndByCurrency[currency] = (nonVndByCurrency[currency] || 0) + amount;
      continue;
    }
    const userId = c.contributorUserId == null ? null : Number(c.contributorUserId);
    bump(userId, 'contributionsVnd', amount);
  }

  for (const p of profitSplits) {
    if (!p.toCapital) continue; // D72: chưa tick ⇒ KHÔNG vào Quỹ Giữ
    const amount = toNum(p.amount);
    const userId = Number(p.contributorUserId);
    if (!Number.isFinite(userId)) continue;
    bump(userId, 'profitCapitalVnd', amount);
  }

  return { byUser, nonVndByCurrency };
}

/**
 * Tổng Quỹ Giữ 1 người — thin wrapper cho test và UI stat.
 * @param {{contributions: ContributionRow[], profitSplits: ProfitSplitRow[]}} input
 * @param {number|null} userId
 * @returns {number}  VNĐ · 0 nếu user chưa góp lần nào (D69: Giang chưa góp = 0)
 */
export function holdingVndForUser(input, userId) {
  const { byUser } = sumHoldingsByUser(input);
  return byUser.get(userId == null ? null : Number(userId))?.vnd ?? 0;
}
