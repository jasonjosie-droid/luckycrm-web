// K5b · V1 · D125c · D31 · D31b · D30a · D90 — HÀM THUẦN cho Ads Cost VNĐ THEO KỲ.
//
// Ranh giới (§0.2 · luật 8d + 8e):
//   · KHÔNG chạm Prisma / I/O — chỉ số học thuần.
//   · Đặt cạnh `rate-math.mjs` (tiền lệ đúng · K3a-v2 V-HF-1). Tên `ads-cost-period`
//     KHÔNG có `.ts` cùng thư mục ⇒ webpack không giải nhầm (luật 8e · ca gốc
//     `rate.ts`/`rate.mjs` chết prod).
//   · Sidecar `.d.mts` cho TS type-check (kế thừa khuôn `rate-math.d.mts`).
//
// Canon (§3.1 CANON v2):
//   · Ads Cost = Total Pay × rateOfMonth (D31 · findings §F2). CẤM neo netCost / Total Ads.
//   · Total Bonus × 0 — KHÔNG BAO GIỜ nhân tỷ giá (D31b · SHEET §2 dòng 63).
//     Caller phải trừ Bonus ra khỏi paymentsUsd TRƯỚC khi truyền vào; hàm này
//     nhận `paymentsUsd` là "Total Pay đã settled", không phải "spend" hay "Total Ads".
//   · Quy đổi theo TỪNG Loại TK rồi mới cộng (D90 · rate.ts khoá theo accountType).
//     CẤM trung bình chéo Loại TK — sheet chứng minh Invoice ↔ Ngưỡng khác tỷ giá
//     thật (26.823 ↔ 26.394 · D127).
//   · Fallback tháng liền trước cùng workspace ĐÃ nằm trong rateGetter (K3a-v2 V3);
//     hàm này KHÔNG tự fallback lần thứ hai — bản thứ hai = drift.
//   · Thiếu accountType HOẶC thiếu rate ⇒ LOẠI KHỎI TỔNG + ĐẾM CẢNH BÁO. CẤM
//     bịa `0` cho tổng VNĐ (D127b · R4 · R9). Một số bịa ở đây chảy thẳng vào
//     Lãi/Lỗ rồi vào chia tiền.
//
// Hai bề mặt (D125c) tiêu thụ đúng MỘT hàm này:
//   · `/expenses` nhóm ② — tổng Total Pay quy VNĐ theo kỳ.
//   · `/treasury/fund` widget P&L — Ads Cost trong công thức Lãi/Lỗ.
// Tách ra là chắc chắn có hai cách tính rồi lệch nhau (RULE-3 · LUẬT MẸ).

/**
 * Chuẩn hoá một hàng, trả `null` nếu không tính được (thiếu paymentsUsd hữu hạn).
 * @param {unknown} raw
 * @returns {{ accountId: number, accountType: string|null, monthKey: string, paymentsUsd: number } | null}
 */
function normRow(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const r = /** @type {Record<string, unknown>} */ (raw);
  const accountId = Number(r.accountId);
  const monthKey = typeof r.monthKey === 'string' ? r.monthKey : '';
  const paymentsUsd = Number(r.paymentsUsd);
  if (!Number.isFinite(accountId) || !monthKey || !Number.isFinite(paymentsUsd)) return null;
  const at = r.accountType;
  const accountType = (at == null || at === '') ? null : String(at);
  return { accountId, accountType, monthKey, paymentsUsd };
}

/**
 * Tính Ads Cost VNĐ cho kỳ (nhiều tháng, nhiều CID).
 *
 * @param {ReadonlyArray<unknown>} rows        rows đã tổng THEO THÁNG per CID:
 *                                             { accountId, accountType, monthKey, paymentsUsd }.
 *                                             Caller gộp Σ Total Pay per (accountId,monthKey).
 * @param {ReadonlyArray<string>} months       danh sách "YYYY-MM" trong kỳ đang xem.
 * @param {(monthKey: string, accountType: string) => number|null} rateGetter
 *                                             Trả rate VNĐ per 1 USD cho (tháng × Loại TK)
 *                                             hoặc null nếu chưa có (đã bao gồm fallback).
 * @returns {{
 *   totalVnd: number,
 *   totalPaymentsUsd: number,
 *   byMonth: Record<string, { paymentsUsd: number, vnd: number, unclassified: number, missingRate: number, covered: number }>,
 *   byAccountType: Record<string, { paymentsUsd: number, vnd: number }>,
 *   unclassifiedRowCount: number,
 *   missingRateRowCount: number,
 *   coveredRowCount: number,
 *   unclassifiedAccountIds: number[],
 *   rowsEnriched: Array<{ accountId: number, accountType: string|null, monthKey: string, paymentsUsd: number, rate: number|null, vnd: number|null, status: 'ok'|'unclassified'|'missing-rate' }>
 * }}
 */
