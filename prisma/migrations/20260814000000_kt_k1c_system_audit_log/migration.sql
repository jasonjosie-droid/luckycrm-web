-- KT K1c · SỔ NHẬT KÝ MASTERMIND (D61 · D78 · D79 · 2026-08-14)
--
-- Bối cảnh: chuỗi requireSystem → recordProbe → audit() → prisma.auditLog.create
-- ghi tên trang Mastermind-only (targetId) vào `AuditLog` chung mỗi lần bị dò.
-- D78 mở `/audit-log` cho FOUNDER ⇒ Founder mở nhật ký là đọc được danh sách trang
-- ẩn ⇒ vỡ D45 ("Founder không được biết Mastermind tồn tại"). K1c tách sổ.
--
-- Thiết kế: bảng RIÊNG (không dùng cột cờ trên `AuditLog`) — bảo đảm mang tính
-- CẤU TRÚC: `/audit-log` gate FOUNDER chỉ được cấp quyền đọc `AuditLog`; kể cả
-- quên một điều kiện lọc trong page/query, bảng riêng cũng không lộ.
--
-- V3 · D79 (Jason chốt L18 · 14/08 giữa phiên cook): LKCRM & LPP CHƯA GOLIVE,
-- dữ liệu hiện tại KHÔNG QUAN TRỌNG ⇒ CHỈ XOÁ, KHÔNG CHUYỂN lịch sử. Giữ bước
-- DELETE vì dòng cũ còn ở `AuditLog` thì Founder mở là thấy tên route ẩn ngay.

-- ─── V1 · CREATE TABLE SystemAuditLog (shape hệt AuditLog + 3 index) ─────────
CREATE TABLE "SystemAuditLog" (
  "id"         SERIAL       PRIMARY KEY,
  "userId"     INTEGER,
  "userEmail"  TEXT,
  "action"     TEXT         NOT NULL,
  "target"     TEXT,
  "targetId"   TEXT,
  "metaJson"   TEXT,
  "ipAddress"  TEXT,
  "createdAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "SystemAuditLog_action_idx"    ON "SystemAuditLog"("action");
CREATE INDEX "SystemAuditLog_userId_idx"    ON "SystemAuditLog"("userId");
CREATE INDEX "SystemAuditLog_createdAt_idx" ON "SystemAuditLog"("createdAt");

-- ─── V3 · DELETE các bản ghi ACCESS.RESTRICTED_ROUTE cũ khỏi AuditLog ────────
-- D79: không chuyển sang SystemAuditLog, xoá thẳng. Từ commit này trở đi, writer
-- audit() sẽ tự route action đó vào SystemAuditLog (audit.ts:26-27).
DELETE FROM "AuditLog" WHERE "action" = 'ACCESS.RESTRICTED_ROUTE';
