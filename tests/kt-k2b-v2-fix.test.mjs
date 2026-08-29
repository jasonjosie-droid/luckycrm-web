// K2b-v2-FIX · fix crash /dashboard sau user ADD RECEIVED · patch in-place
// 2 dòng client-side coerce Date + V2 null-guard.
//
// Root cause (workflow multi-agent w7ff03uu8 HIGH confidence):
// prevRange xuyên `unstable_cache` (fetch-data.ts:9) + biên client
// (`'use client'` DashboardV1Client.tsx:1 → HeroBigW6.tsx:1) bị serialize
// `Date → ISO string`. formatPeriodLabel (HeroBigW6.tsx:55) gọi
// `from.getUTCFullYear()` trên string → TypeError → React error boundary.
// Try/catch server-side K2b v2 (fetch-data.ts:1279-1305) KHÔNG cứu vì lỗi
// ở CLIENT render sau khi payload trả OK.
//
// K2b-v2-FIX-adjust (29/08 · MASTER LỐI γ sau b85cf98 CI đỏ):
// Bản gốc b85cf98 có `formatPeriodLabelMirror` pure-fn + A4-A6 runtime sanity —
// vi phạm 2 memory GUARD: `feedback_second_copy_always_drifts` (mirror = bản 2)
// + `feedback_test_guard_reads_source` (test PHẢI đọc source thật · không mirror
// behavior). Kết quả: scan atlas detect dup symbol → kt-k14s3-scanner (+10
// duplicateSymbols) + kt-k14s2-duplicates (+18 items) fail · CI đỏ · prod chưa fix.
// Adjust: cắt mirror + A4-A6 · giữ A0-A3 source-truth grep đủ verify V1 patch
// pattern hiện diện (không cần mirror runtime test lại).
//
// N assertion = N đột biến (D177 · D281 · giáng THẬT vào file source).
// Strip comment (D264) trước match — memory `feedback_source_truth_guard_regex_anchors`.
//
// Đột biến chứng minh (RAW ship §5 · giữ nguyên từ b85cf98):
//   Ⓜ1: sed xoá coerce line 56 `instanceof Date` → A1 source-truth đỏ
//   Ⓜ2: sed đổi `instanceof Date` → `typeof range.fromDate === 'object'` → A2 đỏ (check chặt)
//   Ⓜ3: sed xoá V2 null-guard `?.fromDate` line 93 → A3 đỏ

import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const W = readFileSync('src/app/(dash)/dashboard/widgets/HeroBigW6.tsx', 'utf8');

function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
}
const W_CODE = stripComments(W);

// ─── SOURCE-TRUTH ASSERTIONS (A0-A3 · TỒN TẠI patch trong source thật) ───

test('K2b-v2-FIX-A0 · KHÔNG có CommissionWidget.tsx (A0 GUARD K2b v2 giữ · D311 GUARD BLOCK bản 2)', () => {
  // Nâng luật mắt 4 D310 · MASTER Ⓜ vế ③+⑤ PHẢI grep widget sẵn có.
  // K2b-v2-FIX KHÔNG tạo file widget mới · patch in-place HeroBigW6.tsx.
  const files = readdirSync('src/app/(dash)/dashboard/widgets');
  assert.ok(!files.includes('CommissionWidget.tsx'),
    'A0 GUARD từ K2b v2 giữ · KHÔNG có widget mới');
});

test('K2b-v2-FIX-A1 · V1 patch coerce fromDate `instanceof Date ? x : new Date(x)` hiện diện', () => {
  // Ⓜ1 target: sed xoá dòng này → assertion đỏ đúng tên.
  // Root cause fix: xuyên unstable_cache + client boundary serialize Date→string.
  assert.match(W_CODE, /const from\s*=\s*range\.fromDate\s+instanceof\s+Date\s*\?\s*range\.fromDate\s*:\s*new\s+Date\(range\.fromDate\s+as\s+unknown\s+as\s+string\)/,
    'formatPeriodLabel body có coerce fromDate instanceof Date');
});

test('K2b-v2-FIX-A2 · V1 patch coerce toDate `instanceof Date ? x : new Date(x)` hiện diện', () => {
  // Ⓜ2 target: đổi `instanceof Date` → `typeof === "object"` → assertion đỏ
  // (chứng minh check chặt · typeof object cover cả null · fail-safe kém hơn).
  assert.match(W_CODE, /const to\s*=\s*range\.toDate\s+instanceof\s+Date\s*\?\s*range\.toDate\s*:\s*new\s+Date\(range\.toDate\s+as\s+unknown\s+as\s+string\)/,
    'formatPeriodLabel body có coerce toDate instanceof Date');
});

test('K2b-v2-FIX-A3 · V2 null-guard `w6.prevRange?.from && ?.to` hiện diện (FIX-3 · seam #4 narrowed)', () => {
  // Ⓜ3 target: sed xoá `?.from && w6.prevRange?.to` → assertion đỏ.
  // Belt-and-braces trước gọi formatPeriodLabel: nếu prevRange thiếu 2 field,
  // fallback "—" thay vì cho formatPeriodLabel throw.
  //
  // FIX-3 (2026-08-29) narrowed HeroW6.prevRange via `Omit<TimeframeRange,
  // 'fromDate' | 'toDate'>` at types.ts:65 — the Date fields no longer exist
  // on the payload seam. Null-guard intent preserved by checking the string
  // fields (.from, .to) that stay on the narrowed shape. K2b-v2-FIX runtime
  // coerce at HeroBigW6.tsx:55-57 remains — Lối α extends the signature to
  // accept the string-form shape and adds one branch to construct Date from
  // strings when the narrowed shape is passed in.
  // Tail matches `formatPeriodLabel(` open-paren only (Lối β bridge construction
  // changes the arg from `w6.prevRange` pass-through to
  // `{ fromDate: new Date(w6.prevRange.from), toDate: new Date(w6.prevRange.to) }`).
  // Bridge presence is covered by tests/kt-date-serialize-fix3.test.mjs A4'.
  // A3's job here stays: verify the guard-then-call chain exists · Ⓜ that
  // removes the guard chain still red-turns.
  assert.match(W_CODE, /isPrevMode\s*&&\s*w6\.prevRange\?\.from\s*&&\s*w6\.prevRange\?\.to\s*[\s\S]{0,120}\?\s*formatPeriodLabel\(/,
    'V2 null-guard belt-and-braces trước formatPeriodLabel với ?.from + ?.to (FIX-3 seam #4 narrowed shape · Lối β bridge tail)');
});
