// K6-β1 · V4 · API /api/permissions · PC v2 backend (D44 · D170 · D171)
//
// Cửa: LEADER+ (D44 · "PC hiện từ LEADER trở lên"). Dùng `checkApiRole`
// (auth.ts:128 · §2.3 helper TỪ CHỐI trực tiếp) — CẤM inline gate (K14z-β/γ
// vừa dọn xong).
//
// GET     — trả ma trận quyền hiệu dụng của workspace hiện tại (β2 tiêu thụ).
// POST    — cấp `(userId, permKey)` cho workspace hiện tại.
// DELETE  — thu.
//
// 🟥 DELEGATION (D44 · §3.3): người cấp CHỈ cấp được thứ CHÍNH MÌNH có. Kiểm
// ở MÁY CHỦ qua `hasPermission(session, permKey)` — tin client là lỗ leo
// thang. Vi phạm ⇒ 403 với `reason: 'delegation-scope'` (máy đọc được).
//
// 🟥 PER-WORKSPACE tuyệt đối (§3.3): `workspaceId` phân giải TỪ PHIÊN qua
// `getEffectiveRole(session)`. CẤM nhận từ body/query — lỗ leo thang chéo
// tenant (§2.3 luật ÂM tối thượng · "hệ này đã phải vá đúng lỗ đó một lần").
//
// 🟥 `grantedBy` = session.sub (D44 "label ai cấp"). CẤM nhận từ body — client
// khai grantedBy giả = mất giá trị label.
//
// 🟥 CẤM tự cấp leo thang: caller.hasPermission('X') = false ⇒ không cấp
// được 'X' cho bất kỳ ai, kể cả chính mình. Chặn ngay ở delegation check
// (khoá mình chưa có ⇒ 403 sớm). Không có đường tự-cấp bypass — có lối tắt
// SYSTEM bypass CÓ Ý (D45 · Mastermind toàn quyền), nhưng SYSTEM đi vào PC
// v2 qua trạng thái nâng quyền tạm (D68), không qua route này với tư cách
// người thường.

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { checkApiRole, getEffectiveRole } from '@/lib/auth';
import { audit } from '@/lib/audit';
import {
  isPermissionKey,
  PERMISSIONS_ALL,
  type PermissionKey,
} from '@/lib/permissions/registry';
import {
  hasPermission,
  getGrantedPermissions,
} from '@/lib/permissions/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Parse + validate `(userId, permKey)` — dùng chung POST/DELETE, tránh
// 5 dup block nội file (POST/DELETE đối xứng). Trả `{ok:true, ...}` hoặc
// `{ok:false, resp}` — mệnh đề THỨ TỰ vẫn khoá: caller gọi hàm này TRƯỚC
// prisma.permission.upsert/deleteMany (V5 sàn ④ · P4c).
type ParsedInput =
  | { ok: true; targetUserId: number; permKey: PermissionKey }
  | { ok: false; resp: Response };

function parseTargetInput(raw: { userId: unknown; permKey: unknown }): ParsedInput {
  const targetUserId = Number(raw.userId);
  const permKey = String(raw.permKey || '');
  if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
    return {
      ok: false,
      resp: NextResponse.json({ ok: false, error: 'bad-user' }, { status: 400 }),
    };
  }
  if (!isPermissionKey(permKey)) {
    return {
      ok: false,
      resp: NextResponse.json(
        { ok: false, error: 'bad-perm-key', permKey },
        { status: 400 },
      ),
    };
  }
  return { ok: true, targetUserId, permKey };
}

// ─── GET /api/permissions ─────────────────────────────────────────────────
// Trả matrix cho ma trận UI (β2). Cấu trúc:
//   {
//     ok, wsId,
//     permKeys: PermissionKey[],        // 21 khoá (registry K6-α)
//     callerGranted: PermissionKey[],   // quyền hiệu dụng của caller — β2
//                                         // dùng để disable ô caller không
//                                         // được uỷ quyền (delegation scope)
//     members: [{ userId, name, email, role, grants: [{ permKey, grantedBy }] }]
//   }
// β2 tự tính `defaults ∪ grants` và so `callerGranted` để chọn ô UI mở/khoá
// (D62 ẩn ô ngoài thẩm quyền — thuộc β2).
export async function GET() {
  const guard = await checkApiRole('LEADER');
  if (guard instanceof Response) return guard;
  const session = guard;

  const { wsId } = await getEffectiveRole(session);
  if (!wsId) {
    return NextResponse.json(
      { ok: false, error: 'no-workspace' },
      { status: 400 },
    );
  }

  const [memberships, grants, callerGranted] = await Promise.all([
    prisma.membership.findMany({
      where: { workspaceId: wsId },
      select: {
        userId: true,
        role: true,
        user: { select: { name: true, email: true } },
      },
      orderBy: { userId: 'asc' },
    }),
    prisma.permission.findMany({
      where: { workspaceId: wsId },
      select: { userId: true, permKey: true, grantedBy: true },
    }),
    getGrantedPermissions(session),
  ]);

  const grantsByUser = new Map<
    number,
    Array<{ permKey: string; grantedBy: number | null }>
  >();
  for (const g of grants) {
    const arr = grantsByUser.get(g.userId) ?? [];
    arr.push({ permKey: g.permKey, grantedBy: g.grantedBy });
    grantsByUser.set(g.userId, arr);
  }

  return NextResponse.json({
    ok: true,
    wsId,
    permKeys: [...PERMISSIONS_ALL],
    callerGranted,
    members: memberships.map((m) => ({
      userId: m.userId,
      name: m.user.name,
      email: m.user.email,
      role: m.role,
      grants: grantsByUser.get(m.userId) ?? [],
    })),
  });
}

