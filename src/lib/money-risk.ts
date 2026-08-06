// money-backlog · M2 (2026-08-07) — luật cảnh báo tiền dùng chung.
// NGUỒN DUY NHẤT cho ngưỡng cảnh báo balance ở W12 (dashboard side rail) và
// /cid-risk (trang quản lý). Trước đây mỗi nơi tự đặt (5 và 10) và cả HAI chỉ
// bắt bal DƯƠNG nhỏ ⇒ gắn cờ nhầm postpay vừa mới nợ (an toàn) và bỏ sót cả
// prepay sắp cạn (bal âm) lẫn postpay nợ cao gần ngưỡng.
//
// CANON §3 · dấu balance là chỉ báo LOẠI tài khoản:
//   balanceAmount > 0  → đang NỢ Google  → tài khoản ngưỡng (postpay)
//   balanceAmount < 0  → CÒN DƯ           → tài khoản nạp trước (prepay)
//   balanceAmount = 0  → cân bằng / tất toán
//
// Số liệu đo prod 2026-08-06 (152 CID):
//   bal > 0 (đang nợ): 24 CID · min 1.12 · trung vị 18.54 · p90 77.60 · max 89.45
//   bal < 0 (còn dư):   1 CID · bal = 0: 81 CID · NULL: 45 CID
//   primaryAccountType chỉ có MỘT giá trị (30) ⇒ KHÔNG phân biệt được prepay/postpay
//   ⇒ dấu balance là kênh DUY NHẤT phân loại.
//
// Ngưỡng Jason chốt (D7):
//   nợ cao > $75   (ngay dưới p90 = 77.60, bắt được nhóm cao nhất)
//   còn dư thấp < $20 (mẫu chỉ 1 CID còn dư nên tròn số)

export const NGUONG_NO_CAO_USD = 75;    // D7 · postpay: bal > $75 → 'danger'
export const NGUONG_DU_THAP_USD = 20;   // D7 · prepay:  |bal| < $20 (bal âm) → 'warn'

export type MoneyRisk = { level: 'warn' | 'danger'; label: string } | null;

/**
 * Trả về mức cảnh báo cho 1 tài khoản dựa trên balanceAmountUsd.
 *
 * 🟥 BIÊN CHÍNH XÁC:
 *   bal = -20 CHÍNH XÁC → null (dùng `<` không `<=`)
 *   bal = +75 CHÍNH XÁC → null (dùng `>` không `>=`)
 *
 * null / 0 → null (tất toán / chưa có dữ liệu — không đẩy vào W12).
 */
export function moneyRisk(balUsd: number | null | undefined): MoneyRisk {
  if (balUsd == null || balUsd === 0) return null;

  if (balUsd < 0) {
    // Prepay còn dư. |bal| nhỏ = sắp cạn = cần nạp thêm.
    const conDu = -balUsd;
    return conDu < NGUONG_DU_THAP_USD
      ? { level: 'warn', label: `Còn dư sắp cạn · $${conDu.toFixed(2)}` }
      : null;
  }

  // Postpay đang nợ. Nợ cao gần ngưỡng = rủi ro thẻ VCC không đủ khi Google charge.
  return balUsd > NGUONG_NO_CAO_USD
    ? { level: 'danger', label: `Nợ cao · $${balUsd.toFixed(2)} — kiểm hạn mức VCC` }
    : null;
}
