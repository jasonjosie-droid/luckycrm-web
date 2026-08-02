-- go-live-3f X1a: drop permission matrix dead code.
-- Reason: ROLE_DEFAULTS chỉ có key legacy (OWNER/ADMIN/MANAGER/MEDIA_BUYER/VIEWER)
-- → sau P8 role migration (FOUNDER/LEADER/MEMBER) resolvePermissionsForEmployee
-- trả về 0 permissions cho mọi Employee. Jason chốt 3-tier + canViewTeam đủ.
-- Không có site nào enforce bằng hasPermission() → drop cả 3 bảng an toàn.

DROP TABLE IF EXISTS "EmployeePermission" CASCADE;
DROP TABLE IF EXISTS "DepartmentPermission" CASCADE;
DROP TABLE IF EXISTS "Permission" CASCADE;
