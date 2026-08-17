-- K13-FIX-1 · D121c cổng "tự mở nhóm riêng" cho chế độ 2
-- D79 (chưa golive): chỉ THÊM, không backfill.
--
-- acceptedByUserId  = SOFT FK (khuôn contributorUserId K4) — CẤM @relation để xoá User
-- không cascade lịch sử lời mời.
-- openedWorkspaceId = dấu "invite này đã dùng để mở nhóm" — chỉ đọc khi workspaceId IS NULL.

ALTER TABLE "Invite"
  ADD COLUMN "acceptedByUserId"  INTEGER,
  ADD COLUMN "openedWorkspaceId" INTEGER;

CREATE INDEX "Invite_acceptedByUserId_openedWorkspaceId_idx"
  ON "Invite"("acceptedByUserId", "openedWorkspaceId");
