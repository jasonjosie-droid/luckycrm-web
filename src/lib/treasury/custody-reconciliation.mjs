// K9a · V2 · HÀM THUẦN — phương trình đóng 8 số hạng (D32 · §K.2 findings).
//
// Ranh giới (§0.2 · luật 8d + 8e):
//   · KHÔNG chạm Prisma / I/O — chỉ số học thuần trên VNĐ đã quy đổi.
//   · Tên file `custody-reconciliation` cạnh `ads-cost-period.mjs` — KHÔNG có
//     `custody-reconciliation.ts` cùng thư mục (luật 8e · ca gốc rate.ts/rate.mjs
//     chết prod).
//   · Sidecar `.d.mts` cho TS type-check.
//
// Canon (findings §K.2 dòng 500-513):
//
//   VNĐ_ra_khỏi_Quỹ = (a) USDT ví + (b) Agency + (c) VCC Provider
//                   + (d) balanceAmount GAds
//                   + (e) TOTAL PAY (LPP tổng cộng)
//                   + (f) Σ phí mọi chặng
//                   + (g) lệch tỉ giá đã thực hiện
//                   + (h) CHÊNH KHÔNG GIẢI THÍCH ĐƯỢC ← THẤT THOÁT
//
//   Luật đọc: (a)-(d) = FLOAT (tiền còn đó, CHƯA MẤT) · (f)(g) = chi phí thật
//            · (e) = đã tiêu đúng mục đích · (h) là con số DUY NHẤT cần điều tra.
//
// 🟥 `Total Bonus` KHÔNG có vế nào trong phương trình (D31b · §J6 findings ·
//    §K.2 dòng 515). Trộn vào ⇒ (h) sai. Guard (b) neo điều này ở CÙNG NGƯỜI
//    (hàm thuần) — 0 tham chiếu `bonus`/`totalBonus`/`netCost - paymentsTotal`
//    trong file này. Tôi ép chính mình bằng việc KHÔNG nhận vế nào tên `bonus`.
//
// 🟥 (g) KHÔNG tính được ⇒ hiện "chưa đo được", CẤM gộp lặng vào (h) (prompt
//    §K9a V2 vế g · §K.2 luật đọc). Cơ chế: caller truyền `fxDiffVnd = null`,
//    (h) VẪN ra số (mặt DƯƠNG E17 · DoD 12③) và cờ `hSwallowsG=true` báo cho
//    UI in nhãn "(h) đang chứa (g) chưa tách được".
//
// 🟥 (a)-(f) NULL nếu THIẾU DỮ LIỆU thật (chưa nhập số dư · thiếu rate) ⇒ (h)
//    KHÔNG tính được (`null`). Caller đếm + báo TÊN vế thiếu (khuôn D142 V3
//    `Lãi/Lỗ kỳ` ở FundWorkspace). CẤM `?? 0` (D142c) để "cho ra số".
//
// Mặt DƯƠNG E17:
//   · Đủ (a)-(f) · (g)=null (mặc định · chưa có nguồn) ⇒ (h) ra số + hSwallowsG=true.
//   · Đủ hết 7 vế ⇒ (h) ra số + hSwallowsG=false (khi K9b/rate lịch sử wire được).
//   · Thiếu bất kỳ (a)-(f) ⇒ (h)=null (không câm mặc định · caller in danh sách vế thiếu).

/**
 * Cộng nullable numbers · null ⇒ null (không silent 0).
 * @param {ReadonlyArray<number | null>} arr
 * @returns {number | null}
 */
function sumOrNull(arr) {
  let s = 0;
  for (const x of arr) {
    if (x == null || !Number.isFinite(x)) return null;
    s += x;
  }
  return s;
}

