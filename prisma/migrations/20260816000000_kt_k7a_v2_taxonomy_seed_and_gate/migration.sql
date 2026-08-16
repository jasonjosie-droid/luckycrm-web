-- K7a-v2 · DANH MỤC LỰA CHỌN (D98·D99·D100·D101a·D102)
-- Nạp hạt giống 11 kind từ sheet `Database` (CK Team NEWEST 1508.xlsx) + EXPENSE_CATEGORY.
--
-- Chuỗi việc:
-- 1) DROP hai unique index cũ (K3a) chỉ theo (kind, value) — không bao trọn parentValue.
-- 2) CREATE lại với COALESCE("parentValue", '') — luật SQL ≡ luật ứng dụng (feedback_sql_guard_index_same_law).
--    Bẫy Postgres: NULL != NULL trong unique thường ⇒ ACCOUNT_TYPE/JOB_TITLE (parentValue IS NULL) chèn trùng được.
--    Dùng COALESCE để mọi row global cùng kind, cùng cha (rỗng), cùng value ⇒ vẫn unique.
-- 3) Seed 117 dòng (11 kind × các nhánh) — giá trị đọc từ xlsx lúc cook, KHÔNG đọc file lúc chạy.
-- 4) Seed EXPENSE_CATEGORY: nhãn phổ thông ⇒ global; DISTINCT giá trị hiện có ⇒ GIỮ workspaceId gốc
--    (V7 · D89 miễn trừ RULE-2 CHỈ cho Currency; khoản chi là chuyện riêng của nhóm).
--
-- ⚠️ TOPUP_KIND ≡ Tiền Pay thực tế / Tiền Khuyến mãi (D57), nhưng Total Bonus = Total Ads − Total Pay (SUY RA · D31).
--    TOPUP_KIND CHỈ là nhãn phân loại dòng nạp; CẤM dùng làm nguồn Total Bonus.
-- ⚠️ WALLET_TYPE là nhãn trên hồ sơ offer (mạng affiliate trả hoa hồng vào loại ví nào),
--    KHÁC TreasuryAccount (nơi giữ tiền có số dư thật của nhóm · K9b). K9b không được gộp nhầm.

-- ======================================================================
-- 1) DROP unique index cũ (thay bằng bản COALESCE ở bước 2)
-- ======================================================================
DROP INDEX IF EXISTS "Taxonomy_kind_value_global_key";
DROP INDEX IF EXISTS "Taxonomy_workspaceId_kind_value_key";

-- ======================================================================
-- 2) CREATE unique index bao trọn parentValue (dùng COALESCE để NULL cùng cha)
-- ======================================================================
CREATE UNIQUE INDEX "Taxonomy_kind_parent_value_global_key"
  ON "Taxonomy" ("kind", COALESCE("parentValue", ''), "value")
  WHERE "workspaceId" IS NULL;

CREATE UNIQUE INDEX "Taxonomy_ws_kind_parent_value_key"
  ON "Taxonomy" ("workspaceId", "kind", COALESCE("parentValue", ''), "value")
  WHERE "workspaceId" IS NOT NULL;

