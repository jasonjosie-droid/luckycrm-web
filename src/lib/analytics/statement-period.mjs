// §HF-2 · D232 · D244 · D227 · D228 · D142 (25/08).
//
// 🟥 File này là `.mjs` (ESM JS) + có `.d.mts` sidecar. Lý do giống
// `pick-prev.mjs` và `dedupe.mjs`: tests `*.test.mjs` chạy Node ESM thô,
// KHÔNG bundle TS — nếu để `.ts` thì test phải MIRROR INLINE và drift
// theo LUẬT MẸ (feedback_second_copy_always_drifts).
// Luật 8e (ARCH §5): CẤM có `statement-period.ts` cùng thư mục.
//
// Hai trách nhiệm thuần, KHÔNG đọc DB, KHÔNG đọc cookie, KHÔNG gác quyền —
// caller phải tự lọc CID bằng `visibleAccountsFilter`/`ctx.accountsFilter`
// TRƯỚC KHI đưa row vào `sumStatementsByKey` (ARCH §7 THỪA KẾ).
//
//   (1) monthsFullyCovered(range) — liệt kê tháng sao kê mà kỳ PHỦ TRỌN.
//       Kỳ trôi (Today · 7D · 30D · custom cắt đôi tháng) trả `aligned=false`
//       và `months=[]` (D244: không hiển thị · D232: cấm cộng tháng chỉ phủ
//       một phần).
//
//   (2) sumStatementsByKey(rows) — gom sao kê theo khoá hàng do CALLER
//       cung cấp (D228: byDomain gộp xuyên ws · byRef có ws). Xuất kèm
//       counter đếm được `cidCount · periodCount · missingRate ·
//       missingPeriods` để bề mặt hiển thị (D244 GUARD "cơ chế đo đạc phải
//       chuẩn" — mỗi con số truy được về những dòng đã cộng).
//
//       LUẬT NULL (D142 · D232):
//         · `convRateUsd == null` ⇒ dòng đó KHÔNG quy được sang USD ⇒
//           `missingRate++`, KHÔNG cộng 0 vào tổng.
//         · Có BẤT KỲ `missing*` > 0 trên một khoá ⇒ trả `netCostUsd = null`
//           và `totalPayUsd = null` — thiếu thì hiện thiếu, cấm cộng phần.
//
//       LUẬT INPUT (RULE-3):
//         · `netCostNative` do caller tính bằng `computeNetCostNative` đã
//           import từ `@/lib/billing-snapshot/dedupe.mjs`.
//         · `paymentsNative` là `AccountStatementPeriod.paymentsTotal` (D221:
//           đã `Math.abs`, đã trừ refund — dùng thẳng, KHÔNG trừ
//           `paymentsRefunded` lần hai).

// ─── monthsFullyCovered ─────────────────────────────────────────────────

/**
 * Trả về những tháng sao kê nằm TRỌN trong kỳ. Kỳ phải bắt đầu ngày 1 của
 * một tháng; kỳ chỉ hợp lệ khi `to` là ngày cuối tháng HOẶC là hôm nay VN
 * (khớp G1 của `granularityOf` — MTD/YTD/QTD-equivalent). Kỳ cắt đôi bất
 * kỳ tháng nào ⇒ `aligned=false`, `months=[]`.
 *
 * Thuần: chỉ đọc `from`/`to`/`now`. KHÔNG đụng DB, cookie, hay khởi tạo
 * thời gian argless trong thân. `now` là tham số BẮT BUỘC — caller (V2)
 * truyền `nowForResolve` mà `resolveTimeframe` đã có sẵn.
 *
 * @param {{ from: Date, to: Date }} range   from = 00:00 ngày đầu; to = 23:59:59.999 ngày cuối
 *                                           (khớp `TimeframeRange.fromDate/toDate`).
 * @param {Date} now                         thời điểm hiện tại VN — TIÊM VÀO (D242 tinh thần)
 * @returns {{ months: Array<{ year: number, month: number }>, aligned: boolean }}
 *   `month` là 1-12 (khớp `AccountStatementPeriod.month`, KHÔNG phải 0-11).
 *   `months` sắp tăng dần theo `(year, month)`.
 */
