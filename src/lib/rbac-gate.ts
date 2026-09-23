// K1 · RBAC-SURFACE (2026-08-14) — helper gate page-level dùng chung.
// K6-α (2026-08-21 · V2 · D168b lối a nợ MỞ) — 3 `require*` refactor
// predicate → return Response, khớp §2.3 ARCHITECTURE_CONTRACT (helper phải
// TỪ CHỐI trực tiếp). Building block `evaluateWsRole` GIỮ predicate.
//
// Trả về ĐỦ cho cả 2 nhu cầu của trang: gate (`allowed`) + role thật (`wsRole`)
// cho nhánh 403 hiển thị. Đóng RULE-3 [[feedback_second_copy_always_drifts]]:
// biểu thức `session.isElevated || (!!wsRole && hasAtLeast(wsRole, min))` từng bị
// khai inline ở `employees/leaderboard/page.tsx` (N3) — nếu K1 chép sang 2 trang
// mới (`/expenses` + `/treasury/fund`) thì thành 3 bản, bản thứ hai bao giờ
// cũng drift. Cook 2 trang mới + refactor leaderboard cùng import chỗ này.
//
// KHÔNG đặt cạnh `hasWsRole` (auth.ts) vì hasWsRole trả boolean — mất wsRole cần
// cho log. Cũng KHÔNG đặt trong `src/lib/access.ts` (GỐC RỄ CẤM K1).

import type { Session } from './auth';
import { getEffectiveRole, hasAtLeast, type Role } from './auth';
import { hasPermission } from './permissions/server';

// ─── evaluateWsRole · BUILDING BLOCK (KHÔNG phải cửa) ────────────────
// Trả predicate + wsRole thô cho các bề mặt cần cả hai (UI toggle, logging,
// call-site có logic tuỳ biến sau khi biết boolean). §2.3 không áp — vì nó
// KHÔNG tự TỪ CHỐI, chỉ ĐO. Cửa phải là `require*` bên dưới.
export async function evaluateWsRole(
  session: Session,
  min: Role,
): Promise<{ allowed: boolean; wsRole: string | null }> {
  const { wsRole } = await getEffectiveRole(session);
  // D458 (Block 2b · Option A STRICT): elevated passes by REAL membership rank —
  // no isElevated override (that would be a tier above FOUNDER, which D458
  // abolishes). Elevated-only powers gate via requireElevated, not via rank.
  const allowed = !!wsRole && hasAtLeast(wsRole, min);
  return { allowed, wsRole };
}

// ─── K3a-v2-FIX-2 · V-F2-4 · D92a · Sàn quyền ghi quỹ khai MỘT chỗ ─────
//
// Trước FIX-2: page `/treasury/fund` gác LEADER (page.tsx), nhưng 2 route ghi tiền
// `POST /api/treasury/fund` + `POST /api/treasury/topup` chỉ gác STAFF — nhân viên
// không mở được trang vẫn ghi được dòng tiền. Nặng vì `rateOfMonth` suy giá vốn
// TỪ CHÍNH BẢNG ĐỢT NẠP. Jason chốt D92a (15/08): sàn quyền ghi quỹ = LEADER.
//
// Khai NGUỒN Ở ĐÂY (một chỗ duy nhất — CẤM gõ 'LEADER' vào từng route).
// Cùng khuôn Currency (D89) / Taxonomy (D90): gọi TÊN VIỆC trước, đổi NGUỒN sau.
// K6-β sẽ đổi nguồn của tên này từ HẰNG sang bảng `Permission` (M11) — call-site
// KHÔNG phải sửa lần hai. Chỉ 1 module này (rbac-gate.ts) đổi.
//
// K6-α · V2: trả `Session | Response` khuôn `checkApiRole` (auth.ts:128) — cửa
// TỪ CHỐI TRỰC TIẾP (§2.3). Route ghi quỹ dùng như sau:
//   import { requireTreasuryWrite } from '@/lib/rbac-gate';
//   const guard = await requireTreasuryWrite(session);
//   if (guard instanceof Response) return guard;

const TREASURY_WRITE_MIN: Role = 'LEADER'; // D92a — K6-β sẽ đổi nguồn sang Permission table