-- ======================================================================
-- 3) Seed 11 kind × giá trị đọc từ xlsx (global)
-- ======================================================================
INSERT INTO "Taxonomy" ("workspaceId", "kind", "value", "parentValue", "order", "createdAt", "updatedAt") VALUES
-- STAGE (7 · D55)
  (NULL, 'STAGE', 'Research', NULL, 10, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'STAGE', 'Test', NULL, 20, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'STAGE', 'Vít', NULL, 30, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'STAGE', 'Tạm dừng', NULL, 40, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'STAGE', 'Dừng', NULL, 50, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'STAGE', 'Từ chối', NULL, 60, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'STAGE', 'Scam', NULL, 70, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
-- NICHE_MAJOR (3 · D54) — cha của NICHE_MINOR + CRITERIA
  (NULL, 'NICHE_MAJOR', 'Vật Lý', NULL, 10, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MAJOR', 'Số', NULL, 20, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MAJOR', 'Tài Chính', NULL, 30, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
-- NICHE_MINOR (18+18+8 = 44 · D52·D54, phân theo parentValue = giá trị NICHE_MAJOR)
  (NULL, 'NICHE_MINOR', 'Pet', 'Vật Lý', 10, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'House', 'Vật Lý', 20, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Mom & Baby', 'Vật Lý', 30, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Fashion', 'Vật Lý', 40, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Beauty', 'Vật Lý', 50, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Jewelry', 'Vật Lý', 60, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Health', 'Vật Lý', 70, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Outdoor', 'Vật Lý', 80, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Sports', 'Vật Lý', 90, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Food & Beverage', 'Vật Lý', 100, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Automotive', 'Vật Lý', 110, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Electronics', 'Vật Lý', 120, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Home & Garden', 'Vật Lý', 130, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Furniture', 'Vật Lý', 140, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Gifts', 'Vật Lý', 150, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Travel', 'Vật Lý', 160, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Hobby', 'Vật Lý', 170, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Other', 'Vật Lý', 180, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'AI', 'Số', 10, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Tools', 'Số', 20, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Hosting', 'Số', 30, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'SaaS', 'Số', 40, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Software', 'Số', 50, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Education', 'Số', 60, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Design', 'Số', 70, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Marketing', 'Số', 80, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'SEO', 'Số', 90, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'VPN', 'Số', 100, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Security', 'Số', 110, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Productivity', 'Số', 120, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Email', 'Số', 130, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Website Builder', 'Số', 140, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'E-commerce', 'Số', 150, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Mobile App', 'Số', 160, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Digital Product', 'Số', 170, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Other', 'Số', 180, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Casino', 'Tài Chính', 10, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Crypto', 'Tài Chính', 20, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Forex', 'Tài Chính', 30, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Prop Firm', 'Tài Chính', 40, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Investment', 'Tài Chính', 50, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Loan', 'Tài Chính', 60, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Insurance', 'Tài Chính', 70, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NICHE_MINOR', 'Other', 'Tài Chính', 80, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
-- COMMISSION_TYPE (7)
  (NULL, 'COMMISSION_TYPE', 'One Time', NULL, 10, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'COMMISSION_TYPE', 'Recurring', NULL, 20, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'COMMISSION_TYPE', 'Lifetime', NULL, 30, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'COMMISSION_TYPE', 'Hybrid', NULL, 40, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'COMMISSION_TYPE', 'CPA', NULL, 50, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'COMMISSION_TYPE', 'Revenue Share', NULL, 60, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'COMMISSION_TYPE', 'Other', NULL, 70, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
-- PAY_TERM (8)
  (NULL, 'PAY_TERM', 'Daily', NULL, 10, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'PAY_TERM', 'Weekly', NULL, 20, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'PAY_TERM', 'Monthly', NULL, 30, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'PAY_TERM', 'Net 15', NULL, 40, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'PAY_TERM', 'Net 30', NULL, 50, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'PAY_TERM', 'Net 45', NULL, 60, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'PAY_TERM', 'Net 60', NULL, 70, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'PAY_TERM', 'Other', NULL, 80, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
-- PPC_STATUS (5)
  (NULL, 'PPC_STATUS', 'Cho phép', NULL, 10, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'PPC_STATUS', 'Cho phép có điều kiện', NULL, 20, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'PPC_STATUS', 'Cấm Key thương hiệu', NULL, 30, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'PPC_STATUS', 'Cấm PPC', NULL, 40, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'PPC_STATUS', 'Chưa rõ', NULL, 50, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
-- NETWORK (16)
  (NULL, 'NETWORK', 'Trực tiếp', NULL, 10, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NETWORK', 'Impact', NULL, 20, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NETWORK', 'Awin', NULL, 30, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NETWORK', 'CJ', NULL, 40, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NETWORK', 'PartnerStack', NULL, 50, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NETWORK', 'Partnerize', NULL, 60, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NETWORK', 'Rakuten', NULL, 70, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NETWORK', 'ShareASale', NULL, 80, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NETWORK', 'FirstPromoter', NULL, 90, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NETWORK', 'Rewardful', NULL, 100, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NETWORK', 'Everflow', NULL, 110, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NETWORK', 'Refersion', NULL, 120, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NETWORK', 'Tune', NULL, 130, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NETWORK', 'Affise', NULL, 140, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NETWORK', 'GoAffPro', NULL, 150, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'NETWORK', 'Other', NULL, 160, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
-- CRITERIA (4+5+3 = 12 · D52·D54, phân theo parentValue)
--   Trend/Traffic/Advertiser lặp trên 3 nhánh — hợp lệ nhờ COALESCE index ở bước 2.
  (NULL, 'CRITERIA', 'Trend', 'Vật Lý', 10, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'CRITERIA', 'Traffic', 'Vật Lý', 20, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'CRITERIA', 'Advertiser', 'Vật Lý', 30, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'CRITERIA', 'VOA', 'Vật Lý', 40, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'CRITERIA', 'Trend', 'Số', 10, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'CRITERIA', 'Traffic', 'Số', 20, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'CRITERIA', 'Advertiser', 'Số', 30, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'CRITERIA', 'Recurring', 'Số', 40, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'CRITERIA', 'Enterprise Plan', 'Số', 50, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'CRITERIA', 'Trend', 'Tài Chính', 10, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'CRITERIA', 'Traffic', 'Tài Chính', 20, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'CRITERIA', 'Advertiser', 'Tài Chính', 30, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
-- WALLET_TYPE (11) — nhãn trên hồ sơ offer, KHÁC TreasuryAccount (K9b)
  (NULL, 'WALLET_TYPE', 'Local Bank', NULL, 10, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'WALLET_TYPE', 'PayPal', NULL, 20, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'WALLET_TYPE', 'Payoneer', NULL, 30, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'WALLET_TYPE', 'Wise', NULL, 40, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'WALLET_TYPE', 'Trust Wallet', NULL, 50, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'WALLET_TYPE', 'Binance', NULL, 60, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'WALLET_TYPE', 'OKX', NULL, 70, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'WALLET_TYPE', 'CoinEX', NULL, 80, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'WALLET_TYPE', 'MEXC', NULL, 90, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'WALLET_TYPE', 'ByBit', NULL, 100, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'WALLET_TYPE', 'Other', NULL, 110, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
-- TOPUP_KIND (2 · D57) — CẢNH BÁO: chỉ là nhãn phân loại dòng nạp;
--   Total Bonus = Total Ads − Total Pay (SUY RA · D31), CẤM dùng TOPUP_KIND làm nguồn Bonus.
  (NULL, 'TOPUP_KIND', 'Tiền Pay thực tế', NULL, 10, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'TOPUP_KIND', 'Tiền Khuyến mãi', NULL, 20, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
-- FUND_STATUS (2)
  (NULL, 'FUND_STATUS', 'Deposit', NULL, 10, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'FUND_STATUS', 'Refund', NULL, 20, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

-- ======================================================================
-- 4a) EXPENSE_CATEGORY nhãn phổ thông (V7 bước 1) — GLOBAL
--   Lương (D30b) + các nhãn ghi ở comment Expense.category.
-- ======================================================================
INSERT INTO "Taxonomy" ("workspaceId", "kind", "value", "parentValue", "order", "createdAt", "updatedAt") VALUES
  (NULL, 'EXPENSE_CATEGORY', 'Lương', NULL, 10, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'EXPENSE_CATEGORY', 'Nguyên liệu', NULL, 20, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'EXPENSE_CATEGORY', 'Chi phí Ads', NULL, 30, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'EXPENSE_CATEGORY', 'Chi phí khác', NULL, 40, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'EXPENSE_CATEGORY', 'Commission', NULL, 50, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

-- ======================================================================
-- 4b) EXPENSE_CATEGORY giá trị đang có trong dữ liệu (V7 bước 2) — GIỮ workspaceId GỐC
--   CẤM nạp global (D89 miễn trừ RULE-2 chỉ cho Currency).
--   ON CONFLICT DO NOTHING xử lý trường hợp trùng với nhãn phổ thông ở 4a.
--   Filter workspaceId IS NOT NULL: nếu có dòng Expense rác không mang workspaceId,
--   không nhân cơ hội biến nó thành global (rò từ vựng chéo nhóm — E12b).
-- ======================================================================
INSERT INTO "Taxonomy" ("workspaceId", "kind", "value", "parentValue", "order", "createdAt", "updatedAt")
  SELECT DISTINCT "workspaceId", 'EXPENSE_CATEGORY', "category", NULL, 100, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM "Expense"
  WHERE "category" <> '' AND "workspaceId" IS NOT NULL
  ON CONFLICT DO NOTHING;
