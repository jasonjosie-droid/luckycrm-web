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
import { checkApiRole, getEffectiveRole, type Session } from '@/lib/auth';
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
// §HF-GRANT-MODEL · V6 (D183·D184): BỎ import `ROLE_DEFAULT_GRANTS` — redact
// không còn nhận `roleDefaults`. Source suy từ `grantedBy` của hàng
// Permission (null = seed theo vai · có giá trị = cấp tay).
// §HF-DELEG-LADDER · D180 · D179/L36 · §3.3 — hàm thuần thang uỷ quyền theo
// BẬC (không theo quyền). β1 đã kiểm caller có `permKey` (delegation-scope);
// D180 hé ra lỗ thứ hai: cả POST lẫn DELETE không kiểm target ở bậc nào ⇒
// LEADER cấp/thu cho LEADER (ngang) hay FOUNDER (ngược) đều lọt. Đóng bằng
// hàm THUẦN sidecar `.mjs` + `.d.mts` — chung hàm với `redact.mjs` V2b
// (D181 · một luật một chỗ · CẤM điều kiện thứ hai song song · D169).
import { canDelegateToRole } from '@/lib/permissions/delegation.mjs';
// K6-β2a · D175 · siết GET qua hàm THUẦN redact — D62 (ẨN ô ngoài thẩm quyền)
// + D75 (Founder rows KHÔNG TỒN TẠI với Founder thường) là mệnh đề SERVER,
// cắt tại nguồn, không phải UI/CSS ở β2b (DevTools Network sẽ thấy đủ).
// Sidecar `.mjs` + `.d.mts` khuôn `pick-prev.mjs`/`key-resolver-policy.mjs` —
// TS tự đọc `redact.d.mts` cho type khi import từ `.mjs`.
import { redact } from '@/lib/permissions/redact.mjs';
// §K6-β2b-1 · D186 · hàm THUẦN sidecar phân giải góc nhìn — "chỉ HẠ, không NÂNG".
// `viewAs` là tham số caller-supplied ⇒ PHẢI kẹp trần bằng danh tính từ phiên
// (§2.3 luật ÂM tối thượng). Nhận thẳng ⇒ LEADER gửi viewAs=SYSTEM là thấy tất.
// Sidecar `.mjs` + `.d.mts` — khuôn `delegation.mjs` / `redact.mjs`. Chỉ áp
// cho GET (đọc). POST/DELETE viết theo VAI THẬT — không đọc `viewAs`.
import { resolveViewAs } from '@/lib/permissions/view-as.mjs';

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

// §HF-DELEG-LADDER · gom cửa TARGET-CHECK cho POST/DELETE — tránh dup nội
// file (khuôn `parseTargetInput` gom 5 dup K6-β1). Trả `targetMembership`
// (nếu đạt) hoặc `Response` từ chối (`not-member` 404 · `ladder-scope` 403).
// Mệnh đề THỨ TỰ vẫn khoá bằng POSITION: caller gọi hàm này TRƯỚC khi
// `prisma.permission.upsert`/`deleteMany` (luật 8f · V4-HF-LADDER-*-order).
// Bằng chứng hành vi ở `tests/kt-hf-deleg-ladder.test.mjs` (hàm thuần
// `canDelegateToRole` được gọi bởi hàm này · D176).
type LadderCheck =
  | { ok: true; targetMembership: { userId: number; role: string } }
  | { ok: false; resp: Response };

async function checkTargetLadder(
  session: Session,
  wsId: number,
  wsRole: string | null,
  targetUserId: number,
): Promise<LadderCheck> {
  // Membership của workspace hiện tại (D180 · đối xứng POST β1) — CẤM cấp
  // cho user ngoài nhóm (leak chéo tenant). Đọc `role` để kiểm bậc (§HF).
  const targetMembership = await prisma.membership.findUnique({
    where: {
      userId_workspaceId: { userId: targetUserId, workspaceId: wsId },
    },
    select: { userId: true, role: true },
  });
  if (!targetMembership) {
    return {
      ok: false,
      resp: NextResponse.json({ ok: false, error: 'not-member' }, { status: 404 }),
    };
  }

  // Ladder theo bậc (D180 · D179/L36 · §3.3) — SYSTEM đi qua chính hàm nhờ
  // `ROLE_RANK.SYSTEM=9` (D75 tự nhiên). Bậc lạ ⇒ TỪ CHỐI (fail-safe).
  const callerRoleForDelegation = session.isSystem ? 'SYSTEM' : (wsRole ?? '');
  if (!canDelegateToRole(callerRoleForDelegation, targetMembership.role)) {
    return {
      ok: false,
      resp: NextResponse.json(
        {
          ok: false,
          error: 'forbidden',
          reason: 'ladder-scope',
          targetRole: targetMembership.role,
        },
        { status: 403 },
      ),
    };
  }

  return { ok: true, targetMembership };
}

