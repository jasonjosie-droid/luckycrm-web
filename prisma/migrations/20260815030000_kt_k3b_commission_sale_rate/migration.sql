-- K3b · GIÁ BÁN (hoa hồng) — D84 · D86 · D87 · M16
-- References: INTENT_LOG D79 (pre-golive: KHÔNG backfill)
--             INTENT_LOG D84 (Rate bán per DÒNG · E9 · SHEET §3 khối A)
--             INTENT_LOG D86 (E10: sheet lưu per-dòng, KHÔNG dựng FxSale)
--             INTENT_LOG D87 (K3b tiêu thụ K3a — Currency dùng chung)
--             SHEET_ANALYSIS §3 khối A · công thức saleRateVnd + soldAt là cột của dòng

-- ─── 1. currencyId Int? FK → Currency (song song `currency String` legacy) ───────
-- Cùng khuôn CampaignTopup (K3a-v2) — giữ String để hiển thị mượt, currencyId là SoT.
ALTER TABLE "CommissionEntry" ADD COLUMN "currencyId" INTEGER;
ALTER TABLE "CommissionEntry" ADD CONSTRAINT "CommissionEntry_currencyId_fkey"
  FOREIGN KEY ("currencyId") REFERENCES "Currency"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ─── 2. saleRateVnd + soldAt — CỘT CỦA DÒNG (E9, cấm dựng thực thể FxSale · E10) ───
-- Ngữ nghĩa 2 trạng thái tách bạch:
--   soldAt IS NOT NULL AND saleRateVnd IS NOT NULL ⇒ đã bán · VNĐ = grossAmount × saleRateVnd
--   soldAt IS NULL                                 ⇒ chưa bán · float (D32 · D84 H1) · CẤM quy VNĐ
ALTER TABLE "CommissionEntry" ADD COLUMN "saleRateVnd" DECIMAL(18, 6);
ALTER TABLE "CommissionEntry" ADD COLUMN "soldAt"      TIMESTAMP(3);

-- ─── 3. Index cho V5 buildSaleRateMap + counter unresolved ─────────────────────
--   • buildSaleRateMap(usdSaleRows): filter currencyId=<USD.id> AND soldAt IS NOT NULL
--   • counter unresolved: filter workspaceId scope · currencyId IS NULL OR soldAt IS NULL
CREATE INDEX "CommissionEntry_workspaceId_currencyId_soldAt_idx"
  ON "CommissionEntry" ("workspaceId", "currencyId", "soldAt");

-- ─── 4. Đo trạng thái dữ liệu hiện tại (D79 · pre-golive — chỉ log, không sửa) ───
DO $$
DECLARE
  cnt_total   INT;
  cnt_no_curr INT;
BEGIN
  SELECT COUNT(*) INTO cnt_total   FROM "CommissionEntry";
  SELECT COUNT(*) INTO cnt_no_curr FROM "CommissionEntry" WHERE "currencyId" IS NULL;
  RAISE NOTICE 'kt/K3b · CommissionEntry: total=%, currencyId IS NULL=% (D79 pre-golive: KHÔNG backfill; dòng cũ ở trạng thái float legacy)', cnt_total, cnt_no_curr;
END $$;
