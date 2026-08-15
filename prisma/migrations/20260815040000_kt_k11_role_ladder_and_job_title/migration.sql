-- KT K11 · CHUẨN HOÁ THANG VAI (D93 · D95 · D96)
--
-- 3 bậc FOUNDER > LEADER > STAFF + SYSTEM (trạng thái, không lưu).
-- Chức vụ tách khỏi thang: `Membership.jobTitleId` → `Taxonomy` `kind='JOB_TITLE'`.
-- D79: chưa golive ⇒ UPDATE phá huỷ hàng loạt là chấp nhận, không cần backfill phức tạp.

-- 1) Cột mới: Membership.jobTitleId (nullable, back-relation ở Taxonomy).
ALTER TABLE "Membership" ADD COLUMN "jobTitleId" INTEGER;
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_jobTitleId_fkey"
  FOREIGN KEY ("jobTitleId") REFERENCES "Taxonomy"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "Membership_jobTitleId_idx" ON "Membership"("jobTitleId");

-- 2) Hạt giống chức vụ (5 giá trị, global — D89 khuôn Currency).
INSERT INTO "Taxonomy" ("workspaceId", "kind", "value", "order", "active", "updatedAt")
VALUES
  (NULL, 'JOB_TITLE', 'Media Buyer', 10, TRUE, NOW()),
  (NULL, 'JOB_TITLE', 'Researcher',  20, TRUE, NOW()),
  (NULL, 'JOB_TITLE', 'Accountant',  30, TRUE, NOW()),
  (NULL, 'JOB_TITLE', 'Intern',      40, TRUE, NOW()),
  (NULL, 'JOB_TITLE', 'Viewer',      50, TRUE, NOW());

-- 3) UPDATE User.role — bảng ánh xạ D95.
UPDATE "User" SET "role" = 'FOUNDER' WHERE "role" IN ('OWNER', 'ADMIN');
UPDATE "User" SET "role" = 'LEADER'  WHERE "role" = 'MANAGER';
UPDATE "User" SET "role" = 'STAFF'   WHERE "role" IN ('MEMBER', 'MEDIA_BUYER', 'VIEWER');

-- 4) UPDATE Membership.role — cùng bảng ánh xạ. Membership.jobTitleId
--    sẽ được gán bên dưới cho ai từng mang MEDIA_BUYER hoặc VIEWER.
UPDATE "Membership" SET "jobTitleId" = (SELECT "id" FROM "Taxonomy"
    WHERE "kind" = 'JOB_TITLE' AND "value" = 'Media Buyer' AND "workspaceId" IS NULL LIMIT 1)
  WHERE "role" = 'MEDIA_BUYER';
UPDATE "Membership" SET "jobTitleId" = (SELECT "id" FROM "Taxonomy"
    WHERE "kind" = 'JOB_TITLE' AND "value" = 'Viewer' AND "workspaceId" IS NULL LIMIT 1)
  WHERE "role" = 'VIEWER';
UPDATE "Membership" SET "role" = 'FOUNDER' WHERE "role" IN ('OWNER', 'ADMIN');
UPDATE "Membership" SET "role" = 'LEADER'  WHERE "role" = 'MANAGER';
UPDATE "Membership" SET "role" = 'STAFF'   WHERE "role" IN ('MEMBER', 'MEDIA_BUYER', 'VIEWER');

-- 5) UPDATE Invite.invitedRole (mã mời).
UPDATE "Invite" SET "invitedRole" = 'FOUNDER' WHERE "invitedRole" IN ('OWNER', 'ADMIN');
UPDATE "Invite" SET "invitedRole" = 'LEADER'  WHERE "invitedRole" = 'MANAGER';
UPDATE "Invite" SET "invitedRole" = 'STAFF'   WHERE "invitedRole" IN ('MEMBER', 'MEDIA_BUYER', 'VIEWER');

-- 6) UPDATE Department.roleDefault.
UPDATE "Department" SET "roleDefault" = 'FOUNDER' WHERE "roleDefault" IN ('OWNER', 'ADMIN');
UPDATE "Department" SET "roleDefault" = 'LEADER'  WHERE "roleDefault" = 'MANAGER';
UPDATE "Department" SET "roleDefault" = 'STAFF'   WHERE "roleDefault" IN ('MEMBER', 'MEDIA_BUYER', 'VIEWER');

-- 7) UPDATE Employee.role.
UPDATE "Employee" SET "role" = 'FOUNDER' WHERE "role" IN ('OWNER', 'ADMIN');
UPDATE "Employee" SET "role" = 'LEADER'  WHERE "role" = 'MANAGER';
UPDATE "Employee" SET "role" = 'STAFF'   WHERE "role" IN ('MEMBER', 'MEDIA_BUYER', 'VIEWER');

-- 8) V7 · MailResourceAssignment.assignedRole — đổi nhãn OWNER → FOUNDER (LEADER/STAFF/DEPT giữ).
UPDATE "MailResourceAssignment" SET "assignedRole" = 'FOUNDER' WHERE "assignedRole" = 'OWNER';

-- 9) FounderPowerGrant.powerKey — key `member.invite.member` (từ P8) đổi tên khớp bảng D95.
UPDATE "FounderPowerGrant" SET "powerKey" = 'member.invite.staff' WHERE "powerKey" = 'member.invite.member';

-- 10) Cập nhật default ở schema đã áp; các bản ghi cũ không nhắc `role` (ai đó tạo Membership/User/Invite/Department không truyền `role`) sẽ nhận 'STAFF'/'STAFF' theo default mới.
