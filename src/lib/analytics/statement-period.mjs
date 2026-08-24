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
 * Trả về những tháng sao kê nằm TRỌN trong kỳ. Kỳ phải phủ từ ngày 1 của
 * tháng đầu tới ngày cuối của tháng cuối. Kỳ cắt đôi bất kỳ tháng nào ⇒
 * `aligned=false`, `months=[]`.
 *
 * Thuần: chỉ đọc `from`/`to`. Không đụng DB, cookie, hay Date.now().
 *
 * @param {{ from: Date, to: Date }} range   from = 00:00 ngày đầu; to = 23:59:59.999 ngày cuối
 *                                           (khớp `TimeframeRange.fromDate/toDate`).
 * @returns {{ months: Array<{ year: number, month: number }>, aligned: boolean }}
 *   `month` là 1-12 (khớp `AccountStatementPeriod.month`, KHÔNG phải 0-11).
 *   `months` sắp tăng dần theo `(year, month)`.
 */
export function monthsFullyCovered(range) {
  const from = range.from;
  const to = range.to;
  if (!(from instanceof Date) || !(to instanceof Date)) return { months: [], aligned: false };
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
  if (f.day !== 1) return { months: [], aligned: false };
  const lastDayOfT = daysInMonthVN(t.y, t.m);
  if (t.day !== lastDayOfT) return { months: [], aligned: false };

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
 * (`convRateUsd` đóng băng). Trả kèm counter đếm được cho bề mặt.
 *
 * Thuần: KHÔNG đọc DB, KHÔNG kiểm quyền. Caller phải lọc CID nhìn thấy
 * được trước khi gọi.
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
 *   missingPeriods: number,
 * }>}
 */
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
        missingPeriods: 0,
      };
      acc.set(r.key, g);
    }
    g.periodCount += 1;
    g.cids.add(r.cid);

    if (r.convRateUsd == null) {
      g.missingRate += 1;
      continue;
    }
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
    const anyMissing = g.missingRate > 0 || g.missingPeriods > 0;
    out.set(key, {
      netCostUsd: anyMissing || !g.netHasValue ? null : g.netCostUsd,
      totalPayUsd: anyMissing || !g.payHasValue ? null : g.totalPayUsd,
      cidCount: g.cids.size,
      periodCount: g.periodCount,
      missingRate: g.missingRate,
      missingPeriods: g.missingPeriods,
    });
  }
  return out;
}
