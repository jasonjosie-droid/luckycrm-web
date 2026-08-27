// §HF-3 · HF-ACCOUNT-SET-PARITY (28/08) — aggregateAccounts SIDECAR.
//
// 🟥 Vì sao SIDECAR .mjs + .d.mts (ARCH §5 · MASTER phán P1-(c)-REV):
//   Test parity import HÀNG THẬT (D281) — mà `scripts/run-tests.mjs` chạy
//   node ESM thuần, KHÔNG loader tsx/ts-node. Import `.ts` từ test =
//   ERR_UNKNOWN_FILE_EXTENSION. Repo đã đi đúng đường này hai lần:
//   `cockpit/formulas.mjs` (header :3-7) và `dashboard/budget-terms.mjs`
//   (header :4-5 · sinh trong HF-1/D209). Cùng khuôn.
//
// 🟥 CẤM sinh `aggregate-accounts.ts` cùng thư mục (bẫy 8e · lucky-crm tắt
//   `output:'standalone'` nhưng luật vẫn hiệu lực).
//
// 🟥 CẤM chép thân `num()` — dùng lại từ `../dashboard/budget-terms.mjs`
//   (bản .mjs đã có · thân :16-21 giống hệt compute-metrics.ts:70-75, MASTER
//   xác nhận · KHÔNG chép thân thứ ba).

import { deriveMetrics, bonusFromAmounts } from './formulas.mjs';
import { num } from '../dashboard/budget-terms.mjs';

/**
 * Cộng CIDs → MoneyRow theo hệ USD frozen (không tính lại tỷ giá).
 *
 * §HF-3 · Đường B: payload/hiển thị netCost đọc CỘT LƯU `netCostUsd` (dashboard
 * :1147 canon · D31/K8a nguồn duy nhất). 3 tỷ-số accrual (roiAccrual ·
 * marginPerClickAccrualUsd · accrualPLUsd) trong deriveMetrics TIẾP TỤC dùng
 * `netCost(money)` 4-vế — seam đo ≤1e-6 trên prod (Q64 §9 · Decimal(18,6)
 * làm tròn). Đây là ranh giới thiết kế PHÁN ở P1-(b): muốn ratio đọc cột lưu
 * = mở formulas.mjs/.d.mts, quyết định riêng có D-id.
 *
 * §K6-β3-b-2 · D226 · gate `totalBonusVisible` boolean truyền vào (thuần —
 * caller đã tính hasPermission 1 lần ở buildContext).
 *
 * @param {import('./aggregate-accounts.d.mts').AggregateInputAccount[]} accs
 * @param {{ commAccrualUsd: number, commCashUsd: number }} comm
 * @param {{ totalBonusVisible: boolean }} gates
 * @returns {import('./aggregate-accounts.d.mts').AggregateMoneyRow}
 */
export function aggregateAccounts(accs, comm, gates) {
  let spendTotalUsd = 0;
  let otherCostUsd = 0;
  let adjustmentTotalUsd = 0;
  let feesTotalUsd = 0;
  let paymentsTotalUsd = 0;
  // §HF-3 · CỘT LƯU netCostUsd Σ — nguồn duy nhất cho payload/hiển thị.
  let netCostUsdStored = 0;
  let unpaidUsd = 0;             // Σ max(0, balance) theo TỪNG CID (CANON §4b cách A)
  let clicks = 0;
  let impressions = 0;
  for (const a of accs) {
    spendTotalUsd += num(a.spendTotalUsd);
    otherCostUsd += num(a.otherCostUsd);
    adjustmentTotalUsd += num(a.adjustmentTotalUsd);
    feesTotalUsd += num(a.feesTotalUsd);
    paymentsTotalUsd += num(a.paymentsTotalUsd);
    netCostUsdStored += num(a.netCostUsd);
    // 🟥 CANON §4b cách A: max(0, balance) THEO TỪNG CID rồi mới cộng. Cấm
    // Σbalance trước rồi max(0). Bằng chứng: CID-1 nợ +5k, CID-2 dư -5k ⇒
    // Σbalance = 0 ⇒ max(0, 0) = 0 (SAI); cách A = 5k + 0 = 5k (ĐÚNG).
    unpaidUsd += Math.max(0, num(a.balanceAmountUsd));
    clicks += a.campaignsClicks ?? 0;
    impressions += a.campaignsImpressions ?? 0;
  }
  const money = {
    spendTotalUsd,
    otherCostUsd,
    adjustmentTotalUsd,
    feesTotalUsd,
    paymentsTotalUsd,
    unpaidUsd,
  };
  // §HF-3 · SEAM đo được (D210 · P1-(b)):
  //   `netCostUsdStored` (Σ cột lưu) ↔ `netCost(money)` (Σ 4-vế) lệch ≤1e-6
  //   trên prod (Q64 §9 · hiệu -0.000001/654.185031 = -1.5e-9) — sai số
  //   Decimal(18,6) mul() làm tròn riêng từng cột. Không phải lệch nghĩa.
  //   3 tỷ-số accrual trong deriveMetrics TIẾP TỤC dùng 4-vế — đổi = mở
  //   formulas.mjs/.d.mts (QUYẾT ĐỊNH RIÊNG có D-id).
  const derived = deriveMetrics(
    money,
    comm,
    { clicks, impressions },
    { gatewayFeeUsd: 0, opCostUsd: 0 }, // v1: chưa tách gatewayFee/opCost theo ref
  );
  const ctr = impressions > 0 ? (clicks / impressions) * 100 : null;
  // §HF-3 · cpc-ads đọc CỘT LƯU cùng nguồn với payload netCost.
  const cpcAdsUsd = clicks > 0 ? netCostUsdStored / clicks : null;
  const cpcPayUsd = clicks > 0 ? derived.totalPayUsd / clicks : null;
  return {
    // §HF-3 · payload netCost đọc CỘT LƯU (P1 · Đường B).
    netCostOfferUsd: netCostUsdStored,
    totalPayUsd: derived.totalPayUsd,
    netCostUsd: netCostUsdStored,
    // §HF-3 · Total Bonus derive từ CỘT LƯU cùng chiều Total Ads (D218).
    // GIỮ ternary gate D226 · dùng `bonusFromAmounts` (formulas.mjs:81) cho
    // ca "caller có sẵn hai số aggregate" — CẤM phép trừ inline.
    totalBonusUsd: gates.totalBonusVisible
      ? bonusFromAmounts(netCostUsdStored, derived.totalPayUsd)
      : null,
    clicks,
    impressions,
    ctr,
    cpcAdsUsd,
    cpcPayUsd,
    commAccrualUsd: comm.commAccrualUsd,
    commCashUsd: comm.commCashUsd,
    epcUsd: derived.epcUsd,
    marginPerClickAccrualUsd: derived.marginPerClickAccrualUsd,
    marginPerClickCashUsd: derived.marginPerClickCashUsd,
    roiAccrual: derived.roiAccrual,
    roiCash: derived.roiCash,
    accrualPLUsd: derived.accrualPLUsd,
    cashPLUsd: derived.cashPLUsd,
    unpaidUsd: derived.unpaidUsd,
    // 🟥 W18 fix (2026-08-11) — phơi 2 cấu phần chi phí ra payload để UI hiện
    // số THẬT thay biểu thức tự chế. Cùng maskPayload/STAFF_MASKED_KEYS —
    // xem cockpit/mask.ts + types.ts nhóm 3.
    feesTotalUsd,
    adjustmentTotalUsd,
  };
}
