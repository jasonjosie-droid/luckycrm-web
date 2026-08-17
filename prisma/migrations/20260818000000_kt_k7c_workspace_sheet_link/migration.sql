-- K7c · D107 lớp 3 · Sheet đối chiếu per-workspace (D89 · D131).
--
-- CHỈ THÊM cột (D79 · schema chỉ mở rộng, không phá):
--   sheetId                     : ID của bản COPY `AffiliateOS.xlsx`. UNIQUE ⇒
--                                 hai nhóm dán trùng file bị chặn LÚC DÁN, không
--                                 đợi lúc ghi đè nhau. Chuẩn hoá qua
--                                 `extractSheetId(url)` trước khi lưu.
--   sheetLinkChangedAt          : V4b · D128c · timestamp đổi link. Cờ sống qua
--                                 reload (thuộc workspace, không phải state UI).
--   sheetLinkAlertDismissedAt   : timestamp bấm X để tắt cảnh báo. Điều kiện đỏ:
--                                 changedAt IS NOT NULL AND
--                                 (dismissedAt IS NULL OR dismissedAt < changedAt).
--
-- KHÔNG rollback, không migration phá — MASTER D138h + PLAN §5 K7c.

BEGIN;

ALTER TABLE "Workspace"
  ADD COLUMN "sheetId"                    TEXT,
  ADD COLUMN "sheetLinkChangedAt"         TIMESTAMP(3),
  ADD COLUMN "sheetLinkAlertDismissedAt"  TIMESTAMP(3);

CREATE UNIQUE INDEX "Workspace_sheetId_key" ON "Workspace"("sheetId");

COMMIT;