/**
 * K9a · V2 · Tính 8 số hạng phương trình đóng (§K.2).
 *
 * @param {Object} input
 * @param {number | null} input.outflowVnd
 *   Σ `topupSourceToVnd(amountSource, rateVndPerUnit)` các đợt nạp trong kỳ ·
 *   dùng lại hàm của HF-FUND-KPI-VND (fund-kpi-vnd.mjs · RULE-3). null nếu
 *   không tính được (KHÔNG bao giờ xảy ra nếu có 1 đợt nạp có đủ 2 vế).
 * @param {number | null} input.aUsdtWalletVnd    (a) ví USDT · CustodyBalanceSnapshot cuối kỳ · custodyKind='USDT_WALLET'
 * @param {number | null} input.bAgencyVnd        (b) Google Agency · custodyKind='AGENCY'
 * @param {number | null} input.cVccProviderVnd   (c) VCC Provider · custodyKind='VCC_PROVIDER'
 * @param {number | null} input.dGadsBalanceVnd
 *   (d) balanceAmount GAds cuối kỳ per CID quy VNĐ (rateOfMonth · giá vốn).
 *   Nguồn: `pickLatestBefore(snapshots, endOfPeriod, s => s.balanceAmountUsd)`
 *   × `rateOfMonth(monthCuối, accountType, 'USD', ws)`. null ⇒ chưa có rate
 *   HOẶC chưa có snapshot cuối kỳ (D127b · loại + đếm ở orchestrator).
 * @param {number | null} input.eTotalPayVnd
 *   (e) Total Pay VNĐ theo kỳ · `adsCostForPeriod(ws, from, to).period.totalVnd`
 *   (K5b khuôn · hiệu 2 mốc luỹ kế `paymentsTotalUsd` × `rateOfMonth`).
 *   🟥 CẤM tự tính lại (E20 · LUẬT MẸ · RULE-3).
 * @param {number | null} input.fFeeVnd
 *   (f) Σ phí mọi chặng · `Σ (amountSource - amount) × rateVndPerUnit` các đợt
 *   nạp trong kỳ · số SUY RA (D42 nhận cả 2 dạng: từng khoản hoặc tổng chênh
 *   lệch). 0 vẫn hợp lệ (không có phí trong kỳ).
 * @param {number | null} input.gFxDiffVnd
 *   (g) lệch tỉ giá đã thực hiện · định giá float ở tỷ giá kỳ hiện tại vs tỷ
 *   giá lúc tiền rời quỹ. 🟥 K9a KHÔNG có nguồn để đo (rate lịch sử của Agency/
 *   VCC/USDT wallet chưa được LKCRM lưu). Caller truyền `null` ⇒ (h) hấp thụ
 *   (g), cờ `hSwallowsG=true`. K9b có thể wire được khi TreasuryTransfer lưu
 *   rate từng chặng.
 *
 * @returns {{
 *   outflowVnd: number | null,
 *   a: number | null,
 *   b: number | null,
 *   c: number | null,
 *   d: number | null,
 *   e: number | null,
 *   f: number | null,
 *   g: number | null,
 *   h: number | null,
 *   hSwallowsG: boolean,
 *   missing: string[],
 * }}
 *   `h` = outflow - Σ(a..f) [- g nếu g!=null]. `hSwallowsG=true` nghĩa (h) đang
 *   chứa (g). `missing` liệt kê tên vế thiếu (UI in "chưa đủ dữ liệu · thiếu:
 *   <a, b>" khuôn D142 V3 · FundWorkspace `Lãi/Lỗ kỳ`).
 */
