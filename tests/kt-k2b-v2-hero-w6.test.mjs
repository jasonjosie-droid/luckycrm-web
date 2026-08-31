// K2b v2 · D311 clarify D304 · MỞ RỘNG hero W6 shape · 4 số RỜI (RECEIVED
// headline + Total/Approved/Pending literal split) · source-truth guard.
//
// N assertion = N đột biến (D177 · D281 · giáng THẬT vào artifact source).
// Strip comment (D264) trước match — memory `feedback_source_truth_guard_regex_anchors`.
//
// Bài học K2b v1 rollback sha 520c72a (crash /dashboard + widget bản 2):
// - Ⓜ MASTER mắt 4 vế ③ "Dễ mở rộng" KHÔNG grep widget sẵn có TRƯỚC PASS
//   ⇒ K2b v2 guard đầu tiên = ASSERTION "0 CommissionWidget.tsx file mới"
// - Bug crash chưa post-mortem ⇒ K2b v2 assertion "compute có try/catch fallback null"
//
// Đột biến chứng minh (RAW trong ship §11):
//   Ⓜ1 · xóa try/catch compute → K2b v2-A2 "try/catch defensive" đỏ
//   Ⓜ2 · filter APPROVED → PENDING → K2b v2-A5 "approvedUsd chỉ literal APPROVED" đỏ
//   Ⓜ3 · ctx.prev → ctx.range → K2b v2-A6 "prevRange = previousRange dịch lùi" đỏ
//   Ⓜ4 · xóa `if (mv)` gate → K2b v2-A1 "STAFF không tick commission = 4 field null" đỏ
//   Ⓜ5 · commissionPrev.reduce → commissionCur.reduce → K2b v2-A7 "compute kỳ prev, không kỳ current" đỏ

import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const T = readFileSync('src/lib/dashboard/types.ts', 'utf8');
const F = readFileSync('src/lib/dashboard/fetch-data.ts', 'utf8');
const W = readFileSync('src/app/(dash)/dashboard/widgets/HeroBigW6.tsx', 'utf8');

function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
}
const T_CODE = stripComments(T);
const F_CODE = stripComments(F);
const W_CODE = stripComments(W);

test('K2b-v2-A0 · KHÔNG có CommissionWidget.tsx (RULE-3 · D311 GUARD · bài học K2b v1 rollback)', () => {
  // MẮT 4 nâng luật · MASTER Ⓜ mắt 4 vế ③+⑤ PHẢI grep widget sẵn có.
  // K2b v2 KHÔNG tạo file widget mới song song hero W6 (RULE-3 bản 2).
  const widgetsDir = 'src/app/(dash)/dashboard/widgets';
  const files = readdirSync(widgetsDir);
  assert.ok(!files.includes('CommissionWidget.tsx'),
    'CommissionWidget.tsx KHÔNG được tồn tại (K2b v1 rollback lý do · D311 GUARD)');
});

test('K2b-v2-A1 · HeroW6 shape mở 5 field optional (KHÔNG rename commissionUsd)', () => {
  assert.match(T_CODE, /receivedUsd\?:\s*number\s*\|\s*null/, 'receivedUsd optional nullable');
  assert.match(T_CODE, /totalUsd\?:\s*number\s*\|\s*null/, 'totalUsd optional nullable');
  assert.match(T_CODE, /approvedUsd\?:\s*number\s*\|\s*null/, 'approvedUsd optional nullable');
  assert.match(T_CODE, /pendingUsd\?:\s*number\s*\|\s*null/, 'pendingUsd optional nullable');
  // FIX-3 (seam #4) narrows to Omit<TimeframeRange, 'fromDate' | 'toDate'>; both raw and narrowed shapes accepted here.
  assert.match(T_CODE, /prevRange\?:\s*(?:Omit<\s*TimeframeRange|TimeframeRange)/,
    'prevRange optional TimeframeRange (or narrowed via Omit<> per FIX-3 seam #4)');
  // Backward-compat: commissionUsd GIỮ nguyên (consumer analytics-hub/commission/page.tsx:154)
  assert.match(T_CODE, /commissionUsd:\s*number\s*\|\s*null/,
    'commissionUsd giữ nguyên (backward-compat consumer analytics-hub)');
});

