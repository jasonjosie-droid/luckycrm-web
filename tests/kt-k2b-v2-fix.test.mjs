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
// N assertion = N đột biến (D177 · D281 · giáng THẬT vào file source).
// Strip comment (D264) trước match — memory `feedback_source_truth_guard_regex_anchors`.
//
// Bản mirror pure-fn `formatPeriodLabelMirror` phía dưới CHỈ để verify LOGIC
// (A4-A6 runtime) — source-truth A1-A3 cover TỒN TẠI patch trong source thật
// (`HeroBigW6.tsx`). Nếu mirror drift khỏi source, A1-A3 source-truth vẫn
// bắt · A4-A6 mirror bổ sung sanity check behavioral (memory
// `feedback_second_copy_always_drifts` áp đúng — mirror KHÔNG là canon, source
// mới là canon; mirror là proxy sanity).
//
// Đột biến chứng minh (RAW ship §5):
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

// Pure-fn mirror của formatPeriodLabel SAU K2b-v2-FIX · dùng cho A4-A6 runtime
// sanity check behavioral. Source thật: HeroBigW6.tsx:55-66. Mirror KHÔNG là
// canon — nếu drift khỏi source, A1-A3 source-truth bắt trước.
function formatPeriodLabelMirror(range) {
  const from = range.fromDate instanceof Date ? range.fromDate : new Date(range.fromDate);
  const to = range.toDate instanceof Date ? range.toDate : new Date(range.toDate);
  const fY = from.getUTCFullYear();
  const fM = from.getUTCMonth() + 1;
  const tY = to.getUTCFullYear();
  const tM = to.getUTCMonth() + 1;
  if (fY === tY && fM === tM) return `Tháng ${fM}/${fY}`;
  if (fY === tY) return `Tháng ${fM}-${tM}/${fY}`;
  const iso = (d) => d.toISOString().slice(0, 10);
  return `${iso(from)} → ${iso(to)}`;
}

// ─── SOURCE-TRUTH ASSERTIONS (A1-A3 · TỒN TẠI patch trong source thật) ───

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

test('K2b-v2-FIX-A3 · V2 null-guard `w6.prevRange?.fromDate && ?.toDate` hiện diện', () => {
  // Ⓜ3 target: sed xoá `?.fromDate && w6.prevRange?.toDate` → assertion đỏ.
  // Belt-and-braces trước gọi formatPeriodLabel: nếu prevRange thiếu 2 field,
  // fallback "—" thay vì cho formatPeriodLabel throw.
  assert.match(W_CODE, /isPrevMode\s*&&\s*w6\.prevRange\?\.fromDate\s*&&\s*w6\.prevRange\?\.toDate\s*[\s\S]{0,80}\?\s*formatPeriodLabel\(w6\.prevRange\)/,
    'V2 null-guard belt-and-braces trước formatPeriodLabel với ?.fromDate + ?.toDate');
});

test('K2b-v2-FIX-A0 · KHÔNG có CommissionWidget.tsx (A0 GUARD K2b v2 giữ · D311 GUARD BLOCK bản 2)', () => {
  // Nâng luật mắt 4 D310 · MASTER Ⓜ vế ③+⑤ PHẢI grep widget sẵn có.
  // K2b-v2-FIX KHÔNG tạo file widget mới · patch in-place HeroBigW6.tsx.
  const files = readdirSync('src/app/(dash)/dashboard/widgets');
  assert.ok(!files.includes('CommissionWidget.tsx'),
    'A0 GUARD từ K2b v2 giữ · KHÔNG có widget mới');
});

// ─── RUNTIME MIRROR ASSERTIONS (A4-A6 · sanity behavioral · mirror pure-fn) ───

test('K2b-v2-FIX-A4 · ISO string input (post-serialize) → label hợp lệ (KHÔNG throw)', () => {
  // Simulate payload post-unstable_cache/RSC boundary: prevRange bị serialize
  // Date→ISO string. Trước fix: throws TypeError. Sau fix: coerce → parse Date
  // → label đúng.
  const input = { fromDate: '2026-07-01T00:00:00.000Z', toDate: '2026-07-31T23:59:59.999Z' };
  const label = formatPeriodLabelMirror(input);
  assert.equal(label, 'Tháng 7/2026', 'ISO string input → "Tháng 7/2026" đơn tháng');
});

test('K2b-v2-FIX-A5 · Date instance input (SSR path pre-cache) → label hợp lệ (backward-compat)', () => {
  // Trước fix path này chạy được (không serialize) · sau fix vẫn chạy được
  // (instanceof Date true → dùng thẳng, không new Date).
  const input = { fromDate: new Date('2026-06-01T00:00:00.000Z'), toDate: new Date('2026-08-31T23:59:59.999Z') };
  const label = formatPeriodLabelMirror(input);
  assert.equal(label, 'Tháng 6-8/2026', 'Date instance input → "Tháng 6-8/2026" multi-month same year');
});

test('K2b-v2-FIX-A6 · Cross-year custom range → fallback ISO format (KHÔNG throw)', () => {
  const input = { fromDate: '2025-12-15T00:00:00.000Z', toDate: '2026-01-15T23:59:59.999Z' };
  const label = formatPeriodLabelMirror(input);
  assert.equal(label, '2025-12-15 → 2026-01-15', 'cross-year → fallback "YYYY-MM-DD → YYYY-MM-DD"');
});