export function monthsFullyCovered(range, now) {
  // BỔ SUNG 2(a) · D242 · phân biệt "kỳ trôi hợp lệ, không sao kê" (aligned=false, im
  // lặng) với "caller truyền thiếu/dị dạng tham số" (lỗi lập trình, phải KÊU).
  // Trước fix: cả hai trả cùng {months:[], aligned:false} ⇒ một lỗi lập trình đội
  // lốt một tình trạng dữ liệu.
  if (range == null || typeof range !== 'object') {
    throw new TypeError('monthsFullyCovered: `range` phải là object { from: Date, to: Date }');
  }
  const from = range.from;
  const to = range.to;
  if (!(from instanceof Date)) throw new TypeError('monthsFullyCovered: `range.from` phải là Date');
  if (!(to instanceof Date)) throw new TypeError('monthsFullyCovered: `range.to` phải là Date');
  if (!(now instanceof Date)) throw new TypeError('monthsFullyCovered: `now` phải là Date (tiêm vào, không default)');
  if (from.getTime() > to.getTime()) return { months: [], aligned: false };

  // Đọc theo VN wall-clock để khớp `timeframe.ts` (UTC+7 fixed, no DST).
  const VN_OFFSET_MS = 7 * 3600 * 1000;
  function vnFields(d) {
    const t = d.getTime() + VN_OFFSET_MS;
    const u = new Date(t);
    return { y: u.getUTCFullYear(), m: u.getUTCMonth(), day: u.getUTCDate() };
  }
  function daysInMonthVN(y, m) {
    const nextMonthStart = Date.UTC(y, m + 1, 1) - VN_OFFSET_MS;
    const u = new Date(nextMonthStart - 1 + VN_OFFSET_MS);
    return u.getUTCDate();
  }

  const f = vnFields(from);
  const t = vnFields(to);
  const today = vnFields(now);

  // Vế `from` PHẢI là ngày 1 — không được nới (kỳ 30D 27/07→25/08 vẫn phải rớt).
  if (f.day !== 1) return { months: [], aligned: false };

  // Vế `to` nới theo G1 của `granularityOf` (timeframe.ts:356-360):
  //   to hợp lệ khi = ngày cuối tháng của (t.y, t.m) HOẶC = hôm nay VN.
  // Vế "HOẶC hôm nay" là điều kiện cho MTD/YTD/Q hiện tại kẹp today.
  const lastDayOfT = daysInMonthVN(t.y, t.m);
  const isEndOfMonth = t.day === lastDayOfT;
  const isToday = t.y === today.y && t.m === today.m && t.day === today.day;
  if (!isEndOfMonth && !isToday) return { months: [], aligned: false };

  const months = [];
  let y = f.y;
  let m = f.m;
  while (y < t.y || (y === t.y && m <= t.m)) {
    months.push({ year: y, month: m + 1 });
    m += 1;
    if (m > 11) { m = 0; y += 1; }
    if (months.length > 240) break;
  }
  return { months, aligned: true };
}

// ─── sumStatementsByKey ─────────────────────────────────────────────────

/**
 * Gom sao kê theo `key` do caller cung cấp và quy về USD tại thời điểm kỳ
 * (`convRateUsd` đóng băng). Trả kèm counter đếm được cho bề mặt (D244
 * GUARD "cơ chế đo đạc phải chuẩn" — mỗi con số truy được về những dòng
 * đã cộng).
 *
 * Thuần: KHÔNG đọc DB, KHÔNG kiểm quyền. Caller phải lọc CID nhìn thấy
 * được trước khi gọi.
 *
 * BẤT BIẾN HAI VẾ (D203 · FIX-B): đếm thiếu THEO TỪNG VẾ (`missingNet` ·
 * `missingPay`) vì kỳ có thể thiếu netCost mà vẫn có pay, hoặc ngược lại.
 * `missingRate` áp cả hai vế (không có rate ⇒ hỏng cả USD của netCost lẫn
 * pay). `missingPeriods` = số dòng RỖNG CẢ HAI vế native (subset của
 * `missingNet ∩ missingPay`) — giữ lại như tín hiệu "dòng sao kê không
 * mang tiền nào", tách nghĩa với missingNet/missingPay theo từng vế.
 *
 * @param {ReadonlyArray<{
 *   key: string,
 *   netCostNative: number | null,
 *   paymentsNative: number | null,
 *   convRateUsd: number | null,
 *   cid: string,
 * }>} rows
 * @returns {Map<string, {
 *   netCostUsd: number | null,
 *   totalPayUsd: number | null,
 *   cidCount: number,
 *   periodCount: number,
 *   missingRate: number,
 *   missingNet: number,
 *   missingPay: number,
 *   missingPeriods: number,
 * }>}
 */
