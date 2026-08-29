-- §K3a-ACT-CORE · D308 (2026-08-29 · MULTI:2 data+permissions) — ActivityEvent
--
-- Bối cảnh: D297 (staff activity log reported to Founder) + D301 MULTI:4 (contract
-- v1) + D307 MULTI:2 (no staff notice; 3-month retention) sinh nhu cầu bảng SỐNG
-- cho sự kiện CÔNG VIỆC. D308 (29/08 · Jason chốt Lối A qua AskUserQuestion) khai
-- đường ingest: envelope extend (LPP · records path khuôn D288) + LKCRM hooks
-- (audit-read cho sự kiện quyền · KHÔNG dual-write).
--
-- Xem `plans/_standing/intent/D-data.md` (D308 body) + PLAN §5-K3a + §4.1
-- (ActivityEvent shape) + EXECUTOR_PROMPTS.md §K3a.
--
-- Bất biến 0-delta (D203 · hai vế):
--   Vế 1 · Bảng ActivityEvent MỚI — 0 hàng migration, 0 backfill (activity chỉ
--          ghi từ sự kiện MỚI sau migration, không lấp sự kiện cũ).
--   Vế 2 · Workspace giữ nguyên — chỉ thêm 1 relation ảo Prisma-side (không
--          cột mới trên Workspace table).
--
-- D079 destructive OK: LKCRM CHƯA golive, migration destructive được phép nếu
-- cần. Migration này KHÔNG destructive (chỉ CREATE TABLE mới).
--
-- CẤM sửa migration cũ. File này chỉ TẠO bảng mới.

---------------------------------------------------------------
-- V1 · ActivityEvent
---------------------------------------------------------------

CREATE TABLE "ActivityEvent" (
    "id"          SERIAL       PRIMARY KEY,
    "workspaceId" INTEGER      NOT NULL,
    "actorUserId" INTEGER,
    "source"      TEXT         NOT NULL,
    "type"        TEXT         NOT NULL,
    "targetKind"  TEXT,
    "targetRef"   TEXT,
    "payloadJson" TEXT,
    "serverTime"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "extTime"     TIMESTAMP(3),
    "dedupeKey"   TEXT         NOT NULL,
    "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ActivityEvent_workspace_fkey"
        FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- @@unique([workspaceId, dedupeKey]) · D141 khuôn — Prisma P2002 ⇒ skip + count
-- tại upsertEnvelope activityEvents branch (không throw).
CREATE UNIQUE INDEX "ActivityEvent_workspaceId_dedupeKey_key"
    ON "ActivityEvent" ("workspaceId", "dedupeKey");

-- Query pattern chính (K3c UI · RULE-4 orderBy tất định · D211): filter theo
-- workspace + sort theo serverTime DESC (nhật ký mới nhất trước).
CREATE INDEX "ActivityEvent_workspaceId_serverTime_idx"
    ON "ActivityEvent" ("workspaceId", "serverTime");

-- Query pattern per actor (K3c filter "theo Staff"): filter theo (ws, actor).
CREATE INDEX "ActivityEvent_workspaceId_actorUserId_serverTime_idx"
    ON "ActivityEvent" ("workspaceId", "actorUserId", "serverTime");

-- Query pattern per type (K3c filter theo kind): filter theo (ws, type).
CREATE INDEX "ActivityEvent_workspaceId_type_serverTime_idx"
    ON "ActivityEvent" ("workspaceId", "type", "serverTime");
