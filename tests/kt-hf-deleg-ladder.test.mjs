// §HF-DELEG-LADDER · V3(a) · TEST HÀNH VI THẬT trên `delegation.mjs` (D180 ·
// D179/L36 · §3.3 · D175b · D181).
//
// Import THẲNG sidecar (khuôn `tests/kt-k6b2a-redact.test.mjs` + `tests/kt-
// k11-role-ladder.test.mjs`): gọi hàm với chuỗi bậc, kiểm giá trị boolean.
// KHÔNG readFileSync + regex (guard cú pháp) — hàm thuần cần test hành vi
// (luật 8d).
//
// ┌── BẢNG MỆNH ĐỀ V1 (tự sinh · SÀN không TRẦN · luật 8f · E23) ─────────
// │ M-A · LEADER → STAFF                                  · ca ① · cho phép
// │ M-B · LEADER → LEADER (sibling)                        · ca ② · TỪ CHỐI
// │ M-C · LEADER → FOUNDER (ngược lên)                     · ca ③ · TỪ CHỐI
// │ M-D · FOUNDER → LEADER · FOUNDER → STAFF              · ca ④ · cho phép
// │ M-E · FOUNDER → FOUNDER (tự cấp)                       · ca ⑤ · TỪ CHỐI
// │ M-F · SYSTEM → mọi bậc (D75 tự nhiên qua ROLE_RANK.SYSTEM=9) · ca ⑥ · cho phép
// │ M-G · STAFF → bất kỳ                                   · ca ⑦ · TỪ CHỐI
// │ M-H · bậc lạ/thiếu ở caller HOẶC target (fail-safe)    · ca ⑧ · TỪ CHỐI
// │ M-I · SYSTEM → SYSTEM (tự cấp trên đỉnh · KHÔNG có target='SYSTEM' hợp lệ)
// │       → coi là bậc lạ target ⇒ TỪ CHỐI (SYSTEM không lưu ở Membership)
// │ M-J · Luật rơi tự nhiên từ so-sánh strict — KHÔNG có nhánh riêng
// │       'tự cấp cho chính mình' (kiểm M-E + M-B cùng lúc: LEADER→LEADER
// │       TỪ CHỐI mà không cần `if (caller.id === target.id)`)
// │
// │ Ô "không dựng nổi đột biến": KHÔNG có — mọi mệnh đề dựng được đột biến
// │ ĐỎ qua thay đổi input hoặc thay đổi hàm delegation.mjs (verify lúc
// │ MASTER review). Bảng assertion×đột biến trong ship report.
// └──────────────────────────────────────────────────────────────────────

import { canDelegateToRole } from '../src/lib/permissions/delegation.mjs';