export async function requireTreasuryWrite(session: Session): Promise<Session | Response> {
  const { allowed } = await evaluateWsRole(session, TREASURY_WRITE_MIN);
  if (!allowed) {
    return new Response(
      JSON.stringify({ ok: false, error: 'forbidden', need: TREASURY_WRITE_MIN, reason: 'D92a' }),
      { status: 403, headers: { 'Content-Type': 'application/json' } },
    );
  }
  return session;
}

// K6-α-FIX-1 · V-F1 · D169 · UI toggle building block cho D92a — trả boolean thuần
// dùng CHÍNH `TREASURY_WRITE_MIN` (0 literal mới · §5 nhà chung). Cùng cặp với
// `requireTreasuryWrite`; K6-β đổi nguồn sang Permission table = sửa thân helper
// này, page 0 dòng (D169 vế 3 Dễ Mở Rộng ✅✅). §4.1 hai trục rời: cưỡng chế
// đường đi (require* = M2 guard TỪ CHỐI Response) ≠ khoá thật (can* = boolean UI).
export async function canWriteTreasury(session: Session): Promise<boolean> {
  const { allowed } = await evaluateWsRole(session, TREASURY_WRITE_MIN);
  return allowed;
}

// ─── K4c · D118 · Sàn quyền ĐỌC sổ quỹ khai MỘT chỗ (song sinh với write) ─
//
// Bối cảnh: D92 đã đóng lỗ "trang gác, API không gác" ở vế GHI. Không ai soi vế
// ĐỌC. Đo 17/08: 6 GET treasury (fund · topup · expense · summary · assignments ·
// cards) chỉ có requireSession() ⇒ trong cùng nhóm, bậc thấp gọi thẳng endpoint
// là đọc được sổ quỹ dù không mở được trang. Cách ly nhóm vẫn nguyên (fail-safe
// -1), lỗ nằm trong-nhóm không rò chéo.
//
// Sàn = LEADER (bằng đúng bậc của trang tiêu thụ dữ liệu: /treasury/fund +
// /expenses, cả hai LEADER+ từ K1). Khai MỘT tên việc, cửa chỉ nói "tôi
// cần quyền đó" — K6-β đổi nguồn từ hằng sang Permission table, call-site KHÔNG
// phải sửa lần hai (khuôn D92a).
//
// 🟥 CẤM san phẳng nhân danh "nhất quán":
//   - profit-split GIỮ FOUNDER+ (D40 · D85 · chia lãi = định giá & phân phối tiền)
//   - expense POST GIỮ nguyên (STAFF + treasury.expense.create · audit-wave-2 F-16)
// D118 CHỈ chạm vế ĐỌC.

const TREASURY_READ_MIN: Role = 'LEADER'; // D118 — K6-β sẽ đổi nguồn sang Permission table

export async function requireTreasuryRead(session: Session): Promise<Session | Response> {
  const { allowed } = await evaluateWsRole(session, TREASURY_READ_MIN);
  if (!allowed) {
    return new Response(
      JSON.stringify({ ok: false, error: 'forbidden', need: TREASURY_READ_MIN, reason: 'D118' }),
      { status: 403, headers: { 'Content-Type': 'application/json' } },
    );
  }
  return session;
}

// K6-α-FIX-1 · V-F1 · D169 · UI toggle building block cho D118 — trả boolean thuần
// dùng CHÍNH `TREASURY_READ_MIN` (song sinh canWriteTreasury). K6-β đổi nguồn sang
// Permission table = sửa thân helper này, page 0 dòng.
export async function canReadTreasury(session: Session): Promise<boolean> {
  const { allowed } = await evaluateWsRole(session, TREASURY_READ_MIN);
  return allowed;
}

// ─── K9a · D40 · CustodyBalanceSnapshot write · FOUNDER+ ─────────────
//
// D40 (§4 sổ ý định): "Số dư đại lý / nền tảng thẻ = NHẬP TAY. Nguồn: dashboard
// của họ. Quyền FOUNDER. Tần suất linh động." — số dư ba nơi giữ (a)(b)(c) của
// phương trình 8 số hạng (§K.2) quyết định `(h) THẤT THOÁT` per workspace, đây
// là ĐỊNH GIÁ TIỀN không phải hoạt động ghi hàng ngày ⇒ cùng bậc D85/D92
// (FOUNDER+), CAO HƠN bậc ghi Fund/Expense (LEADER · D92a).
//
// Khai TÊN VIỆC ở đây — cùng khuôn requireTreasuryWrite/Read, K6-β sẽ đổi nguồn
// sang bảng Permission (M11) một chỗ, call-site không sửa lần hai.

