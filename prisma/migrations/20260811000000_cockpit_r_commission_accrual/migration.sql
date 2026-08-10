-- project-cockpit khối R vòng SỬA (2026-08-11) · commissionUsdAccrual (2 cột hoa hồng)
-- ═════════════════════════════════════════════════════════════════════════════
-- Jason chốt 2026-08-11 · Option C — HAI CỘT (không phải 1 cột gộp):
--   commissionUsd        = RECEIVED                        → TIỀN MẶT (cash)
--   commissionUsdAccrual = RECEIVED + APPROVED + PENDING   → DỒN TÍCH (accrual)  ← MỚI
--   DECLINED không vào cột nào (BILLING_CANON §4).
--
-- Vì sao HAI cột: W11 `queryTopProjects` chia commissionUsd cho `totalAdsUsd`
-- (accrual, DailyRollupByOffer.costUsd) — cash ÷ accrual = chéo hệ (§5). Vòng
-- ĐẦU khối R (405bf9f) chỉ dùng RECEIVED cho cả 2 mục đích ⇒ vi phạm §5 im
-- lặng. Guard `rollup-pipeline.test.mjs` không bắt vì canh biểu thức, không
-- canh ngữ nghĩa. Vòng SỬA thêm cột accrual và F5 bổ sung guard chống chéo hệ.
--
-- Lý do nghiệp vụ (Jason 11/08): NHẬP hoa hồng PENDING trong tháng để theo
-- dõi hiệu quả campaign · dự án · từng link ref. Gộp 1 cột là mất khả năng đó.
-- Khớp luật N4 "hai cột lãi" đã chốt 05/08.
--
-- Additive-only, default 0 (Decimal ≠ null), rollback = drop cột. Không cần
-- backfill script: `rollupDaily` là delete+insert idempotent ⇒ chạy lại rollup
-- cho khoảng ngày là điền số. Trước khi rollup lại: cột = 0 cho mọi dòng cũ.
-- ═════════════════════════════════════════════════════════════════════════════

ALTER TABLE "DailyRollupByOffer"
  ADD COLUMN IF NOT EXISTS "commissionUsdAccrual" DECIMAL(18, 6) NOT NULL DEFAULT 0;
