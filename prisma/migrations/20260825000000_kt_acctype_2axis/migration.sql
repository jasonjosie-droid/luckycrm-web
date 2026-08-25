-- §ACCTYPE-2AXIS · D260 + D257 + D223 (2026-08-25)
--
-- Bối cảnh: D255 (25/08) chốt "trục trách nhiệm thanh toán là thuộc tính của
-- GIÁ TRỊ Loại TK trong Taxonomy" — bị D260 (25/08) ĐẢO cùng ngày: hai tài
-- khoản cùng loại kỹ thuật vẫn có thể mang trách nhiệm khác nhau, nên trục
-- phải sống ở TÀI KHOẢN, không ở Taxonomy. Xem `plans/_standing/intent/
-- D-data.md D260` và EXECUTOR_PROMPTS.md SỬA PROMPT-2 (dòng 14134).
--
-- Khối này làm ba việc, cùng một transaction (Prisma migrate wrap):
--   V1  · thêm cột GoogleAdsAccount.payResponsibility + backfill 3 nhóm
--        theo accountType CŨ (Ngưỡng · Invoice/Thường/MCC · NULL).
--   V2a · gộp giá trị Loại TK: đổi tên `Thường` → `TKCN` tại chỗ (giữ id ·
--        order · active); soft-delete row `Ngưỡng` (còn tham chiếu lịch sử,
--        panel đã khai luật soft-delete).
--   V2b · di trú CID + topup: `accountType IN ('Ngưỡng','Thường')` → `'TKCN'`
--        trên cả `GoogleAdsAccount` và `CampaignTopup`; đổi `@default` sang
--        `'TKCN'`.
--
-- Bất biến 0-delta (D203 · hai vế):
--   Vế 1 · CID có accountType khai rõ ('Ngưỡng' hôm nay) → Bonus trước ≡ sau.
--   Vế 2 · CID có accountType NULL → Bonus trước = trống (writer bỏ qua vì
--          `null !== 'Ngưỡng'`); sau = có số (D223 · payResponsibility =
--          'Ngưỡng' cho nhóm này) — CỐ Ý, khai ra ở ship report DoD 19.
--
-- Chứng minh V0 (2026-08-25 · HEAD f138be58 · prod luckycrm-prod-sgp1):
--   V0-1b · GoogleAdsAccount: 105 'Ngưỡng' · 50 NULL · 0 (Thường|Invoice|MCC)
--   V0-1c · CampaignTopup:    1 'Ngưỡng' · 1 'Invoice' · 0 khác
--   V0-2a · 0 chuỗi lạ ngoài Taxonomy
--   V0-3a · 1 tháng gộp: (USDT · ws3 · 2026-08) rate Ngưỡng = TKCN = 28254.55
--   ⇒ Scope migration: +cột · +50 backfill NULL · 105 CID rename · 1 topup rename ·
--     1 Taxonomy rename · 1 Taxonomy soft-delete · 0 delta rate.
--
-- CẤM sửa migration cũ (SỬA PROMPT-1): file này KHÔNG đụng bất kỳ migration
-- đã áp nào. Đổi tên giá trị Loại TK trong seed cũ = lệch checksum Prisma.

---------------------------------------------------------------
-- V1 · GoogleAdsAccount.payResponsibility
---------------------------------------------------------------

ALTER TABLE "GoogleAdsAccount" ADD COLUMN "payResponsibility" TEXT;

-- V1-backfill · nhóm 1: accountType = 'Ngưỡng' → 'Ngưỡng'
-- (hôm nay ads-cost.ts:268 ghi Bonus cho nhóm này — giữ hành vi)
UPDATE "GoogleAdsAccount"
   SET "payResponsibility" = 'Ngưỡng'
 WHERE "accountType" = 'Ngưỡng';

-- V1-backfill · nhóm 2: accountType IN ('Invoice','Thường','MCC') → 'Thanh Toán Đầy Đủ'
-- (V0-1b: 0 CID prod ở nhóm này hôm nay; câu này để lo cho khi Jason thêm sau)
UPDATE "GoogleAdsAccount"
   SET "payResponsibility" = 'Thanh Toán Đầy Đủ'
 WHERE "accountType" IN ('Invoice', 'Thường', 'MCC');

-- V1-backfill · nhóm 3 (D223): accountType NULL/rỗng → 'Ngưỡng' theo mặc định
-- 🟥 Vế 2 của 0-delta — Bonus BẮT ĐẦU được ghi cho 50 CID này (V0-1b · ws1).
-- Ship report DoD 19 khai: số CID + tổng Bonus mới xuất hiện.
UPDATE "GoogleAdsAccount"
   SET "payResponsibility" = 'Ngưỡng'
 WHERE "accountType" IS NULL OR "accountType" = '';

---------------------------------------------------------------
-- V2a · Taxonomy: rename 'Thường' → 'TKCN' + soft-delete 'Ngưỡng'
---------------------------------------------------------------

-- Rename tại chỗ (giữ id · order · active) — SỬA PROMPT-1 chốt không tạo hàng mới.
-- V0-1a xác nhận: 4 hàng global, order 1·2·3·4 (Ngưỡng · Invoice · Thường · MCC).
UPDATE "Taxonomy"
   SET "value" = 'TKCN', "updatedAt" = CURRENT_TIMESTAMP
 WHERE "kind" = 'ACCOUNT_TYPE' AND "value" = 'Thường';

-- Soft-delete 'Ngưỡng' — nó không còn là Loại TK (trục trách nhiệm hoá cột account).
-- Giữ row để tham chiếu lịch sử (comment, changelog); panel đã khai luật soft-delete.
UPDATE "Taxonomy"
   SET "active" = false, "updatedAt" = CURRENT_TIMESTAMP
 WHERE "kind" = 'ACCOUNT_TYPE' AND "value" = 'Ngưỡng';

---------------------------------------------------------------
-- V2b · GoogleAdsAccount + CampaignTopup: gộp Ngưỡng+Thường → TKCN
---------------------------------------------------------------

-- ⚠ THỨ TỰ QUAN TRỌNG: chạy SAU V1-backfill vì backfill đọc accountType CŨ.
-- V0-1b: 105 CID 'Ngưỡng' + 0 CID 'Thường' → 105 CID đổi.
UPDATE "GoogleAdsAccount"
   SET "accountType" = 'TKCN'
 WHERE "accountType" IN ('Ngưỡng', 'Thường');

-- V0-1c: 1 dòng 'Ngưỡng' + 0 'Thường' → 1 dòng đổi.
UPDATE "CampaignTopup"
   SET "accountType" = 'TKCN'
 WHERE "accountType" IN ('Ngưỡng', 'Thường');

-- @default 'Ngưỡng' → 'TKCN' (đối xứng schema.prisma:1769).
ALTER TABLE "CampaignTopup" ALTER COLUMN "accountType" SET DEFAULT 'TKCN';