export function computeReconciliation(input) {
  const { outflowVnd, aUsdtWalletVnd, bAgencyVnd, cVccProviderVnd, dGadsBalanceVnd, eTotalPayVnd, fFeeVnd, gFxDiffVnd } = input;

  /** @type {string[]} */
  const missing = [];
  if (outflowVnd == null || !Number.isFinite(outflowVnd)) missing.push('VNĐ ra khỏi Quỹ (đợt nạp trong kỳ)');
  if (aUsdtWalletVnd == null) missing.push('(a) USDT ví');
  if (bAgencyVnd == null) missing.push('(b) Google Agency');
  if (cVccProviderVnd == null) missing.push('(c) VCC Provider');
  if (dGadsBalanceVnd == null) missing.push('(d) balance Google Ads');
  if (eTotalPayVnd == null) missing.push('(e) Total Pay (LPP)');
  if (fFeeVnd == null) missing.push('(f) phí các chặng');

  // (g) là NGOẠI LỆ · null hợp lệ. Không thêm vào `missing`.
  const gCanCompute = gFxDiffVnd != null && Number.isFinite(gFxDiffVnd);

  /** @type {number | null} */
  let h = null;
  let hSwallowsG = false;
  if (missing.length === 0) {
    // Đủ (a)-(f) + outflow. (g) có thể null (mặt DƯƠNG E17).
    const known = sumOrNull([aUsdtWalletVnd, bAgencyVnd, cVccProviderVnd, dGadsBalanceVnd, eTotalPayVnd, fFeeVnd]);
    // Bảo hộ TypeScript: missing rỗng ⇒ 6 vế đều finite ⇒ known non-null. Vẫn
    // check để không trả null lặng khi ai đó pass NaN qua Number.isFinite lỗ.
    if (known == null || outflowVnd == null) {
      h = null;
    } else if (gCanCompute) {
      h = outflowVnd - known - /** @type {number} */ (gFxDiffVnd);
      hSwallowsG = false;
    } else {
      h = outflowVnd - known;
      hSwallowsG = true;   // 🟥 (h) đang chứa (g) chưa tách — nhãn UI phải NÓI RÕ.
    }
  }

  return {
    outflowVnd: outflowVnd != null && Number.isFinite(outflowVnd) ? outflowVnd : null,
    a: aUsdtWalletVnd,
    b: bAgencyVnd,
    c: cVccProviderVnd,
    d: dGadsBalanceVnd,
    e: eTotalPayVnd,
    f: fFeeVnd,
    g: gCanCompute ? /** @type {number} */ (gFxDiffVnd) : null,
    h,
    hSwallowsG,
    missing,
  };
}

/**
 * K9a · V2 · Nhóm custody snapshots theo `custodyKind` — trả Σ VNĐ per kind
 * (dùng cho vế (a)(b)(c)). Snapshot có currency ≠ VND ⇒ dùng `quoteToVnd`
 * (khuôn rateOfMonth). null ⇒ không quy đổi được ⇒ ghi vào `missingByKind`,
 * KHÔNG cộng vào tổng (D127b · CẤM `?? 0` · D142c).
 *
 * Mặt DƯƠNG E17: nhóm không có dòng nào ⇒ trả 0 (0 là câu trả lời hợp lệ:
 * "chưa nhập ⇒ chưa có tồn ở nơi đó"). Có dòng NHƯNG không quy được ⇒ null
 * (không phải "chưa có tồn" — là "có tồn nhưng chưa quy được").
 *
 * @param {ReadonlyArray<{ custodyKind: string, amount: number, currencyCode: string }>} snapshots
 *   Snapshots của kỳ CUỐI (orchestrator đã lọc: periodKey = periodKey mới nhất
 *   ≤ endOfPeriod cho từng (kind, name)).
 * @param {(amount: number, currencyCode: string) => number | null} quoteToVnd
 *   Quy đổi VNĐ · null = không quy được (thiếu rate).
 * @returns {{
 *   byKind: Record<string, { vnd: number | null, missingCount: number, count: number }>,
 *   totalByKindVnd: Record<string, number | null>,
 * }}
 */
