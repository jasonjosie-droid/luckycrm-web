-- K5a · D119 · D125a · D30b · D117(c) · MIGRATION HAI PHẦN
--
-- 1) THÊM cột `excludeFromFund` cho `Expense` (D30b · D117c hai cờ vuông góc).
--    - CHỈ THÊM cột + index (D79 · schema chỉ mở rộng, không phá).
--    - Cờ VUÔNG GÓC với `isPersonalAdvance` — CẤM gộp ở lớp truy vấn.
--    - Server chốt: `excludeFromFund=true` + category='Lương' ⇒ 400
--      (POST /api/treasury/expense).
--
-- 2) ĐỔI TÊN danh mục `Commission` → `Chia hoa hồng` (D125a):
--    - Cập nhật giá trị trong `Taxonomy` (kind='EXPENSE_CATEGORY').
--    - CASCADE dòng `Expense.category='Commission'` cũ (D125a ràng buộc ①③):
--        · Đăng ký REFERENCED_BY.EXPENSE_CATEGORY vừa mở ở
--          `src/lib/taxonomy/catalog-rules.mjs` — engine cascade byValue.
--        · Migration ở đây là VIỆC MỘT LẦN CHO DỮ LIỆU HIỆN CÓ. Không phải
--          bản thứ hai của cỗ máy đổi tên — engine sống trong code, migration
--          chỉ chạy 1 lần khi deploy (D125a ràng buộc ④).
--        · Ràng buộc ③ (phạm vi workspace): giá trị `Commission` hôm nay là
--          GLOBAL (workspaceId=NULL) từ seed K7a-v2 (order 50, migration
--          20260816000000). Cascade cập nhật MỌI workspace, TRỪ workspace có
--          override `Commission` riêng — nhánh EXISTS phía dưới.
--
-- Chạy trong 1 transaction để nửa chừng = rollback.

BEGIN;

-- ── 1. Thêm cột excludeFromFund + index ─────────────────────────────────
ALTER TABLE "Expense"
  ADD COLUMN "excludeFromFund" BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX "Expense_workspaceId_excludeFromFund_idx"
  ON "Expense" ("workspaceId", "excludeFromFund");

-- ── 2a. Đổi tên Taxonomy 'Commission' → 'Chia hoa hồng' ────────────────
-- CHỈ dòng GLOBAL đã seed (workspaceId IS NULL · kind='EXPENSE_CATEGORY').
-- Nếu workspace nào đã tự tạo `Commission` riêng thì GIỮ NGUYÊN — thuộc
-- override của họ, không nằm trong phạm vi rename này.
UPDATE "Taxonomy"
   SET "value" = 'Chia hoa hồng',
       "updatedAt" = CURRENT_TIMESTAMP
 WHERE "kind" = 'EXPENSE_CATEGORY'
   AND "value" = 'Commission'
   AND "workspaceId" IS NULL;

-- ── 2b. Cascade cho dòng Expense.category='Commission' ─────────────────
-- Cập nhật MỌI workspace, TRỪ workspace có override local `Commission`
-- riêng (workspaceId đó thuộc value nội bộ — không cascade).
--
-- LƯU Ý: sau bước 2a, override chỉ còn ở workspace-scoped rows (workspaceId
-- NOT NULL) mang value='Commission'. Đó là danh sách LOẠI TRỪ.
UPDATE "Expense"
   SET "category" = 'Chia hoa hồng',
       "updatedAt" = CURRENT_TIMESTAMP
 WHERE "category" = 'Commission'
   AND (
     "workspaceId" IS NULL
     OR "workspaceId" NOT IN (
       SELECT "workspaceId"
         FROM "Taxonomy"
        WHERE "kind" = 'EXPENSE_CATEGORY'
          AND "value" = 'Commission'
          AND "workspaceId" IS NOT NULL
     )
   );

COMMIT;
