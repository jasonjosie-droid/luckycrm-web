-- HF-SNAPSHOT-DEDUPE · D140 · D141 (Jason chốt 18/08 · L77) — twin NATIVE cho
-- netCost + paymentsTotal trên BillingSnapshot. Điều kiện để dedupe ở cửa ghi
-- so bằng "giá trị của TÀI KHOẢN" (native ↔ native), KHÔNG so bằng "giá trị
-- của lần chụp" (cột *Usd đổi theo Wise-frozen mỗi sync ⇒ dùng chúng để dedupe
-- ⇒ vô dụng ③). Bỏ hai cột đó khỏi phép so thì các native còn lại gần như bất
-- động (④ · totalSpendAmount NULL 100%) ⇒ đóng băng mô hình tiền — hỏng hơn
-- rác. Có twin native ⇒ so sạch, không epsilon.
--
-- CHỈ THÊM cột (D79 · schema chỉ mở rộng, không phá):
--   netCost        : Σ(spendTotal + otherCost + adjustmentTotal + feesTotal),
--                    cùng công thức với computeUsdFrozen (nay tách helper
--                    computeNetCostNative). NULL cho dòng cũ ⇒ lần sync đầu
--                    sau khối này TẠO một dòng mới rồi mới ổn định (hành vi
--                    ĐÚNG · CẤM backfill · D79 · D141).
--   paymentsTotal  : chép thẳng accountData.paymentsTotal (đã có sẵn trên
--                    GoogleAdsAccount:403, cùng chuỗi normalizePaymentsSign).
--
-- KHÔNG rollback, không migration phá — chỉ ADD COLUMN nullable.

BEGIN;

ALTER TABLE "BillingSnapshot"
  ADD COLUMN "netCost"       DECIMAL(18, 6),
  ADD COLUMN "paymentsTotal" DECIMAL(18, 6);

COMMIT;
