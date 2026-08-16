// K4b · FUND UI/UX · D116 · helper thuần cho "Còn giữ per người".
//
// D116 (Jason chốt 17/08) — 3 con số RIÊNG BIỆT, KHÔNG được gộp:
//   Quỹ Giữ(X) = Σ FundContribution(X) + Σ ProfitSplit(X, toCapital=true)   ← D69 · D114f (K4)
//   Đã rút(X)  = Σ Expense(category='Rút quỹ' AND paidBy khớp X)            ← D115(1)
//   Còn giữ(X) = Quỹ Giữ(X) − Đã rút(X)                                     ← 🟥 MỚI, D116
//
// 🟥 D69 KHÔNG bị đè, KHÔNG mở rộng — hàm này chỉ THÊM vế trừ. HoldingsPanel
// hiển thị **cả hai cột** Quỹ Giữ và Còn giữ; gộp lại là hồi sinh nhầm khái niệm
// (§3 · sổ ý định §7.2).
//
// 🟥 Tại sao KHÔNG sửa fund-holdings.mjs (K4):
//   - Quỹ Giữ và Còn giữ là hai câu hỏi khác nhau — nếu gộp vào 1 hàm, sau này
//     bất kỳ ai sửa "Còn giữ = ..." sẽ vô tình đổi luôn Quỹ Giữ (LUẬT MẸ).
//   - K4 guard 28/28 vẫn giữ đúng; K4b thêm hàm mới ĐỨNG CẠNH.
//
// 🟥 K4c · D117 GỠ CHẶN: Expense.paidByUserId (SOFT FK) nay có sẵn.
//   Ưu tiên đọc paidByUserId (ĐỊNH ĐANH THẬT — đổi tên hiển thị không sai số).
//   Fallback nameKey(paidBy) CHỈ khi paidByUserId = null (dòng cũ trước K4c).
//   Dòng có CẢ HAI ⇒ paidByUserId THẮNG (bất biến V3b số 3).
//   Non-VND withdrawal bỏ ngoài (không có tỷ giá thật cùng kỳ · §N6 · D30a).
//
// 🟥 Luật 8e: file này CẤM trùng tên gốc với `.ts` cùng thư mục. Kiểm:
//   `ls src/lib/treasury/` → không có `fund-still-holding.ts`.

import { sumHoldingsByUser } from './fund-holdings.mjs';

/**
 * @typedef {Object} WithdrawalRow
 * @property {string} paidBy       tên founder (text mềm · legacy fallback)
 * @property {number|null} [paidByUserId]  K4c · D117 · SOFT FK · ƯU TIÊN khi có
 * @property {string|number} amount  Decimal serialized
 * @property {string} [currency]   mặc định 'VND' · non-VND bỏ ngoài
 */

/**
 * @typedef {Object} FounderRef
 * @property {number} id
 * @property {string} name
 */

/**
 * @typedef {Object} StillHoldingBreakdown
 * @property {number} contributionsVnd  Σ FundContribution (VND) của X
 * @property {number} profitCapitalVnd  Σ ProfitSplit(toCapital=true) của X
 * @property {number} quyGiuVnd         D69 · D114f · = contributionsVnd + profitCapitalVnd
 * @property {number} withdrawnVnd      Σ Expense(cat='Rút quỹ' AND paidBy=name(X))
 * @property {number} conGiuVnd         D116 · = quyGiuVnd − withdrawnVnd (có thể ÂM · UI hiện đúng dấu)
 */

/**
 * @typedef {Object} StillHoldingResult
 * @property {Map<number|null, StillHoldingBreakdown>} byUser
 *   key null = user đã xoá HOẶC withdrawal có paidBy không khớp founder nào
 * @property {Record<string, number>} nonVndByCurrency  contribution non-VND (từ sumHoldingsByUser)
 * @property {Record<string, number>} nonVndWithdrawnByCurrency  withdrawal non-VND (K4b thêm)
 */

function toNum(v) {
  if (v == null) return 0;
  const n = typeof v === 'string' ? Number(v) : v;
  return Number.isFinite(n) ? n : 0;
}

function nameKey(s) {
  return String(s ?? '').trim().toLowerCase();
}

/**
 * Tính Còn giữ per người theo D116 · D117.
 *
 * @param {Object} input
 * @param {import('./fund-holdings.mjs').ContributionRow[]} [input.contributions]
 * @param {import('./fund-holdings.mjs').ProfitSplitRow[]} [input.profitSplits]
 * @param {import('./fund-holdings.mjs').PersonalAdvanceRow[]} [input.personalAdvances]  K4c · D117 · Expense(isPersonalAdvance)
 * @param {WithdrawalRow[]} [input.withdrawals]  Expense category='Rút quỹ'
 * @param {FounderRef[]} [input.founders]        để ánh xạ paidBy → userId (fallback dòng cũ)
 * @returns {StillHoldingResult}
 */
export function sumStillHoldingByUser({
  contributions = [],
  profitSplits = [],
  personalAdvances = [],
  withdrawals = [],
  founders = [],
} = {}) {
  const { byUser: holdingsByUser, nonVndByCurrency } = sumHoldingsByUser({ contributions, profitSplits, personalAdvances });

  const idByName = new Map();
  for (const f of founders) idByName.set(nameKey(f.name), f.id);

  /** @type {Map<number|null, number>} */
  const withdrawnByUser = new Map();
  /** @type {Record<string, number>} */
  const nonVndWithdrawnByCurrency = {};

  for (const w of withdrawals) {
    const amount = toNum(w.amount);
    if (amount <= 0) continue;
    const currency = String(w.currency || 'VND').toUpperCase();
    if (currency !== 'VND') {
      nonVndWithdrawnByCurrency[currency] = (nonVndWithdrawnByCurrency[currency] || 0) + amount;
      continue;
    }
    // K4c · V3b · MỘT NGUỒN CHO "AI": paidByUserId thắng · tên chỉ là fallback dòng cũ.
    let uid;
    if (w.paidByUserId != null && Number.isFinite(Number(w.paidByUserId))) {
      uid = Number(w.paidByUserId);
    } else {
      uid = idByName.get(nameKey(w.paidBy)) ?? null;
    }
    withdrawnByUser.set(uid, (withdrawnByUser.get(uid) ?? 0) + amount);
  }

  /** @type {Set<number|null>} */
  const allUserIds = new Set();
  for (const uid of holdingsByUser.keys()) allUserIds.add(uid);
  for (const uid of withdrawnByUser.keys()) allUserIds.add(uid);

  /** @type {Map<number|null, StillHoldingBreakdown>} */
  const byUser = new Map();
  for (const uid of allUserIds) {
    const h = holdingsByUser.get(uid) ?? { vnd: 0, contributionsVnd: 0, profitCapitalVnd: 0, personalAdvanceVnd: 0 };
    const wVnd = withdrawnByUser.get(uid) ?? 0;
    byUser.set(uid, {
      contributionsVnd: h.contributionsVnd,
      profitCapitalVnd: h.profitCapitalVnd,
      personalAdvanceVnd: h.personalAdvanceVnd,
      quyGiuVnd: h.vnd,
      withdrawnVnd: wVnd,
      conGiuVnd: h.vnd - wVnd,
    });
  }

  return { byUser, nonVndByCurrency, nonVndWithdrawnByCurrency };
}
