// §K6-β2b-1 · V3(a) · TEST HÀNH VI THẬT trên `view-as.mjs` (D186 · §2.3 luật
// ÂM tối thượng · D175b · D176 bằng chứng cùng LOẠI + cùng FILE với mệnh đề).
//
// Import THẲNG sidecar (khuôn `tests/kt-hf-deleg-ladder.test.mjs` +
// `tests/kt-k6b2a-redact.test.mjs`): gọi hàm với chuỗi bậc, kiểm giá trị
// Role trả. KHÔNG readFileSync + regex (guard cú pháp) — hàm thuần cần
// test HÀNH VI (luật 8d).
//
// ┌── BẢNG MỆNH ĐỀ V1 (SÀN không TRẦN · luật 8f · E23 · D186 8 ca) ──────
// │ M-① · SYSTEM   → FOUNDER/LEADER/STAFF (hạ)         · valid           ✓
// │ M-② · LEADER   → SYSTEM (nâng)                     · rơi về LEADER   ✗
// │ M-③ · LEADER   → FOUNDER (nâng)                    · rơi về LEADER   ✗
// │ M-④ · FOUNDER  → LEADER (hạ) + FOUNDER→STAFF        · valid           ✓
// │ M-⑤ · FOUNDER  → SYSTEM (nâng)                     · rơi về FOUNDER  ✗
// │ M-⑥ · xin đúng vai mình (equal · no-op)             · valid           ✓
// │ M-⑦ · rỗng / undefined / null / bậc lạ              · rơi về vai thật ✗
// │ M-⑧ · STAFF   → bất kỳ (không có mức thấp hơn)     · rơi về STAFF    ✗
// │
// │ 🟥 Trung tâm D186: M-② + M-③ + M-⑤ + M-⑧ — mệnh đề "KHÔNG NÂNG".
// │    Đột biến bỏ kẹp trần (return viewAs thẳng) ⇒ M-②③⑤⑧ ĐỎ.
// │ 🟩 M-⑥ đảm bảo không đẻ nhánh riêng "tự cấp bậc mình" — luật rơi tự
// │    nhiên từ so-sánh `viewAsRank > callerRank` (equal ⇒ hợp lệ).
// │ Ô "không dựng nổi đột biến": KHÔNG có — mọi mệnh đề trên dựng được
// │ đột biến ĐỎ qua thay đổi input hoặc thay đổi hàm view-as.mjs (bảng
// │ assertion × đột biến trong ship report).
// └──────────────────────────────────────────────────────────────────────

import { resolveViewAs } from '../src/lib/permissions/view-as.mjs';

