// K9b · V3 · HÀM THUẦN — tính (g) `gFxDiffVnd` từ TreasuryTransfer chain (D32 · D42 · §K.2)
//
// Ranh giới (§0.2 · luật 8d + 8e):
//   · KHÔNG chạm Prisma / I/O — chỉ số học thuần trên VNĐ đã quy đổi.
//   · Tên file `compute-fx-diff` KHÔNG có `compute-fx-diff.ts` cùng thư mục
//     (luật 8e · ca gốc rate.ts/rate.mjs chết prod).
//   · Sidecar `.d.mts` cho TS type-check.
//
// Vị trí (g) trong phương trình đóng 8 số hạng (§K.2 dòng 500-513):
//   VNĐ_ra_khỏi_Quỹ = (a)+(b)+(c)+(d)+(e)+(f) + (g) + (h)
//   (g) = lệch tỷ giá đã thực hiện của float chain
//
// Nguyên lý tính (g):
//   Float chain = tiền còn ở (a)(b)(c)(d) — mỗi đồng đã được chuyển vào nơi giữ
//   ở TỶ GIÁ LÚC CHUYỂN (snapshot ở TreasuryTransfer.rate). Nếu định giá lại
//   ở tỷ giá KỲ CUỐI (rateNowPerUnit từ rateOfMonth), số VNĐ đối chiếu sẽ khác
//   ⇒ chênh lệch = (g).
//
//   (g)_perHop = amountIn × (rateNow(currencyIn) − rateAtTransfer)
//              = amountIn × rateNow(currencyIn) − amountIn × rateAtTransfer
//
//   Với hop VNĐ→USDT: rateAtTransfer = amountOut/amountIn (nếu currencyOut='VND')
//                     rateNow = quoteToVnd(1, currencyIn)
//   Với hop USDT→USD hoặc chéo ngoại tệ: dùng transfer.rate ĐÃ CÓ (snapshot lịch sử)
//                     làm rateAtTransfer, rateNow từ rateOfMonth kỳ cuối.
//
// 🟥 CẤM hằng tỷ giá (K9a landmine 2) — mọi rate qua `TreasuryTransfer.rate`
//    lịch sử HOẶC callback `rateNowPerUnit(currencyCode) → number|null`.
//    Callback null ⇒ hop đó KHÔNG tính được ⇒ toàn bộ (g) = null.
//
// 🟥 Total Bonus KHÔNG có vế trong (g) — chỉ float đã rời Quỹ mới có tỷ giá
//    lịch sử. Guard V7 M2 neo 0 tham chiếu `bonus`/`totalBonus` trong file này.

/**
 * K9b · V3 · Tính (g) `gFxDiffVnd` từ transfer chain trong kỳ.
 *
 * Định nghĩa (g) theo §K.2:
 *   (g) = Σ per-hop { amountIn × [rateNow(currencyIn) − rateAtTransfer_perIn] }
 *   trong ĐƠN VỊ VNĐ.
 *
 * rateAtTransfer_perIn ĐƯỢC ĐỊNH NGHĨA THEO CHIỀU HOP:
 *   · Hop từ VND → non-VND: rateAtTransfer = amountOut / amountIn (VNĐ per unit_in)
 *   · Hop non-VND → non-VND (currencyOut != currencyIn != VND): dùng transfer.rate
 *     × rateNow(currencyOut) để suy VNĐ per unit_in. rate null ⇒ hop null.
 *   · Hop same-currency (currencyOut == currencyIn): 0 FX diff (bỏ qua).
 *   · Hop non-VND → VND: cash-out realized, KHÔNG còn float ⇒ 0 FX diff.
 *
 * @param {Object} input
 * @param {ReadonlyArray<{
 *   fromCurrency: string,
 *   toCurrency: string,
 *   amountOut: number,
 *   amountIn: number,
 *   rate: number | null,
 * }>} input.transfers
 *   Transfers trong kỳ đối soát. `rate` null nếu currencyOut == currencyIn
 *   (same-currency · không FX) HOẶC dữ liệu thiếu (dạng b · D42 tổng chênh lệch).
 * @param {(currencyCode: string) => number | null} input.rateNowPerUnit
 *   Callback: currencyCode → VNĐ per 1 unit ở tỷ giá kỳ CUỐI. Trả null nếu
 *   không có rate (thiếu MonthlyFxRate · currency chưa được LKCRM quản).
 *   VNĐ trả 1 (identity).
 *
 * @returns {{
 *   gFxDiffVnd: number | null,
 *   gCanCompute: boolean,
 *   perHop: Array<{ fromCurrency: string, toCurrency: string, contribVnd: number | null, reason: string }>,
 *   missingRateCurrencies: string[],
 * }}
 *   gFxDiffVnd = null khi ANY hop non-computable (thiếu rate lịch sử HOẶC
 *   thiếu rateNow). perHop báo chi tiết từng hop để UI debug được.
 */