// ─── isAccountRunningMonth ──────────────────────────────────────────────

/**
 * §HF-2 · D251 · D253 · một kỳ (cid, year, month) "đang chạy" ⇔ CẢ HAI đúng:
 *   (a) tháng đó CHƯA kết thúc (lịch VN)
 *   (b) account.closedAt == null
 * Cái nào đến trước thì kỳ chốt (chốt sổ giữa tháng hoặc tháng hết).
 *
 * 🟥 CẤM đọc cột closedAt trên bảng sao kê — cột đó không có writer ⇒
 * mọi hàng đều "đang chạy" (đo 25/08). Chỉ đọc `GoogleAdsAccount.closedAt`.
 *
 * Thuần: 3 tham số, không đọc DB, không lấy thời gian argless. `now` tiêm vào.
 *
 * @param {{ closedAt: Date | null }} account
 * @param {{ year: number, month: number }} candidateMonth  tháng cần xét (1-12)
 * @param {Date} now
 * @returns {boolean}
 */
export function isAccountRunningMonth(account, candidateMonth, now) {
  if (account == null) return false;
  if (candidateMonth == null || typeof candidateMonth.year !== 'number' || typeof candidateMonth.month !== 'number') return false;
  if (!(now instanceof Date)) return false;
  // (b) closedAt đã set ⇒ hàng chốt, kỳ nào cũng không đang chạy.
  if (account.closedAt != null) return false;
  // (a) tháng đang chạy = tháng hiện tại của VN, và phải khớp candidateMonth.
  const VN_OFFSET_MS = 7 * 3600 * 1000;
  const u = new Date(now.getTime() + VN_OFFSET_MS);
  const nowY = u.getUTCFullYear();
  const nowM = u.getUTCMonth() + 1; // 1-12
  return candidateMonth.year === nowY && candidateMonth.month === nowM;
}

export function sumStatementsByKey(rows) {
  const acc = new Map();
  for (const r of rows) {
    let g = acc.get(r.key);
    if (!g) {
      g = {
        netCostUsd: 0,
        totalPayUsd: 0,
        payHasValue: false,
        netHasValue: false,
        cids: new Set(),
        periodCount: 0,
        missingRate: 0,
        missingNet: 0,
        missingPay: 0,
        missingPeriods: 0,
      };
      acc.set(r.key, g);
    }
    g.periodCount += 1;
    g.cids.add(r.cid);

    if (r.convRateUsd == null) {
      // Rate null ⇒ hỏng cả USD của cả hai vế. Đếm rate + đánh dấu cả hai
      // vế thiếu để anyMissingNet/Pay bên dưới đều bật.
      g.missingRate += 1;
      g.missingNet += 1;
      g.missingPay += 1;
      if (r.netCostNative == null && r.paymentsNative == null) {
        g.missingPeriods += 1;
      }
      continue;
    }
    if (r.netCostNative == null) g.missingNet += 1;
    if (r.paymentsNative == null) g.missingPay += 1;
    if (r.netCostNative == null && r.paymentsNative == null) {
      g.missingPeriods += 1;
      continue;
    }
    if (r.netCostNative != null) {
      g.netCostUsd += r.netCostNative * r.convRateUsd;
      g.netHasValue = true;
    }
    if (r.paymentsNative != null) {
      // D221 · paymentsNative đã abs, đã trừ refund.
      g.totalPayUsd += r.paymentsNative * r.convRateUsd;
      g.payHasValue = true;
    }
  }

  const out = new Map();
  for (const [key, g] of acc.entries()) {
    // D203 · hai vế hai mệnh đề — netCost null theo missingNet · pay null theo missingPay.
    const anyMissingNet = g.missingNet > 0;
    const anyMissingPay = g.missingPay > 0;
    out.set(key, {
      netCostUsd: anyMissingNet || !g.netHasValue ? null : g.netCostUsd,
      totalPayUsd: anyMissingPay || !g.payHasValue ? null : g.totalPayUsd,
      cidCount: g.cids.size,
      periodCount: g.periodCount,
      missingRate: g.missingRate,
      missingNet: g.missingNet,
      missingPay: g.missingPay,
      missingPeriods: g.missingPeriods,
    });
  }
  return out;
}
