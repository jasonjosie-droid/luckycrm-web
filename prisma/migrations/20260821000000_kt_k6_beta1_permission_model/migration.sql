-- K6-β1 · PERMISSION CONSOLE v2 · model per-user grant per-workspace (2026-08-21 · D44 · D170 · D171)
--
-- Bối cảnh: K6-α (b1d8e19 + 40d024e) ship registry client-safe 21 quyền + rbac-gate
-- 3 trục rời (D169). K6-β TÁCH BA (D170): β1 = model + hasPermission server + API
-- + default-by-role. β2 UI. β3 cleanup/mask/migrate ledger.
--
-- Khuôn: `FeatureGrant`/`FounderPowerGrant` — workspace-scoped, `grantedBy Int?`,
-- vắng hàng = TỪ CHỐI (§2.3 fail-safe). CẤM lấy `AiKeyGrant` (E31 · khác họ:
-- không có workspaceId, có `enabled Boolean` + `revokedAt`).
--
-- Khoá `(workspaceId, userId, permKey)` — §3.3 Grant scope PER-WORKSPACE; thiếu
-- workspaceId ⇒ leak chéo tenant. `@@index([workspaceId, userId])` bắt buộc
-- (V1 6-VẾ vế 6): mọi `hasPermission(session, permKey)` phân giải wsId + userId
-- rồi query — không index ⇒ full-table scan mọi request.
--
-- Ranh giới với hệ khoá cũ:
--   FeatureGrant (per-workspace) — nhóm làm việc bật/tắt CÔNG CỤ (D71 lớp 1).
--   FounderPowerGrant (per-workspace) — Mastermind thu quyền Founder.
--   Permission (per-workspace × per-USER) — PC v2 tick từng người (D71 lớp 2).
-- Ba bảng cùng khuôn, khác trục — CẤM gộp (D71 giữ 2 LỚP).

CREATE TABLE "Permission" (
  "id"          SERIAL       PRIMARY KEY,
  "workspaceId" INTEGER      NOT NULL,
  "userId"      INTEGER      NOT NULL,
  "permKey"     TEXT         NOT NULL,
  "grantedBy"   INTEGER,
  "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "Permission_workspaceId_fkey"
    FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,

  CONSTRAINT "Permission_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "Permission_ws_user_key_uidx"
  ON "Permission" ("workspaceId", "userId", "permKey");

CREATE INDEX "Permission_workspaceId_userId_idx"
  ON "Permission" ("workspaceId", "userId");