test('K2b-v2-A2 · fetch-data compute có try/catch defensive (bài học K2b v1 crash)', () => {
  // Compute block bọc try/catch — nếu row bất thường, fallback null · không crash.
  assert.match(F_CODE, /w6ReceivedUsd:\s*number\s*\|\s*null\s*=\s*null/, 'khởi w6ReceivedUsd=null');
  assert.match(F_CODE, /try\s*\{[\s\S]*?w6ReceivedUsd\s*=\s*commissionPrev\.reduce/,
    'try/catch bọc compute (fallback null khi throw)');
  assert.match(F_CODE, /catch\s*\(e\)\s*\{[\s\S]*?console\.error\('\[K2b-v2\]/,
    'catch block console.error log · fallback null');
});

test('K2b-v2-A3 · fetch-data compute LUÔN (đứng TRƯỚC if(ctx.compare) block)', () => {
  const idxCompute = F_CODE.indexOf('w6ReceivedUsd = commissionPrev.reduce');
  const idxIfCompare = F_CODE.indexOf('if (ctx.compare)');
  assert.ok(idxCompute > 0, 'compute w6ReceivedUsd tồn tại');
  assert.ok(idxIfCompare > 0, 'if(ctx.compare) block tồn tại');
  assert.ok(idxCompute < idxIfCompare,
    'compute ĐỨNG TRƯỚC if(ctx.compare) → compute LUÔN không gate compare');
});

test('K2b-v2-A4 · headline = receivedUsd, Total = totalUsd, alias commissionUsd cho kỳ prev', () => {
  // receivedUsd filter status='RECEIVED' literal (không isReceivedStatus vì unknown-default drift).
  assert.match(F_CODE, /r\?\.status\s*===\s*'RECEIVED'.*commissionRowUsdWithCtx/,
    'receivedUsd filter r.status==="RECEIVED" literal đúng schema.prisma:1420');
  // totalUsd = all-status reduce (alias commissionUsd cho kỳ prev).
  assert.match(F_CODE, /w6TotalUsd\s*=\s*commissionPrev\.reduce\(\s*\(s,\s*r\)\s*=>\s*s\s*\+\s*commissionRowUsdWithCtx/,
    'totalUsd = commissionPrev.reduce all-status (alias commissionUsd cho kỳ prev)');
});

test('K2b-v2-A5 · approvedUsd + pendingUsd literal TÁCH (D311 clarify · không gộp)', () => {
  // K2b v2 · D311 clarify · TÁCH 4 số RỜI (không gộp PENDING/APPROVED như K2b v1).
  assert.match(F_CODE, /r\?\.status\s*===\s*'APPROVED'/, 'approvedUsd filter APPROVED literal');
  assert.match(F_CODE, /r\?\.status\s*===\s*'PENDING'/, 'pendingUsd filter PENDING literal');
  // KHÔNG có literal SETTLED (K2b v1 drift enum · MASTER commit doc f669dc1 sửa).
  assert.doesNotMatch(F_CODE, /r\.status\s*===\s*'SETTLED'/,
    'KHÔNG dùng literal SETTLED (không tồn tại trong enum · K2b v1 drift)');
});

test('K2b-v2-A6 · hero.w6.prevRange = ctx.prev (previousRange dịch lùi 1 tháng)', () => {
  // D304 vế 2 · GATE G6: widget kỳ = previousRange = ctx.prev (fetch-data.ts:214).
  assert.match(F_CODE, /prevRange:\s*ctx\.prev/,
    'assemble w6.prevRange = ctx.prev (không ctx.range · dịch lùi 1 tháng cùng độ dài)');
});

test('K2b-v2-A7 · compute reuse commissionPrev (kỳ prev, không kỳ current)', () => {
  // Widget kỳ picker−1-tháng ⇒ compute reuse commissionPrev (line 1147 hoisted).
  // KHÔNG dùng commissionCur (kỳ picker hiện tại · sẽ sai semantic D304 vế 1).
  const receivedMatch = F_CODE.match(/w6ReceivedUsd\s*=\s*(\w+)\.reduce/);
  assert.ok(receivedMatch, 'w6ReceivedUsd compute có `.reduce` pattern');
  assert.equal(receivedMatch[1], 'commissionPrev',
    'w6ReceivedUsd compute reuse commissionPrev (không commissionCur)');
});

test('K2b-v2-A8 · redact server-side !mv ⇒ 4 field null (STAFF không tick commission)', () => {
  // Redact tại điểm assemble · `if (ctx.moneyVisible) { compute } else { giữ null }`.
  // Dùng ctx.moneyVisible trực tiếp (block-scoped `mv` khai sau line 1407 · tsc order).
  assert.match(F_CODE, /if\s*\(ctx\.moneyVisible\)\s*\{[\s\S]*?w6ReceivedUsd\s*=/,
    'compute bọc trong if(ctx.moneyVisible) · !mv ⇒ 4 field null');
  // Return payload assemble 5 field từ w6ReceivedUsd/etc (null nếu !mv).
  assert.match(F_CODE, /receivedUsd:\s*w6ReceivedUsd/, 'return w6.receivedUsd = w6ReceivedUsd');
  assert.match(F_CODE, /totalUsd:\s*w6TotalUsd/, 'return w6.totalUsd = w6TotalUsd');
  assert.match(F_CODE, /approvedUsd:\s*w6ApprovedUsd/, 'return w6.approvedUsd = w6ApprovedUsd');
  assert.match(F_CODE, /pendingUsd:\s*w6PendingUsd/, 'return w6.pendingUsd = w6PendingUsd');
});

test('K2b-v2-A9 · HeroBigW6 UI: headline = receivedUsd khi state=prev, commissionUsd khi state=current', () => {
  // Toggle client state · fallback Lối P (D311 body VI · 4 số current đối xứng defer wave 3).
  assert.match(W_CODE, /useState<'prev'\s*\|\s*'current'>\('prev'\)/,
    'useState mặc định "prev" (kỳ picker−1-tháng)');
  assert.match(W_CODE, /headlineUsd\s*=\s*isPrevMode\s*\?\s*\(w6\.receivedUsd\s*\?\?\s*null\)\s*:\s*w6\.commissionUsd/,
    'headline = receivedUsd (prev) hoặc commissionUsd (current fallback)');
  // 3 số phụ CHỈ khi state=prev (không hiển kỳ current · Lối P defer wave 3).
  assert.match(W_CODE, /\{isPrevMode\s*&&\s*\(/,
    '3 số phụ CHỈ hiển khi isPrevMode=true');
});

test('K2b-v2-A10 · HeroBigW6 render 3 số phụ: Total/Approved/Pending (D311 4 số RỜI + phân biệt bằng nhãn)', () => {
  assert.match(W_CODE, /Total\s*<span[^>]*tabular-nums[^>]*>\{fmtUsd\(w6\.totalUsd/,
    'render "Total" + fmtUsd(w6.totalUsd) tabular-nums');
  assert.match(W_CODE, /Approved\s*<span[^>]*tabular-nums[^>]*>\{fmtUsd\(w6\.approvedUsd/,
    'render "Approved" + fmtUsd(w6.approvedUsd) tabular-nums');
  assert.match(W_CODE, /Pending\s*<span[^>]*tabular-nums[^>]*>\{fmtUsd\(w6\.pendingUsd/,
    'render "Pending" + fmtUsd(w6.pendingUsd) tabular-nums');
  // K-DASH-HEADLINE (D323/D327/D333 · 31/08) đưa toàn bộ sub-line xuống PAPER
  // — chỉ 34px number ở lại trên coloured band (WCAG 1.4.3 large-text 3.0 floor).
  // Phân biệt semantic Approved/Pending chuyển kênh: từ MÀU sang aria-label
  // (rõ hơn cho screen reader). Số dùng text-primary (đậm) trên paper để nổi
  // bật; label pattern dùng text-secondary. Assertion kiểm aria-label còn đủ
  // trên hai span + số dùng text-primary trong tabular-nums.
  assert.match(W_CODE, /aria-label="Approved"/,
    'Approved giữ aria-label (semantic distinction · screen reader vẫn phân biệt)');
  assert.match(W_CODE, /aria-label="Pending"/,
    'Pending giữ aria-label');
  // K-DASH-HEADLINE vế 2 · cả ba số phụ nằm trên paper với text-primary (đọc
  // rõ trên bg-surface-panel · CR 17.93 per globals.css:163).
  const subLines = W_CODE.split('\n').filter((l) => /aria-label="(Approved|Pending)"/.test(l) || /Total\s*<span[^>]*tabular-nums/.test(l));
  assert.ok(
    subLines.every((l) => /tabular-nums text-primary/.test(l)),
    'Total/Approved/Pending sub-number dùng text-primary trên paper (K-DASH-HEADLINE vế 2 · off the coloured band)',
  );
});

test('K2b-v2-A11 · HeroBigW6 GIỮ showChip logic (data health signal · MASTER nhắc)', () => {
  // MASTER nhắc: showChip = w6.commissionUsd === 0 && dataHealth.commissionEntriesNonUsd > 0.
  // Backward-compat consumer analytics-hub/commission/page.tsx:154 giữ commissionUsd.
  assert.match(W_CODE, /const showChip\s*=\s*w6\.commissionUsd\s*===\s*0\s*&&\s*dataHealth\.commissionEntriesNonUsd\s*>\s*0/,
    'showChip logic giữ (data health signal quan trọng)');
});

test('K2b-v2-A12 · HeroBigW6 KHÔNG chép công thức commission-usd (RULE-3)', () => {
  // Widget nhận số aggregate từ payload · không import commission-usd helper.
  assert.doesNotMatch(W_CODE, /commissionRowUsd|isReceivedStatus|saleRateVnd/,
    'widget không import/gọi helper commission-usd (RULE-3)');
});