export function sumAdsCostForPeriod(rows, months, rateGetter) {
  const monthSet = new Set(months);
  /** @type {Record<string, { paymentsUsd: number, vnd: number, unclassified: number, missingRate: number, covered: number }>} */
  const byMonth = {};
  for (const m of months) byMonth[m] = { paymentsUsd: 0, vnd: 0, unclassified: 0, missingRate: 0, covered: 0 };
  /** @type {Record<string, { paymentsUsd: number, vnd: number }>} */
  const byAccountType = {};

  let totalVnd = 0;
  let totalPaymentsUsd = 0;
  let unclassifiedRowCount = 0;
  let missingRateRowCount = 0;
  let coveredRowCount = 0;
  /** @type {Set<number>} */
  const unclassifiedIds = new Set();
  /** @type {Array<{ accountId: number, accountType: string|null, monthKey: string, paymentsUsd: number, rate: number|null, vnd: number|null, status: 'ok'|'unclassified'|'missing-rate' }>} */
  const rowsEnriched = [];

  for (const raw of rows) {
    const r = normRow(raw);
    if (!r) continue;
    if (!monthSet.has(r.monthKey)) continue;   // ngoài kỳ ⇒ bỏ qua im lặng

    const mb = byMonth[r.monthKey];
    mb.paymentsUsd += r.paymentsUsd;
    totalPaymentsUsd += r.paymentsUsd;

    // Nhánh 1: chưa gán Loại TK ⇒ loại khỏi tổng VNĐ, đếm.
    if (r.accountType == null) {
      unclassifiedRowCount += 1;
      unclassifiedIds.add(r.accountId);
      mb.unclassified += 1;
      rowsEnriched.push({ ...r, rate: null, vnd: null, status: 'unclassified' });
      continue;
    }

    // Nhánh 2: có Loại TK, hỏi rateGetter (đã bao gồm fallback tháng trước).
    const rate = rateGetter(r.monthKey, r.accountType);
    if (rate == null || !Number.isFinite(rate)) {
      missingRateRowCount += 1;
      mb.missingRate += 1;
      rowsEnriched.push({ ...r, rate: null, vnd: null, status: 'missing-rate' });
      continue;
    }

    // Nhánh 3: đủ — vào tổng. Quy PER Loại TK rồi cộng (KHÔNG trung bình chéo).
    const vnd = r.paymentsUsd * rate;
    totalVnd += vnd;
    coveredRowCount += 1;
    mb.vnd += vnd;
    mb.covered += 1;
    let at = byAccountType[r.accountType];
    if (!at) { at = { paymentsUsd: 0, vnd: 0 }; byAccountType[r.accountType] = at; }
    at.paymentsUsd += r.paymentsUsd;
    at.vnd += vnd;
    rowsEnriched.push({ ...r, rate, vnd, status: 'ok' });
  }

  return {
    totalVnd,
    totalPaymentsUsd,
    byMonth,
    byAccountType,
    unclassifiedRowCount,
    missingRateRowCount,
    coveredRowCount,
    unclassifiedAccountIds: [...unclassifiedIds],
    rowsEnriched,
  };
}

/**
 * Sinh danh sách tháng "YYYY-MM" trong khoảng [fromISO, toISO].
 * Hàm phụ trợ dùng chung cho hai bề mặt (RULE-3) — /expenses đã có bản riêng,
 * nay export cho Fund tái sử dụng, KHÔNG viết bản thứ hai.
 *
 * @param {string} fromISO "YYYY-MM-DD"
 * @param {string} toISO   "YYYY-MM-DD"
 * @returns {string[]}
 */
export function monthsInRangeInclusive(fromISO, toISO) {
  const [fy, fm] = fromISO.split('-').map(Number);
  const [ty, tm] = toISO.split('-').map(Number);
  if (!fy || !fm || !ty || !tm) return [];
  /** @type {string[]} */
  const out = [];
  let y = fy, m = fm;
  while (y < ty || (y === ty && m <= tm)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) { m = 1; y += 1; }
    if (out.length > 240) break;    // an toàn chống loop
  }
  return out;
}
