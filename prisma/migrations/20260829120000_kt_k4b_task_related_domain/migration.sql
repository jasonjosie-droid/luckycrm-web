-- §K4b-ACTPLAN · D295 (v iii) + D291 + D226 (2026-08-29 · Wave 3 M4)
--
-- Bối cảnh: PLAN §4.5 "Action Plan (K4b)" · MASTER approve Lối α (Task reuse
-- via relatedDomain field · Q_open-K4b-1 adjudicated to 4 scan surfaces
-- spy-hub · ads-scanner · traffic-analysis · cid-risk. Anomalies DROP
-- (tombstone since IA v2 · N2b · 2026-08-12 · D15 merged into /alerts).
-- Add-only nullable string column following existing "related-to" pattern
-- (`relatedCid String?` + `relatedCampaignId Int?`) at Task model
-- (prisma/schema.prisma:785).
--
-- Xem `plans/20260829-lkcrm-v2/PLAN.md` §4.5 + §5-K4b + `EXECUTOR_PROMPTS.md`
-- §K4b-ACTPLAN + `plans/_ship-reports/20260829-lkcrm-v2/SHIP_K4b-ACTPLAN.md`
-- (BƯỚC 0 RAW · Lối α rationale · MASTER adjudication ref).
--
-- Bất biến 0-delta (D203 · hai vế):
--   Vế 1 · Task hàng cũ — `relatedDomain` mặc định NULL sau ADD COLUMN;
--          không backfill, không sửa hàng cũ; task cũ vẫn hiển thị đầy đủ,
--          chỉ không có domain-plan chip count. Tenancy giữ nguyên qua
--          `assignedEmployee.workspace` filter (P2.b.3 hotfix comment
--          `src/lib/widget-data.ts:146` — Task chưa có workspaceId column
--          trực tiếp, defer P2.c).
--   Vế 2 · Task hàng mới với relatedDomain=NULL — chip đếm 0, empty-state
--          "Chưa có plan nào cho domain này". Task tạo qua POST không truyền
--          `relatedDomain` vẫn hợp lệ (nullable open string per Lối α · PLAN
--          §4.5 flexibility).
--
-- Chứng minh V0 (2026-08-29 · BƯỚC 0.6 grep):
--   `grep -nE "^model.*Plan\b|^model.*Action" prisma/schema.prisma` = 0 hit
--   (no naming collision · Lối β new bảng disproportionate);
--   `grep -rnE "task\.dueDate|taskRelatedDomain" tests/` = 0 hit (no landed
--   test scope-widen risk · D314 vế 2 satisfied).
--   ⇒ Scope migration: +1 cột · +1 index · 0 hàng update · 0 delta hàng cũ.
--
-- D079 destructive OK: LKCRM CHƯA golive, migration destructive được phép
-- nếu cần. Migration này KHÔNG destructive (chỉ ADD COLUMN + ADD INDEX
-- idempotent).
--
-- CẤM sửa migration cũ. File này chỉ THÊM cột + index trên Task, không đụng
-- bảng nào khác.

---------------------------------------------------------------
-- V1 · Task.relatedDomain (open nullable string · Lối α)
---------------------------------------------------------------

ALTER TABLE "Task" ADD COLUMN IF NOT EXISTS "relatedDomain" TEXT;

CREATE INDEX IF NOT EXISTS "Task_relatedDomain_idx" ON "Task"("relatedDomain");