export function computeFxDiff(input) {
  const { transfers, rateNowPerUnit } = input;
  /** @type {Array<{ fromCurrency: string, toCurrency: string, contribVnd: number | null, reason: string }>} */
  const perHop = [];
  const missingRates = new Set();
  let sumVnd = 0;
  let allComputable = true;

  for (const t of transfers) {
    const from = String(t.fromCurrency).toUpperCase();
    const to = String(t.toCurrency).toUpperCase();
    const amountIn = Number(t.amountIn);
    const amountOut = Number(t.amountOut);
    const rate = t.rate == null ? null : Number(t.rate);

    if (!Number.isFinite(amountIn) || !Number.isFinite(amountOut)) {
      perHop.push({ fromCurrency: from, toCurrency: to, contribVnd: null, reason: 'invalid amount' });
      allComputable = false;
      continue;
    }

    // Same-currency: không FX diff.
    if (from === to) {
      perHop.push({ fromCurrency: from, toCurrency: to, contribVnd: 0, reason: 'same-currency' });
      continue;
    }

    // Cash-out về VND: realized đã ghi ở nhật ký khác, KHÔNG còn float.
    if (to === 'VND') {
      perHop.push({ fromCurrency: from, toCurrency: to, contribVnd: 0, reason: 'cash-out to VND' });
      continue;
    }

    // Tính VNĐ per 1 unit_in ở tỷ giá KỲ CUỐI.
    const rateNowIn = rateNowPerUnit(to);
    if (rateNowIn == null || !Number.isFinite(rateNowIn)) {
      missingRates.add(to);
      perHop.push({ fromCurrency: from, toCurrency: to, contribVnd: null, reason: `missing rateNow for ${to}` });
      allComputable = false;
      continue;
    }

    // Tính VNĐ per 1 unit_in Ở TỶ GIÁ LÚC CHUYỂN.
    /** @type {number | null} */
    let rateAtIn = null;
    if (from === 'VND') {
      // amountOut là VND ⇒ VND per unit_in = amountOut / amountIn.
      if (amountIn > 0) rateAtIn = amountOut / amountIn;
    } else {
      // Chéo ngoại tệ: cần rate lịch sử + rateNow(currencyOut) để quy về VNĐ per unit_in.
      // transfer.rate = currencyOut per currencyIn ⇒ 1 unit_in = rate × 1 unit_out
      //                                            = rate × rateNow(currencyOut) VNĐ
      if (rate == null || !Number.isFinite(rate)) {
        perHop.push({ fromCurrency: from, toCurrency: to, contribVnd: null, reason: 'missing historical rate' });
        allComputable = false;
        continue;
      }
      const rateNowOut = rateNowPerUnit(from);
      if (rateNowOut == null || !Number.isFinite(rateNowOut)) {
        missingRates.add(from);
        perHop.push({ fromCurrency: from, toCurrency: to, contribVnd: null, reason: `missing rateNow for ${from}` });
        allComputable = false;
        continue;
      }
      rateAtIn = rate * rateNowOut;
    }

    if (rateAtIn == null || !Number.isFinite(rateAtIn)) {
      perHop.push({ fromCurrency: from, toCurrency: to, contribVnd: null, reason: 'rateAtTransfer non-finite' });
      allComputable = false;
      continue;
    }

    const contrib = amountIn * (rateNowIn - rateAtIn);
    perHop.push({ fromCurrency: from, toCurrency: to, contribVnd: contrib, reason: 'ok' });
    sumVnd += contrib;
  }

  return {
    gFxDiffVnd: allComputable ? sumVnd : null,
    gCanCompute: allComputable,
    perHop,
    missingRateCurrencies: [...missingRates],
  };
}