// ─── POST /api/permissions — cấp { userId, permKey } ─────────────────────
export async function POST(req: Request) {
  const guard = await checkApiRole('LEADER');
  if (guard instanceof Response) return guard;
  const session = guard;

  const { wsId } = await getEffectiveRole(session);
  if (!wsId) {
    return NextResponse.json(
      { ok: false, error: 'no-workspace' },
      { status: 400 },
    );
  }

  const body = await req.json().catch(() => ({}));
  const parsed = parseTargetInput({ userId: body?.userId, permKey: body?.permKey });
  if (!parsed.ok) return parsed.resp;
  const { targetUserId, permKey } = parsed;

  // Delegation: caller phải có `permKey` mới cấp được. Kiểm TRƯỚC khi ghi
  // (mệnh đề thứ tự · V5 sàn ②). CẤM tự cấp leo thang: nếu caller không có
  // permKey thì dù target là chính mình cũng 403 ở đây.
  const canDelegate = await hasPermission(session, permKey);
  if (!canDelegate) {
    return NextResponse.json(
      {
        ok: false,
        error: 'forbidden',
        reason: 'delegation-scope',
        permKey,
      },
      { status: 403 },
    );
  }

  // Target phải là Membership của workspace hiện tại — CẤM cấp cho user
  // ngoài nhóm (leak chéo tenant).
  const targetMembership = await prisma.membership.findUnique({
    where: {
      userId_workspaceId: { userId: targetUserId, workspaceId: wsId },
    },
    select: { userId: true },
  });
  if (!targetMembership) {
    return NextResponse.json(
      { ok: false, error: 'not-member' },
      { status: 404 },
    );
  }

  // Upsert idempotent — vắng cột `enabled` (V1), update = {} (no-op) khi đã
  // có; chỉ update `grantedBy` nếu muốn ghi đè label. Ta GIỮ grantedBy đầu
  // tiên (audit trail), không đè.
  await prisma.permission.upsert({
    where: {
      workspaceId_userId_permKey: {
        workspaceId: wsId,
        userId: targetUserId,
        permKey,
      },
    },
    create: {
      workspaceId: wsId,
      userId: targetUserId,
      permKey,
      grantedBy: session.sub, // TỪ PHIÊN · CẤM body
    },
    update: {},
  });

  await audit(session, {
    action: 'PERMISSION.GRANT',
    target: 'user',
    targetId: targetUserId,
    meta: { workspaceId: wsId, permKey },
  });

  return NextResponse.json({ ok: true, wsId, userId: targetUserId, permKey });
}

// ─── DELETE /api/permissions?userId=<n>&permKey=<key> ───────────────────
export async function DELETE(req: Request) {
  const guard = await checkApiRole('LEADER');
  if (guard instanceof Response) return guard;
  const session = guard;

  const { wsId } = await getEffectiveRole(session);
  if (!wsId) {
    return NextResponse.json(
      { ok: false, error: 'no-workspace' },
      { status: 400 },
    );
  }

  const url = new URL(req.url);
  const parsed = parseTargetInput({
    userId: url.searchParams.get('userId'),
    permKey: url.searchParams.get('permKey'),
  });
  if (!parsed.ok) return parsed.resp;
  const { targetUserId, permKey } = parsed;

  // Delegation cho THU cùng luật cấp: người CHỈ THU được thứ mình CÓ (nếu
  // không có, không được động vào cột đó — đối xứng với POST). Đóng cửa
  // sổ "LEADER A thu quyền LEADER B cấp cho STAFF" mà A không có.
  const canDelegate = await hasPermission(session, permKey);
  if (!canDelegate) {
    return NextResponse.json(
      {
        ok: false,
        error: 'forbidden',
        reason: 'delegation-scope',
        permKey,
      },
      { status: 403 },
    );
  }

  // deleteMany idempotent — 0 hàng cũng return OK (thu 1 quyền chưa cấp = no-op).
  const result = await prisma.permission.deleteMany({
    where: { workspaceId: wsId, userId: targetUserId, permKey },
  });

  await audit(session, {
    action: 'PERMISSION.REVOKE',
    target: 'user',
    targetId: targetUserId,
    meta: { workspaceId: wsId, permKey, removed: result.count },
  });

  return NextResponse.json({
    ok: true,
    wsId,
    userId: targetUserId,
    permKey,
    removed: result.count,
  });
}
