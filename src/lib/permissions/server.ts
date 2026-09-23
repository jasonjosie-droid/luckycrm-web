// K6-β1 · V2 · CỬA SERVER cho PC v2 · HAI CỬA HAI TÊN (D44 · D170 · D171)
// §HF-GRANT-MODEL · V1 (D183·D184 · 22/08): bỏ merge default-by-role. Quyền
// hiệu dụng nay = CHỈ hàng `Permission` (SYSTEM bypass GIỮ NGUYÊN). Xem chi
// tiết trong `computeEffectivePermissions` bên dưới.
//
// Ranh giới HAI CỬA (§5 ARCHITECTURE_CONTRACT · D171 · K14z-γ-1b khuôn
// checkApiRole/checkApiRoleForWorkspace):
//   registry.ts (K6-α)  = CỬA CLIENT-SAFE (0 Prisma/auth/db) — nav, PC UI matrix
//   server.ts (này)     = CỬA SERVER — tra Permission bảng + Membership + phiên
// Miền có Prisma ⇒ CẤM barrel gộp (nợ `treasury/index.ts` đã cắn — §5).
//
// HAI TÊN, KHÔNG optional wsId (D171 · MASTER phán lối C sau ACK câu 7):
//   hasPermission(session, permKey)              — wsId TỪ PHIÊN
//   hasPermissionForWorkspace(session, permKey, wsId) — wsId TỪ CALLER, tự
//     kiểm Membership(userId, wsId) TRƯỚC khi tra quyền. Lý do: ca Founder
//     đa workspace (L11 câu 16 · fail-safe "vắng hàng" KHÔNG cứu — hàng B
//     tồn tại thật khi phiên đang ở A).
// `wsId?` optional bị LOẠI vì chữ ký mà mô hình bảo mật đổi theo có/không
// truyền tham số = call-site không thấy được (D171 · §2.3 luật ÂM tối
// thượng).
//
// PERF-01α/β khuôn (auth.ts:66 hasWsRole): mọi cửa wrap `cache()` — N lần
// hỏi trong cùng render tree = 1 lookup (D163 vé 6).
//
// §HF-GRANT-MODEL · V1 · CHỈ-GRANT (D183·D184):
//   Trước hotfix: `set = defaults ∪ Permission-rows` (phép hợp).
//   Sau hotfix:   `set = Permission-rows` (chỉ đọc bảng).
//   Vắng hàng = TỪ CHỐI (§2.3) áp đồng đều mọi bậc — D75 có tác dụng thật
//   (Mastermind bỏ tick Founder ⇒ quyền mất). Bù lại: 4 điểm gắn seed
//   (accept · accept-with-password · members POST · members PATCH) tạo/reset
//   hàng `Permission` khi tạo membership / đổi vai (V4 · `seed.mjs`).
//   SYSTEM bypass GIỮ NGUYÊN (D75 · Mastermind); fail-safe `!wsRole ⇒ rỗng`
//   GIỮ NGUYÊN (vắng bản ghi cấp quyền cho workspace này).

import 'server-only';

import { cache } from 'react';
import { prisma } from '../db';
import type { Session, Role } from '../auth';
import { getEffectiveRole } from '../auth';
import {
  isPermissionKey,
  PERMISSIONS_ALL,
  type PermissionKey,
} from './registry';

// Chuỗi wsRole thô từ Membership.role có thể là bất kỳ 3 bậc STAFF/LEADER/
// FOUNDER (K11 · role-rank.mjs). Chuẩn hoá về Role hợp lệ hoặc null (bậc lạ
// = hỏng-đóng · role-rank.mjs V1b).
function coerceRole(raw: string | null): Role | null {
  if (raw === 'STAFF' || raw === 'LEADER' || raw === 'FOUNDER') return raw;
  return null;
}

// Nạp hàng Permission per (workspaceId, userId), lọc permKey lạ (registry là
// nguồn duy nhất). Trả Set để tra O(1).
async function loadGrantedRows(
  wsId: number,
  userId: number,
): Promise<Set<PermissionKey>> {
  const rows = await prisma.permission.findMany({
    where: { workspaceId: wsId, userId },
    select: { permKey: true },
  });
  const set = new Set<PermissionKey>();
  for (const r of rows) {
    if (isPermissionKey(r.permKey)) set.add(r.permKey);
  }
  return set;
}