let pass = 0;
let fail = 0;
function ok(m) { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ kt/§HF-DELEG-LADDER · delegation.mjs — test HÀNH VI thật (8 sàn + phụ)');

// ── Ca ① · LEADER → STAFF · CHO PHÉP ────────────────────────────────────
{
  assert(
    canDelegateToRole('LEADER', 'STAFF') === true,
    'Ca ① · LEADER → STAFF ⇒ cho phép (thang L36: LEADER quản STAFF)',
  );
}

// ── Ca ② · LEADER → LEADER (sibling · ngang bậc) · TỪ CHỐI ─────────────
{
  assert(
    canDelegateToRole('LEADER', 'LEADER') === false,
    'Ca ② · LEADER → LEADER ⇒ TỪ CHỐI (§3.3: không cấp ngang cho sibling)',
  );
}

// ── Ca ③ · LEADER → FOUNDER (ngược lên) · TỪ CHỐI ──────────────────────
{
  assert(
    canDelegateToRole('LEADER', 'FOUNDER') === false,
    'Ca ③ · LEADER → FOUNDER ⇒ TỪ CHỐI (§3.3: không cấp ngược lên · giữ D75)',
  );
}

// ── Ca ④ · FOUNDER → LEADER + FOUNDER → STAFF · CHO PHÉP ───────────────
{
  assert(
    canDelegateToRole('FOUNDER', 'LEADER') === true,
    'Ca ④a · FOUNDER → LEADER ⇒ cho phép (thang L36: FOUNDER quản LEADER)',
  );
  assert(
    canDelegateToRole('FOUNDER', 'STAFF') === true,
    'Ca ④b · FOUNDER → STAFF ⇒ cho phép (thang L36: FOUNDER quản STAFF)',
  );
}

// ── Ca ⑤ · FOUNDER → FOUNDER (tự cấp bậc mình) · TỪ CHỐI ───────────────
{
  assert(
    canDelegateToRole('FOUNDER', 'FOUNDER') === false,
    'Ca ⑤ · FOUNDER → FOUNDER ⇒ TỪ CHỐI (rơi tự nhiên từ so-sánh strict `>`, không nhánh riêng)',
  );
}

// ── Ca ⑥ · SYSTEM KHÔNG còn là vai (D458 · Block 2b · rank gỡ) ⇒ TỪ CHỐI ──
// Elevated dùng năng lực session.isElevated (gác ở tầng gọi), KHÔNG phải rank
// 'SYSTEM' — canDelegateToRole('SYSTEM', …) nay là bậc-lạ ⇒ false (fail-safe).
{
  assert(
    canDelegateToRole('SYSTEM', 'FOUNDER') === false,
    'Ca ⑥a · SYSTEM không phải vai (rank undefined) ⇒ TỪ CHỐI',
  );
  assert(
    canDelegateToRole('SYSTEM', 'LEADER') === false,
    'Ca ⑥b · SYSTEM không phải vai (rank undefined) ⇒ TỪ CHỐI',
  );
  assert(
    canDelegateToRole('SYSTEM', 'STAFF') === false,
    'Ca ⑥c · SYSTEM không phải vai (rank undefined) ⇒ TỪ CHỐI',
  );
}

// ── Ca ⑦ · STAFF → bất kỳ · TỪ CHỐI ────────────────────────────────────
{
  assert(
    canDelegateToRole('STAFF', 'STAFF') === false,
    'Ca ⑦a · STAFF → STAFF ⇒ TỪ CHỐI (STAFF không ai để quản, kể cả chính mình)',
  );
  assert(
    canDelegateToRole('STAFF', 'LEADER') === false,
    'Ca ⑦b · STAFF → LEADER ⇒ TỪ CHỐI (ngược lên)',
  );
  assert(
    canDelegateToRole('STAFF', 'FOUNDER') === false,
    'Ca ⑦c · STAFF → FOUNDER ⇒ TỪ CHỐI (ngược lên)',
  );
}

// ── Ca ⑧ · Bậc lạ/thiếu ở caller HOẶC target · TỪ CHỐI (fail-safe) ─────
{
  // caller lạ · target hợp lệ
  assert(
    canDelegateToRole('MANAGER', 'STAFF') === false,
    'Ca ⑧a · caller "MANAGER" lạ ⇒ TỪ CHỐI (fail-safe · khuôn hasAtLeastRank V1b)',
  );
  assert(
    canDelegateToRole('ADMIN', 'STAFF') === false,
    'Ca ⑧b · caller "ADMIN" lạ ⇒ TỪ CHỐI',
  );
  // caller hợp lệ · target lạ
  assert(
    canDelegateToRole('FOUNDER', 'MEMBER') === false,
    'Ca ⑧c · target "MEMBER" lạ (§3.3 stale — code dùng "STAFF") ⇒ TỪ CHỐI',
  );
  assert(
    canDelegateToRole('FOUNDER', 'OWNER') === false,
    'Ca ⑧d · target "OWNER" lạ ⇒ TỪ CHỐI',
  );
  // cả hai lạ
  assert(
    canDelegateToRole('ROOT', 'GUEST') === false,
    'Ca ⑧e · cả hai lạ ⇒ TỪ CHỐI',
  );
  // undefined / null / rỗng
  assert(
    canDelegateToRole(undefined, 'STAFF') === false,
    'Ca ⑧f · caller undefined ⇒ TỪ CHỐI (typeof !== "number")',
  );
  assert(
    canDelegateToRole('LEADER', undefined) === false,
    'Ca ⑧g · target undefined ⇒ TỪ CHỐI',
  );
  assert(
    canDelegateToRole(null, null) === false,
    'Ca ⑧h · cả hai null ⇒ TỪ CHỐI',
  );
  assert(
    canDelegateToRole('', 'STAFF') === false,
    'Ca ⑧i · caller chuỗi rỗng ⇒ TỪ CHỐI (`wsRole ?? ""` route.ts trả vào)',
  );
}

// ── Ca phụ · SYSTEM → SYSTEM (target lạ vì SYSTEM không lưu ở Membership) ──
// SYSTEM là trạng thái nâng quyền tạm (D68 · D45 · D93), KHÔNG lưu ở
// `Membership.role`. Chữ ký `.d.mts` khai target là `MemberRole` — cast
// chuỗi 'SYSTEM' vào runtime chỉ để đo mệnh đề "SYSTEM → SYSTEM cũng bị
// TỪ CHỐI theo so-sánh strict (9 > 9 = false)" — chống bệnh nếu tương lai
// ai đó cast 'SYSTEM' vào target mà tưởng luật "SYSTEM đặc cách" áp đến
// đâu cũng đúng.
{
  assert(
    canDelegateToRole('SYSTEM', 'SYSTEM') === false,
    'Ca phụ · SYSTEM → SYSTEM ⇒ TỪ CHỐI (9 > 9 = false, đặc cách không phá luật strict)',
  );
}

// ── Ca ĐỘT BIẾN NGƯỢC · nếu ai đó đổi `>` thành `>=` thì các ca sibling nào đỏ? ──
// Đây là ĐO CHIỀU NGƯỢC (E13 chống XANH RỖNG): nếu implementation `>` bị
// đổi thành `>=`, MỌI ca sibling sẽ SAI (⇒ nay là ĐỎ). Assertion sau
// KHÔNG phải test — nó là ghi nhận cho MASTER khi chạy đột biến (D177).
// Test thật là ⑤ + ⑦a + ca phụ ở trên — chúng đảm bảo `>=` bị bắt.

console.log(`\n▶ kt/§HF-DELEG-LADDER · ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