// ─── GET /api/permissions ─────────────────────────────────────────────────
// Trả matrix cho β2b UI. Cấu trúc SAU KHI SIẾT (K6-β2a · D175 + §K6-β2b-1 · D186):
//   {
//     ok, wsId,
//     callerRole: 'STAFF'|'LEADER'|'FOUNDER'|'SYSTEM',   // §K6-β2b-1 · vai THẬT
//     viewAsEffective: 'STAFF'|'LEADER'|'FOUNDER'|'SYSTEM', // §K6-β2b-1 · sau resolveViewAs
//     permKeys: string[],               // ĐÃ CẮT theo D62 — chỉ ô caller thấy được
//     callerGranted: PermissionKey[],   // quyền hiệu dụng của caller (β2b vẽ)
//     members: [{ userId, name, email, role, cells: { [permKey]: {source, grantedBy} } }]
//     // ĐÃ CẮT theo D75 — bậc cao hơn caller KHÔNG TỒN TẠI trong output
//     // cells CHỈ chứa entry cho ô visible + member đã có (D62 ẨN chứ không KHOÁ)
//   }
//
// 🟥 Ranh giới với K6-β1 (nguồn dữ liệu · KHÔNG đụng): server.ts hai cửa +
// bất biến workspaceId (D171·D173·D174) vẫn chạy — chỉ shape output GET
// mới siết qua `redact` hàm thuần (D175 lối thoát trần D174).
//
// §K6-β2b-1 · D186 · view-as là mệnh đề BẢO MẬT SERVER (chỉ HẠ, không NÂNG):
//   - `callerRole` (mới) = vai THẬT · β2b-2 tầng 1 (bảng vai) cần biết caller
//     quản vai nào (thang D179). SYSTEM nếu session.isSystem, ngược lại wsRole.
//   - `viewAs` từ query — TƯ CÁCH mong muốn. Kẹp trần bằng resolveViewAs TRƯỚC
//     khi truyền vào redact (D182 TIÊU THỤ · D172/D185 LIÊN KẾT ĐỐI SỐ).
//   - `viewAsEffective` trả để β2b-2 biết góc thực sự đang áp (nút bấm phải
//     phản ánh SỰ THẬT server, không phải thứ client mong muốn).
//   - POST/DELETE 0 delta — viewAs CHỈ ảnh hưởng đọc; ghi luôn theo vai thật.
export async function GET(req: Request) {
  const guard = await checkApiRole('LEADER');
  if (guard instanceof Response) return guard;
  const session = guard;

  const { wsId, wsRole } = await getEffectiveRole(session);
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

  // §K6-β2b-1 · D186 · Vai THẬT của caller — SYSTEM (trạng thái nâng quyền tạm
  // D68) hoặc wsRole thô. §2.3: caller khai TƯ CÁCH, MÁY CHỦ phân giải DANH
  // TÍNH — callerRoleReal đến TỪ PHIÊN, CẤM caller-supplied. Bậc lạ ⇒ STAFF
  // fail-safe (khuôn hasAtLeastRank V1b · route đã chặn STAFF qua checkApiRole
  // 'LEADER' nên đây là bảo hiểm chồng, chưa lộ ra tới đây).
  const callerRoleReal: 'STAFF' | 'LEADER' | 'FOUNDER' | 'SYSTEM' =
    session.isSystem
      ? 'SYSTEM'
      : wsRole === 'STAFF' || wsRole === 'LEADER' || wsRole === 'FOUNDER'
        ? wsRole
        : 'STAFF';

  // §K6-β2b-1 · D186 · Phân giải góc nhìn — CHỈ HẠ, không NÂNG. viewAsEffective
  // là ĐỐI SỐ NGUYÊN VẸN truyền vào redact (D172/D185 LIÊN KẾT ĐỐI SỐ · D182
  // TIÊU THỤ). CẤM đọc caller-supplied wsId (§2.3), CHỈ đọc `viewAs` query.
  const viewAsRaw = new URL(req.url).searchParams.get('viewAs');
  const viewAsEffective = resolveViewAs(callerRoleReal, viewAsRaw);

  // Coerce viewAsEffective ⇒ (isSystemView, roleView) cho redact input.
  // redact.mjs L61 (D75) và L47 (D62) short-circuit qua `caller.isSystem`;
  // khi isSystemView=true, `caller.role` chỉ là placeholder (không đọc).
  // 🟥 CẤM đè bằng callerRoleReal ở đây — sẽ phá bất biến D186 (viewAs=STAFF
  // của FOUNDER phải cho ra roleView='STAFF', không 'FOUNDER').
  const isSystemView = viewAsEffective === 'SYSTEM';
  const roleView: 'STAFF' | 'LEADER' | 'FOUNDER' = isSystemView
    ? 'FOUNDER' // placeholder · isSystemView=true short-circuits trong redact
    : (viewAsEffective as 'STAFF' | 'LEADER' | 'FOUNDER');

  // Siết qua redact hàm thuần (D175 · D62 · D75 · D44 · D186 view-as).
  // NextResponse.json(...) nhận `redacted.*` — KHÔNG nhận thẳng memberships.map
  // (khoá liên kết đối số · khuôn M8-CHÉO/P2i-ĐỐI-SỐ từ β1-FIX-1/2).
  const redacted = redact({
    caller: {
      role: roleView,
      isSystem: isSystemView,
      granted: callerGranted,
    },
    members: memberships.map((m) => ({
      userId: m.userId,
      name: m.user.name,
      email: m.user.email,
      role: m.role,
      grants: grantsByUser.get(m.userId) ?? [],
    })),
    permKeys: PERMISSIONS_ALL,
    // §HF-GRANT-MODEL · V6 · KHÔNG truyền `roleDefaults` — source suy từ
    // `grantedBy` của grants (null=default/seed · có giá trị=grant/tay).
  });

  return NextResponse.json({
    ok: true,
    wsId,
    callerRole: callerRoleReal,
    viewAsEffective,
    permKeys: redacted.permKeys,
    callerGranted,
    members: redacted.members,
  });
}