// §HF-GRANT-MODEL · V1 · Quyền hiệu dụng = CHỈ hàng Permission (D183·D184).
// Không còn merge với `ROLE_DEFAULT_GRANTS` — bảng đó thành BẢNG SEED, được
// `seed.mjs` + 4 điểm gắn seed đọc lúc tạo/đổi vai (V4). Ở đây chỉ đọc
// database — vắng hàng = TỪ CHỐI (§2.3), áp đồng đều mọi bậc.
async function computeEffectivePermissions(
  session: Session,
  wsId: number,
  wsRole: Role | null,
): Promise<Set<PermissionKey>> {
  if (session.isElevated) {
    // SYSTEM bypass · §2.3 luật ÂM tối thượng · KHÔNG hàng dữ liệu · D75.
    return new Set<PermissionKey>(PERMISSIONS_ALL);
  }
  if (!wsRole) {
    // Không có wsRole hợp lệ = TỪ CHỐI (fail-safe · vắng bản ghi cấp quyền).
    return new Set<PermissionKey>();
  }
  // D183·D184 · chỉ đọc hàng Permission (bỏ union với default-by-role).
  return loadGrantedRows(wsId, session.sub);
}

// ─── CỬA 1 · hasPermission(session, permKey) — wsId TỪ PHIÊN ────────────
//
// Phân giải wsId qua getEffectiveRole (auth.ts:52 · resolveEffectiveWorkspaceId).
// CẤM nhận wsId từ caller (§2.3 luật ÂM tối thượng) — dùng CỬA 2 nếu cần
// wsId ngoài.
export const hasPermission = cache(async (
  session: Session,
  permKey: PermissionKey,
): Promise<boolean> => {
  if (session.isElevated) return true;
  const { wsId, wsRole } = await getEffectiveRole(session);
  if (!wsId) return false; // fail-safe · thiếu workspace = TỪ CHỐI
  const set = await computeEffectivePermissions(session, wsId, coerceRole(wsRole));
  return set.has(permKey);
});

// ─── CỬA 2 · hasPermissionForWorkspace(session, permKey, wsId) ──────────
//
// Nhận wsId ngoài (VD từ URL param `/api/workspaces/[id]/...`). Tự kiểm
// Membership(userId, wsId) TRƯỚC KHI tra quyền — D171 · V5 sàn ⑦.
// Ca ĐA WORKSPACE: user grant thật ở ws B (Founder), không ở ws A (không
// membership); gọi ForWorkspace(wsId=B) khi phiên ở A ⇒ TỪ CHỐI (Membership
// check chặn); fail-safe "vắng hàng" KHÔNG cứu (hàng B tồn tại thật).
//
// SYSTEM vẫn bypass (K13 · D45 — Mastermind vượt biên workspace). Wrap
// `cache()` với args primitive (khuôn checkApiRoleForWorkspace auth.ts:149-
// 151) ⇒ tra Membership lần thứ hai trong cùng request = 0 query thêm.
export const hasPermissionForWorkspace = cache(async (
  session: Session,
  permKey: PermissionKey,
  wsId: number,
): Promise<boolean> => {
  if (session.isElevated) return true;
  if (!Number.isInteger(wsId) || wsId <= 0) return false;
  const membership = await prisma.membership.findUnique({
    where: { userId_workspaceId: { userId: session.sub, workspaceId: wsId } },
    select: { role: true },
  });
  if (!membership) return false; // Không membership tại wsId = TỪ CHỐI
  const set = await computeEffectivePermissions(
    session,
    wsId,
    coerceRole(membership.role),
  );
  return set.has(permKey);
});

// ─── CỬA 3 · getGrantedPermissions(session) — β2 tiêu thụ ma trận ───────
//
// Trả FULL list quyền hiệu dụng của user tại workspace hiện tại (từ phiên).
// β2 UI dùng để vẽ ma trận (biết ô nào tick sẵn). Nếu β2 cần bản URL-scoped
// ⇒ thêm `getGrantedPermissionsForWorkspace(session, wsId)` cùng khuôn cửa
// 2 (β2 tự cook · YAGNI · chưa có consumer).
export const getGrantedPermissions = cache(async (
  session: Session,
): Promise<PermissionKey[]> => {
  if (session.isElevated) return [...PERMISSIONS_ALL];
  const { wsId, wsRole } = await getEffectiveRole(session);
  if (!wsId) return [];
  const set = await computeEffectivePermissions(session, wsId, coerceRole(wsRole));
  return [...set];
});
