// K2b · D304 · widget Commission source-truth guard.
//
// N assertion = N đột biến (D177 · D281). Mỗi assertion neo vào 1 dòng THẬT
// trong source; giáng đột biến (grep memory `feedback_test_guard_reads_source`).
//
// Đột biến chứng minh (RAW trong ship report):
//   Ⓜ1 · sửa fetch-data.ts `range: ctx.prev` → `range: ctx.range` ⇒ K2b-A6 đỏ
//   Ⓜ2 · sửa widget `headlineUsd: receivedUsd` → `headlineUsd: earnedUsd` ⇒ K2b-A4 đỏ
//   Ⓜ3 · sửa widget `pendingApprovedUsd: earnedUsd - receivedUsd` → `receivedUsd - earnedUsd` ⇒ K2b-A5 đỏ
//   Ⓜ4 · di compute block VÀO `if (ctx.compare)` ⇒ K2b-A3 đỏ
//   Ⓜ5 · xoá field `commissionWidget` trong DashboardV1Payload ⇒ K2b-A2 đỏ

import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const T = readFileSync('src/lib/dashboard/types.ts', 'utf8');
const F = readFileSync('src/lib/dashboard/fetch-data.ts', 'utf8');
const W = readFileSync('src/app/(dash)/dashboard/widgets/CommissionWidget.tsx', 'utf8');
const C = readFileSync('src/app/(dash)/dashboard/DashboardV1Client.tsx', 'utf8');

// Strip comments trước khi grep theo D264 (cấm match trong comment) — memory
// `feedback_source_truth_guard_regex_anchors`. Line // + block /* */.
function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')   // /* block */
    .replace(/^\s*\/\/.*$/gm, '');      // // line
}
const W_CODE = stripComments(W);
const F_CODE = stripComments(F);

test('K2b-A1 · types.ts khai CommissionWidgetBlock shape đủ 3 field', () => {
  assert.match(T, /export type CommissionWidgetBlock\s*=\s*\{/, 'shape khai');
  assert.match(T, /receivedUsd:\s*number\s*\|\s*null/, 'receivedUsd nullable');
  assert.match(T, /earnedUsd:\s*number\s*\|\s*null/, 'earnedUsd nullable');
  assert.match(T, /range:\s*TimeframeRange/, 'range là TimeframeRange');
});

test('K2b-A2 · DashboardV1Payload.commissionWidget field khai', () => {
  assert.match(T, /commissionWidget:\s*CommissionWidgetBlock\s*\|\s*null/,
    'DashboardV1Payload có field commissionWidget nullable');
});

test('K2b-A3 · fetch-data compute LUÔN (đứng TRƯỚC if(ctx.compare) block)', () => {
  // MASTER phán 2: compute LUÔN, KHÔNG gate compare (widget cần kỳ trước
  // không đợi user tick ?cmp=1). Đo: vị trí compute ĐỨNG TRƯỚC if(ctx.compare).
  // Strip comment (D264) — line comment giải thích "if (ctx.compare)" ở Promise.all block
  // sẽ match false-positive nếu không strip.
  const idxCompute = F_CODE.indexOf('commissionWidgetReceivedUsd');
  const idxIfCompare = F_CODE.indexOf('if (ctx.compare)');
  assert.ok(idxCompute > 0, 'compute commissionWidgetReceivedUsd tồn tại');
  assert.ok(idxIfCompare > 0, 'if(ctx.compare) block tồn tại');
  assert.ok(idxCompute < idxIfCompare,
    'compute ĐỨNG TRƯỚC if(ctx.compare) → compute LUÔN, không gate');
});

test('K2b-A4 · widget headline = receivedUsd, Total = earnedUsd (RECEIVED literal · Total accrual)', () => {
  assert.match(W, /headlineUsd:\s*receivedUsd/,
    'headline = receivedUsd (RECEIVED literal, D304 R1 số quan trọng nhất)');
  assert.match(W, /totalUsd:\s*earnedUsd/,
    'Total = earnedUsd (accrual P+A+R gộp)');
});

test('K2b-A5 · widget PENDING/APPROVED gộp = earnedUsd − receivedUsd (D304 R1 gộp)', () => {
  assert.match(W, /pendingApprovedUsd:\s*earnedUsd\s*-\s*receivedUsd/,
    'PENDING/APPROVED gộp = earned − received (Jason "PENDING/APPROVED" đọc gộp 2 status literal)');
});

test('K2b-A6 · fetch-data widget range = ctx.prev (previousRange dịch lùi 1 tháng cùng độ dài)', () => {
  // D304 vế 2 · GATE G6: widget kỳ = previousRange. fetch-data.ts:214
  // `const prev = previousRange(range)`; assemble return `range: ctx.prev`.
  assert.match(F, /commissionWidget:\s*mv\s*\?\s*\{[\s\S]*?range:\s*ctx\.prev/,
    'return commissionWidget.range = ctx.prev (không phải ctx.range)');
});

test('K2b-A7 · widget dùng MONEY_LABELS.hoaHong (D272 · registry không có `commission`)', () => {
  assert.match(W, /MONEY_LABELS\.hoaHong/, 'dùng key hoaHong (D272 GUARD)');
  assert.doesNotMatch(W, /MONEY_LABELS\.commission\b/,
    'KHÔNG dùng key `commission` (không tồn tại trong registry field-registry.ts:217)');
});

test('K2b-A8 · widget KHÔNG chép công thức commission-usd (RULE-3 · PLAN §7 row 5)', () => {
  // Widget nhận SỐ đã aggregate từ payload — không chạm helper commission-usd,
  // không dùng saleRateVnd/isReceivedStatus/rowUsd. Compute inline duy nhất
  // là hiệu `earnedUsd − receivedUsd` (D304 R1 gộp 2 status literal).
  // Strip comment trước match — D264 (regex neo vào code, không match trong bình luận).
  assert.doesNotMatch(W_CODE, /commissionRowUsd|isReceivedStatus|saleRateVnd/,
    'widget không import/gọi helper commission-usd (RULE-3)');
});

test('K2b-A9 · redact server-side: !moneyVisible ⇒ commissionWidget = null (D292 GUARD)', () => {
  // Server (fetch-data.ts) redact — component không tự đọc quyền.
  assert.match(F, /commissionWidget:\s*mv\s*\?\s*\{/,
    'return commissionWidget = mv ? {...} : null (redact server-side)');
  assert.match(W, /if\s*\(widget\s*==\s*null\)\s*return\s*null/,
    'widget null → return null (component không tự đọc quyền · D292 GUARD)');
});

test('K2b-A10 · DashboardV1Client wire widget với data.commissionWidget + timeframeRange + money', () => {
  assert.match(C, /<CommissionWidget[\s\S]{0,200}widget=\{data\.commissionWidget\}/,
    'render CommissionWidget với prop widget=data.commissionWidget');
  assert.match(C, /currentRange=\{data\.timeframeRange\}/,
    'currentRange=data.timeframeRange (kỳ picker hiện tại cho toggle "Xem đúng kỳ")');
  assert.match(C, /currentMoney=\{data\.money\}/,
    'currentMoney=data.money (số kỳ hiện tại cho toggle)');
});
