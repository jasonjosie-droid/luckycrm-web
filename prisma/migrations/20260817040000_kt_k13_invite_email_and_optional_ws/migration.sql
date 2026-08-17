-- K13 · D120 · D121 · D122 — mời người theo thang vai + gửi email
-- D79 (chưa golive): migration phá huỷ OK, không backfill.
--
-- workspaceId → NULLABLE để diễn đạt chế độ 2 (D121c): "mời FOUNDER tự mở nhóm riêng".
-- email       → THÊM (D122c): cửa /accept-with-password chỉ mở khi email != null.

ALTER TABLE "Invite"
  ALTER COLUMN "workspaceId" DROP NOT NULL,
  ADD COLUMN  "email" TEXT;

CREATE INDEX "Invite_email_idx" ON "Invite"("email");