const CUSTODY_WRITE_MIN: Role = 'FOUNDER'; // D40 — K6-β đổi nguồn sang Permission table

export async function requireCustodyWrite(session: Session): Promise<Session | Response> {
  const { allowed } = await evaluateWsRole(session, CUSTODY_WRITE_MIN);
  if (!allowed) {
    return new Response(
      JSON.stringify({ ok: false, error: 'forbidden', need: CUSTODY_WRITE_MIN, reason: 'D40' }),
      { status: 403, headers: { 'Content-Type': 'application/json' } },
    );
  }
  return session;
}

// K6-α-FIX-1 · V-F1 · D169 · UI toggle building block cho D40 — trả boolean thuần
// dùng CHÍNH `CUSTODY_WRITE_MIN` (song sinh canWriteTreasury/canReadTreasury). Bậc
// FOUNDER+ CAO HƠN treasury (LEADER+) — page KHÔNG biết bậc nào cả, chỉ hỏi TÊN VIỆC.
export async function canWriteCustody(session: Session): Promise<boolean> {
  const { allowed } = await evaluateWsRole(session, CUSTODY_WRITE_MIN);
  return allowed;
}

// ─── K3c-ACT-UI (2026-08-29 · D297·D301·D307·D067·D226) ──────────────────
//
// Activity Log read = 2-lớp gate (Lối B): FOUNDER+ pass · LEADER pass NẾU
// hasPermission(activity_log) · STAFF từ chối. K6-α M5 guard cưỡng chế: 0
// inline `isElevated || hasAtLeast(...LEADER)` — mọi caller đọc /management,
// /api/management/activity, /api/management/digest, SSE stream activity filter
// gọi các helper dưới đây (RULE-3 nhà chung · feedback_second_copy_always_drifts).
//
// KHÔNG dùng `TREASURY_READ_MIN` — activity_log là feature permKey (D308 hai sổ),
// không chung nguồn với treasury. Đổi tầng nguồn (VD permKey → cột User.can*)
// sửa THÂN helper, call-site không dòng.

export async function requireActivityLogRead(session: Session): Promise<Session | Response> {
  const { allowed: isFounder } = await evaluateWsRole(session, 'FOUNDER');
  if (isFounder) return session;
  const { allowed: isLeader } = await evaluateWsRole(session, 'LEADER');
  if (isLeader && (await hasPermission(session, 'activity_log'))) return session;
  return new Response(
    JSON.stringify({ ok: false, error: 'forbidden', need: 'activity_log', reason: 'D297' }),
    { status: 403, headers: { 'Content-Type': 'application/json' } },
  );
}

export async function canReadActivityLog(session: Session): Promise<boolean> {
  const { allowed: isFounder } = await evaluateWsRole(session, 'FOUNDER');
  if (isFounder) return true;
  const { allowed: isLeader } = await evaluateWsRole(session, 'LEADER');
  if (!isLeader) return false;
  return await hasPermission(session, 'activity_log');
}

// Digest CRUD edit = FOUNDER only (D307 · sensitive: sending to external channel).
// SSE stream filter reuses canReadActivityLog (đọc dòng chảy realtime).

const ACTIVITY_DIGEST_EDIT_MIN: Role = 'FOUNDER'; // K3c-ACT-UI · D297·D307

export async function requireActivityDigestEdit(session: Session): Promise<Session | Response> {
  const { allowed } = await evaluateWsRole(session, ACTIVITY_DIGEST_EDIT_MIN);
  if (!allowed) {
    return new Response(
      JSON.stringify({ ok: false, error: 'forbidden', need: ACTIVITY_DIGEST_EDIT_MIN, reason: 'D297' }),
      { status: 403, headers: { 'Content-Type': 'application/json' } },
    );
  }
  return session;
}

export async function canEditActivityDigest(session: Session): Promise<boolean> {
  const { allowed } = await evaluateWsRole(session, ACTIVITY_DIGEST_EDIT_MIN);
  return allowed;
}
