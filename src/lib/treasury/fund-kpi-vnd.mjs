// D142 · HF-FUND-KPI-VND · hàm thuần tính KPI VNĐ Tầng 0 (luật 8d · E13).
//
// Vì sao có file này: `amountToUsd` trong `service.ts` chốt trả `number | null`
// (D142c · lần thứ BA của bệnh "quy đổi thất bại ⇒ 0"). Tầng 0 KPI dùng VNĐ
// (Jason mở màn: quỹ 22M VNĐ hiện $0), nên cần đường quy đổi RIÊNG về VNĐ với
// cùng KHUÔN `number | null` — thiếu dữ liệu ⇒ null ⇒ caller loại + đếm + báo
// (RULE-3: dùng lại khuôn `topupsNonUsdByCurrency` của K3a-v2 V-FIX-2 · CẤM
// dựng bộ đếm thứ hai · CẤM `?? 0` / `|| 0` ở call-site).
//
// 🟥 Luật 8e (D142 · lần thứ HAI cùng gốc E15 ⇒ luật): file này CẤM trùng tên
// gốc với `.ts` cùng thư mục. Kiểm: `ls src/lib/treasury/` → 0 `fund-kpi-vnd.ts`.

/**
 * D142 · V1 · quy về VNĐ.
 *   currency='VND' ⇒ amount đã VND (return amount).
 *   currency='USD' + rateUsd(VND/USD) ⇒ amount × rateUsd = VND.
 *   Còn lại (EUR/USDT/GBP/…) ⇒ null (caller đếm vào bộ đếm non-VND).
 * 🟥 KHÔNG neo USDT/USDC ≈ USD 1:1 (E8 · V-FIX-2 đã cấm).
 * @param {number} amount
 * @param {string} currency
 * @param {number|null|undefined} rateUsd
 * @returns {number|null}
 */
export function amountToVnd(amount, currency, rateUsd) {
  if (currency === 'VND') return amount;
  if (currency === 'USD' && rateUsd && Number(rateUsd) !== 0) return amount * Number(rateUsd);
  return null;
}

/**
 * D142 · V1 · TT VNĐ suy ra cho đợt nạp — cùng công thức Tầng 3 đang hiện
 * (`TopupSummaryTable`: `amountSource × rateVndPerUnit`). Thiếu một trong hai
 * hoặc số không hữu hạn ⇒ null (caller cộng vào `topupsMissingVndRateCount`).
 * RULE-3: hai tầng CÙNG công thức để hai bảng khớp nhau.
 * @param {number|string|null|undefined} amountSource
 * @param {number|string|null|undefined} rateVndPerUnit
 * @returns {number|null}
 */
export function topupSourceToVnd(amountSource, rateVndPerUnit) {
  if (amountSource == null || rateVndPerUnit == null) return null;
  const s = Number(amountSource);
  const r = Number(rateVndPerUnit);
  if (!Number.isFinite(s) || !Number.isFinite(r)) return null;
  return s * r;
}

/**
 * D142 · V1 · gom KPI Tầng 0 VNĐ luỹ kế.
 * Công thức GIỮ NGUYÊN (④): netBalanceVnd = Σ góp − Σ chi − Σ TT VNĐ đợt nạp + Σ commission.
 * Chỉ đổi HỆ — không đổi công thức.
 * Nghiệm thu D142(⑥): góp 22,000,001 · chi khác 100,000 · TT VNĐ 5,943,000 ⇒
 *   Đã góp = 22,000,001 · Số dư ròng = 15,957,001.
 *
 * @param {Object} input
 * @param {ReadonlyArray<{amount: number|string, currency: string, rateUsd?: number|string|null}>} input.contributions
 * @param {ReadonlyArray<{amount: number|string, currency: string, rateUsd?: number|string|null}>} input.expenses
 * @param {ReadonlyArray<{amountSource?: number|string|null, rateVndPerUnit?: number|string|null}>} input.topups
 * @param {ReadonlyArray<{grossAmount: number|string, currency: string}>} input.commissions
 * @returns {{
 *   totalContributionsVnd: number,
 *   totalExpensesVnd: number,
 *   totalTopupsVnd: number,
 *   totalCommissionsVnd: number,
 *   netBalanceVnd: number,
 *   contributionsNonVndByCurrency: Record<string, number>,
 *   expensesNonVndByCurrency: Record<string, number>,
 *   topupsMissingVndRateCount: number,
 *   commissionsNonVndByCurrency: Record<string, number>,
 * }}
 */
export function computeFundKpiVnd({ contributions, expenses, topups, commissions }) {
  let totalContributionsVnd = 0;
  let totalExpensesVnd = 0;
  let totalTopupsVnd = 0;
  let totalCommissionsVnd = 0;
  /** @type {Record<string, number>} */ const contributionsNonVndByCurrency = {};
  /** @type {Record<string, number>} */ const expensesNonVndByCurrency = {};
  let topupsMissingVndRateCount = 0;
  /** @type {Record<string, number>} */ const commissionsNonVndByCurrency = {};

  for (const c of contributions) {
    const amt = Number(c.amount);
    if (!Number.isFinite(amt)) continue;
    const rate = c.rateUsd == null ? null : Number(c.rateUsd);
    const v = amountToVnd(amt, c.currency, rate);
    if (v == null) {
      contributionsNonVndByCurrency[c.currency] = (contributionsNonVndByCurrency[c.currency] ?? 0) + amt;
    } else {
      totalContributionsVnd += v;
    }
  }

  for (const e of expenses) {
    const amt = Number(e.amount);
    if (!Number.isFinite(amt)) continue;
    const rate = e.rateUsd == null ? null : Number(e.rateUsd);
    const v = amountToVnd(amt, e.currency, rate);
    if (v == null) {
      expensesNonVndByCurrency[e.currency] = (expensesNonVndByCurrency[e.currency] ?? 0) + amt;
    } else {
      totalExpensesVnd += v;
    }
  }

  for (const t of topups) {
    const v = topupSourceToVnd(t.amountSource, t.rateVndPerUnit);
    if (v == null) topupsMissingVndRateCount += 1;
    else totalTopupsVnd += v;
  }

  for (const cm of commissions) {
    const g = Number(cm.grossAmount);
    if (!Number.isFinite(g)) continue;
    if (cm.currency === 'VND') {
      totalCommissionsVnd += g;
    } else {
      commissionsNonVndByCurrency[cm.currency] = (commissionsNonVndByCurrency[cm.currency] ?? 0) + g;
    }
  }

  return {
    totalContributionsVnd,
    totalExpensesVnd,
    totalTopupsVnd,
    totalCommissionsVnd,
    netBalanceVnd: totalContributionsVnd - totalExpensesVnd - totalTopupsVnd + totalCommissionsVnd,
    contributionsNonVndByCurrency,
    expensesNonVndByCurrency,
    topupsMissingVndRateCount,
    commissionsNonVndByCurrency,
  };
}