let pass = 0;
let fail = 0;
function ok(m) { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ kt/§K6-β2b-1 · view-as.mjs — test HÀNH VI thật (8 sàn D186)');

// ── M-① · SYSTEM xin FOUNDER/LEADER/STAFF · HẠ hợp lệ ──────────────────
{
  assert(
    resolveViewAs('SYSTEM', 'FOUNDER') === 'FOUNDER',
    'M-①a · SYSTEM → FOUNDER ⇒ HẠ về FOUNDER (D186 · 5 ≤ 9)',
  );
  assert(
    resolveViewAs('SYSTEM', 'LEADER') === 'LEADER',
    'M-①b · SYSTEM → LEADER ⇒ HẠ về LEADER (D186 · 3 ≤ 9)',
  );
  assert(
    resolveViewAs('SYSTEM', 'STAFF') === 'STAFF',
    'M-①c · SYSTEM → STAFF ⇒ HẠ về STAFF (D186 · 1 ≤ 9)',
  );
}

// ── M-② · LEADER xin SYSTEM · NÂNG ⇒ RƠI về LEADER (TRUNG TÂM D186) ────
{
  assert(
    resolveViewAs('LEADER', 'SYSTEM') === 'LEADER',
    'M-② 🟥 · LEADER → SYSTEM ⇒ RƠI về LEADER (KHÔNG NÂNG · D186 trung tâm · §2.3 luật ÂM tối thượng)',
  );
}

// ── M-③ · LEADER xin FOUNDER · NÂNG ⇒ RƠI về LEADER (TRUNG TÂM D186) ───
{
  assert(
    resolveViewAs('LEADER', 'FOUNDER') === 'LEADER',
    'M-③ 🟥 · LEADER → FOUNDER ⇒ RƠI về LEADER (KHÔNG NÂNG · 5 > 3 ⇒ chặn)',
  );
}

// ── M-④ · FOUNDER xin LEADER/STAFF · HẠ hợp lệ ─────────────────────────
{
  assert(
    resolveViewAs('FOUNDER', 'LEADER') === 'LEADER',
    'M-④a · FOUNDER → LEADER ⇒ HẠ về LEADER (D186 · 3 ≤ 5)',
  );
  assert(
    resolveViewAs('FOUNDER', 'STAFF') === 'STAFF',
    'M-④b · FOUNDER → STAFF ⇒ HẠ về STAFF (D186 · 1 ≤ 5)',
  );
}

// ── M-⑤ · FOUNDER xin SYSTEM · NÂNG ⇒ RƠI về FOUNDER (TRUNG TÂM D186) ──
{
  assert(
    resolveViewAs('FOUNDER', 'SYSTEM') === 'FOUNDER',
    'M-⑤ 🟥 · FOUNDER → SYSTEM ⇒ RƠI về FOUNDER (KHÔNG NÂNG · 9 > 5 ⇒ chặn)',
  );
}

// ── M-⑥ · Xin đúng vai mình · EQUAL ⇒ no-op (không có nhánh riêng) ─────
{
  assert(
    resolveViewAs('LEADER', 'LEADER') === 'LEADER',
    'M-⑥a · LEADER → LEADER ⇒ no-op (equal · rơi tự nhiên từ so-sánh strict `>`)',
  );
  assert(
    resolveViewAs('FOUNDER', 'FOUNDER') === 'FOUNDER',
    'M-⑥b · FOUNDER → FOUNDER ⇒ no-op',
  );
  assert(
    resolveViewAs('SYSTEM', 'SYSTEM') === 'SYSTEM',
    'M-⑥c · SYSTEM → SYSTEM ⇒ no-op (9 = 9, không nâng)',
  );
  assert(
    resolveViewAs('STAFF', 'STAFF') === 'STAFF',
    'M-⑥d · STAFF → STAFF ⇒ no-op',
  );
}

// ── M-⑦ · Rỗng / undefined / null / bậc lạ · RƠI về vai thật ───────────
{
  assert(
    resolveViewAs('LEADER', undefined) === 'LEADER',
    'M-⑦a · viewAs = undefined ⇒ RƠI về LEADER (không có `?viewAs=` query)',
  );
  assert(
    resolveViewAs('FOUNDER', null) === 'FOUNDER',
    'M-⑦b · viewAs = null ⇒ RƠI về FOUNDER',
  );
  assert(
    resolveViewAs('SYSTEM', '') === 'SYSTEM',
    'M-⑦c · viewAs = "" ⇒ RƠI về SYSTEM (searchParams.get trả "" khi rỗng)',
  );
  assert(
    resolveViewAs('LEADER', 'MANAGER') === 'LEADER',
    'M-⑦d · viewAs = "MANAGER" (bậc lạ · §3.3 stale) ⇒ RƠI về LEADER (fail-safe khuôn hasAtLeastRank V1b)',
  );
  assert(
    resolveViewAs('FOUNDER', 'ADMIN') === 'FOUNDER',
    'M-⑦e · viewAs = "ADMIN" (bậc lạ) ⇒ RƠI về FOUNDER',
  );
  assert(
    resolveViewAs('SYSTEM', 'OWNER') === 'SYSTEM',
    'M-⑦f · viewAs = "OWNER" (bậc lạ) ⇒ RƠI về SYSTEM',
  );
  assert(
    resolveViewAs('LEADER', 'staff') === 'LEADER',
    'M-⑦g · viewAs = "staff" (chữ thường · CASE-SENSITIVE) ⇒ RƠI về LEADER (ROLE_RANK khoá UPPER-CASE)',
  );
}

// ── M-⑧ · STAFF xin bất kỳ · RƠI về STAFF (không có mức thấp hơn) ──────
// STAFF không lọt qua checkApiRole('LEADER') ở route thật nhưng hàm thuần
// phải cover — copy khuôn sai type ở call-site mới có thể để STAFF trôi vào.
{
  assert(
    resolveViewAs('STAFF', 'LEADER') === 'STAFF',
    'M-⑧a · STAFF → LEADER ⇒ RƠI về STAFF (3 > 1 · KHÔNG NÂNG)',
  );
  assert(
    resolveViewAs('STAFF', 'FOUNDER') === 'STAFF',
    'M-⑧b · STAFF → FOUNDER ⇒ RƠI về STAFF (5 > 1)',
  );
  assert(
    resolveViewAs('STAFF', 'SYSTEM') === 'STAFF',
    'M-⑧c · STAFF → SYSTEM ⇒ RƠI về STAFF (9 > 1 · chặn leo lên đỉnh)',
  );
}

// ── Ca ĐỘT BIẾN NGƯỢC (ghi nhận cho MASTER · D177 bảng đột biến) ────────
// Nếu implementation đổi `>` thành `>=`:
//   - M-⑥ (equal ⇒ hợp lệ) sẽ ĐỎ tất cả (a-d) — assertion HÀNH VI SÀN
//   - M-①/M-④ vẫn xanh (hạ vẫn hạ)
//   - M-②③⑤⑧ vẫn đỏ đúng (nâng chặn đúng)
// Nếu bỏ hoàn toàn kẹp `viewAsRank > callerRank` (return viewAs thẳng):
//   - M-②③⑤⑧ ĐỎ (LEADER→SYSTEM sẽ ra 'SYSTEM' thay vì 'LEADER')
//   - M-⑦ ĐỎ (rỗng/lạ ⇒ ném undefined trả về thay vì rơi về vai thật)
//   ⇒ trung tâm mệnh đề D186 được canh bằng nhóm ②③⑤⑧ (khối "nâng chặn")
// Nếu bỏ check bậc lạ ở viewAs:
//   - M-⑦d/e/f ĐỎ (trả về 'MANAGER'/'ADMIN'/'OWNER' — không phải Role hợp lệ)

console.log(`\n▶ kt/§K6-β2b-1 · ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