// ─── POST /api/permissions — cấp { userId, permKey } ─────────────────────
export async function POST(req: Request) {
  const guard = await checkApiRole('LEADER');
  if (guard instanceof Response) return guard;
  const session = guard;

  // wsRole cần thêm cho §HF-DELEG-LADDER — dùng làm tham số caller cho
  // `canDelegateToRole` (SYSTEM đi qua chính hàm khi `session.isSystem`).
  const { wsId, wsRole } = await getEffectiveRole(session);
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

  // Delegation THEO QUYỀN: caller phải có `permKey` mới cấp được. Kiểm
  // TRƯỚC khi ghi (mệnh đề thứ tự · V5 sàn ②). CẤM tự cấp leo thang: nếu
  // caller không có permKey thì dù target là chính mình cũng 403 ở đây.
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

  // §HF-DELEG-LADDER · Target-check gộp: (1) là Membership của ws hiện tại
  // (D180 · CẤM cấp cho user ngoài nhóm · leak chéo tenant) + (2) bậc THẤP
  // HƠN HẲN caller (D180 · D179/L36 · §3.3 · SYSTEM qua chính hàm nhờ
  // `ROLE_RANK.SYSTEM=9` · D75 tự nhiên). Gom vào `checkTargetLadder` giữ
  // POST/DELETE đối xứng — tránh dup nội file (khuôn `parseTargetInput`
  // gom 5 dup K6-β1). Kiểm TRƯỚC upsert (luật 8f · V4-HF-LADDER-POST-order).
  const ladder = await checkTargetLadder(session, wsId, wsRole, targetUserId);
  if (!ladder.ok) return ladder.resp;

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

  // §HF-DELEG-LADDER: wsRole cần thêm cho `canDelegateToRole` (đối xứng POST).
  const { wsId, wsRole } = await getEffectiveRole(session);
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

  // Delegation THEO QUYỀN cho THU cùng luật cấp: người CHỈ THU được thứ
  // mình CÓ (nếu không có, không được động vào cột đó — đối xứng với POST).
  // Đóng cửa sổ "LEADER A thu quyền LEADER B cấp cho STAFF" mà A không có.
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

  // §HF-DELEG-LADDER · Target-check gộp — đối xứng POST (dùng chung
  // `checkTargetLadder`, tránh dup nội file). Kiểm TRƯỚC deleteMany
  // (luật 8f · V4-HF-LADDER-DELETE-order · D180 · D179/L36 · §3.3).
  const ladder = await checkTargetLadder(session, wsId, wsRole, targetUserId);
  if (!ladder.ok) return ladder.resp;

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