export function sumCustodyByKind(snapshots, quoteToVnd) {
  /** @type {Record<string, { vnd: number, missingCount: number, count: number, allMissing: boolean }>} */
  const acc = {};
  for (const s of snapshots) {
    const kind = s.custodyKind;
    let b = acc[kind];
    if (!b) { b = { vnd: 0, missingCount: 0, count: 0, allMissing: true }; acc[kind] = b; }
    b.count += 1;
    const amt = Number(s.amount);
    if (!Number.isFinite(amt)) { b.missingCount += 1; continue; }
    const vnd = quoteToVnd(amt, s.currencyCode);
    if (vnd == null || !Number.isFinite(vnd)) {
      b.missingCount += 1;
    } else {
      b.vnd += vnd;
      b.allMissing = false;
    }
  }
  /** @type {Record<string, { vnd: number | null, missingCount: number, count: number }>} */
  const byKind = {};
  /** @type {Record<string, number | null>} */
  const totalByKindVnd = {};
  for (const [kind, b] of Object.entries(acc)) {
    // 🟥 Có dòng NHƯNG mọi dòng đều không quy được ⇒ vế đó là NULL (không phải 0).
    //   Nếu allMissing thì UI phải nói "có N dòng chưa quy được" — không phải "0 tồn".
    const vnd = b.allMissing ? null : b.vnd;
    byKind[kind] = { vnd, missingCount: b.missingCount, count: b.count };
    totalByKindVnd[kind] = vnd;
  }
  return { byKind, totalByKindVnd };
}

/**
 * K9a · V2 · Suy PHÍ (f) từ đợt nạp: Σ (amountSource − amount) × rateVndPerUnit.
 * amountSource=null HOẶC rateVndPerUnit=null ⇒ bỏ qua + đếm (D42 · KHÔNG bịa 0).
 * amountSource=amount ⇒ đóng góp 0 (không có phí trong đợt đó · hợp lệ).
 *
 * @param {ReadonlyArray<{ amount: number | string, amountSource: number | string | null, rateVndPerUnit: number | string | null }>} topups
 * @returns {{ feeVnd: number, skippedCount: number, countedCount: number }}
 */
export function sumFeeVnd(topups) {
  let feeVnd = 0;
  let skippedCount = 0;
  let countedCount = 0;
  for (const t of topups) {
    if (t.amountSource == null || t.rateVndPerUnit == null) { skippedCount += 1; continue; }
    const src = Number(t.amountSource);
    const dst = Number(t.amount);
    const rate = Number(t.rateVndPerUnit);
    if (!Number.isFinite(src) || !Number.isFinite(dst) || !Number.isFinite(rate)) { skippedCount += 1; continue; }
    feeVnd += (src - dst) * rate;
    countedCount += 1;
  }
  return { feeVnd, skippedCount, countedCount };
}

/**
 * K9a · V2 · Chọn snapshot mới nhất per (custodyKind × custodyName × currencyId)
 * có periodKey <= periodKey cuối kỳ. Khuôn `pickLatestBefore` (pick-prev.mjs)
 * nhưng ở scope periodKey (VARCHAR "YYYY-MM") không phải Date.
 *
 * @param {ReadonlyArray<{ custodyKind: string, custodyName: string, currencyId: number, currencyCode: string, amount: number | string, periodKey: string }>} snapshots
 * @param {string} maxPeriodKey "YYYY-MM"
 * @returns {Array<{ custodyKind: string, custodyName: string, currencyCode: string, amount: number, periodKey: string }>}
 */
export function pickLatestPerCustody(snapshots, maxPeriodKey) {
  /** @type {Map<string, { custodyKind: string, custodyName: string, currencyCode: string, amount: number, periodKey: string }>} */
  const map = new Map();
  for (const s of snapshots) {
    if (s.periodKey > maxPeriodKey) continue;
    const key = `${s.custodyKind}||${s.custodyName}||${s.currencyId}`;
    const cur = map.get(key);
    const amt = Number(s.amount);
    if (!Number.isFinite(amt)) continue;
    if (!cur || s.periodKey > cur.periodKey) {
      map.set(key, {
        custodyKind: s.custodyKind,
        custodyName: s.custodyName,
        currencyCode: s.currencyCode,
        amount: amt,
        periodKey: s.periodKey,
      });
    }
  }
  return [...map.values()];
}
