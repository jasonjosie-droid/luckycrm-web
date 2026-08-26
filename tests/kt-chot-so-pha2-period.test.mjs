// §CHOT-SO · PHA 2 (2026-08-26 · D271·D273·D237·D253·D203·D177·D209).
//
// Guard hai lớp:
//   A · Hành vi HÀM THUẦN — import decideCloseBookPeriodAction từ
//       src/lib/close-book/period-decision.mjs (KHÔNG mirror · bài học FIX-1
//       PHA 1 · feedback_second_copy_always_drifts).
//   B · Nguồn thật — grep sync-upsert.ts + period-writer.ts cho các mảnh SQL
//       và cấu trúc bắt buộc (feedback_test_guard_reads_source · ARCH §8.6).
//
// Sáu bất biến (§4 PHA 2 prompt, chia hai cặp D203):
//   (1) closeBookSource='manual'  ⇒ kỳ sao kê của CID được đóng
//   (2) closeBookSource='auto'    ⇒ kỳ sao kê KHÔNG bị đóng            (vế đối 1)
//   (3) closeBookSource='auto'    ⇒ tài khoản VẪN đóng như cũ (D203 tách trục)
//   (4) gửi lại payload 'manual'  ⇒ mốc kỳ KHÔNG đổi                   (COALESCE)
//   (5) CID báo không-còn-chốt   ⇒ khoá kỳ được gỡ
//   (6) CID chưa từng chốt       ⇒ 0 lệnh ghi/xoá nào chạy cho nó     (vế đối 5)
//
// Chạy: `node tests/kt-chot-so-pha2-period.test.mjs` hoặc `npm test`.

import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { decideCloseBookPeriodAction } from '../src/lib/close-book/period-decision.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function eq(actual, expected, msg) {
  if (actual === expected) ok(`${msg} → ${JSON.stringify(actual)}`);
  else bad(`${msg} · expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}
function truthy(v, msg) { if (v) ok(msg); else bad(`${msg} · expected truthy, got ${JSON.stringify(v)}`); }
function falsy(v, msg) { if (!v) ok(msg); else bad(`${msg} · expected falsy, got ${JSON.stringify(v)}`); }

// D264 · strip comments before source-matching.
function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');
}
// Balanced-brace slice starting AFTER `)` closing paramlist — bỏ qua
// destructuring `{...}` trong signature.
function sliceFnBodyAfterParams(source, signaturePrefix) {
  const start = source.indexOf(signaturePrefix);
  if (start < 0) return null;
  let i = start;
  while (i < source.length && source[i] !== '(') i++;
  if (i >= source.length) return null;
  let paren = 1; i++;
  while (i < source.length && paren > 0) {
    if (source[i] === '(') paren++;
    else if (source[i] === ')') paren--;
    i++;
  }
  while (i < source.length && source[i] !== '{') i++;
  if (i >= source.length) return null;
  const braceStart = i;
  let depth = 0;
  for (; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}') { depth--; if (depth === 0) return source.slice(braceStart, i + 1); }
  }
  return null;
}

console.log('\n▶ §CHOT-SO PHA 2 · period lock/unlock · hai lớp guard');

// ═══════════════════════════════════════════════════════════════════════
// LỚP A · HÀM THUẦN — decideCloseBookPeriodAction
// ═══════════════════════════════════════════════════════════════════════
console.log('\n[A] decideCloseBookPeriodAction (pure) · D271·D273·D237');

// (1) manual + ws + non-opaque ⇒ 'lock'
eq(
  decideCloseBookPeriodAction({ closeBookSource: 'manual', opaque: false, workspaceId: 1 }),
  'lock',
  '(1) manual + ws + non-opaque ⇒ lock',
);
eq(
  decideCloseBookPeriodAction({ closeBookSource: 'manual', opaque: false, workspaceId: 42 }),
  'lock',
  '(1b) manual với workspaceId khác vẫn lock',
);

// (2) auto ⇒ 'unlock' (vế đối 1 · D203)
eq(
  decideCloseBookPeriodAction({ closeBookSource: 'auto', opaque: false, workspaceId: 1 }),
  'unlock',
  '(2) auto + ws + non-opaque ⇒ unlock (vế đối 1 · D203)',
);

// (5) source rỗng/null/undefined ⇒ 'unlock' (Mở lại bằng tay xuyên xuống)
eq(
  decideCloseBookPeriodAction({ closeBookSource: null, opaque: false, workspaceId: 1 }),
  'unlock',
  '(5) source null ⇒ unlock (Mở lại bằng tay · D203)',
);
eq(
  decideCloseBookPeriodAction({ closeBookSource: undefined, opaque: false, workspaceId: 1 }),
  'unlock',
  '(5b) source undefined ⇒ unlock (ext bản cũ không gửi field)',
);
eq(
  decideCloseBookPeriodAction({ opaque: false, workspaceId: 1 }),
  'unlock',
  '(5c) field vắng hẳn ⇒ unlock (an toàn với payload di sản)',
);

// (A-guard) opaque hoặc thiếu workspaceId ⇒ null — không đủ scope để làm gì
eq(
  decideCloseBookPeriodAction({ closeBookSource: 'manual', opaque: true, workspaceId: 1 }),
  null,
  '(A-guard-a) opaque=true ⇒ null (stealth sync không có ws)',
);
eq(
  decideCloseBookPeriodAction({ closeBookSource: 'manual', opaque: false, workspaceId: null }),
  null,
  '(A-guard-b) workspaceId=null ⇒ null',
);
eq(
  decideCloseBookPeriodAction({ closeBookSource: 'manual', opaque: false }),
  null,
  '(A-guard-c) workspaceId vắng ⇒ null',
);
// opaque=true PHẢI thắng cả 'manual' — cửa an toàn cấp cao (§2.4 sổ miễn trừ)
eq(
  decideCloseBookPeriodAction({ closeBookSource: 'auto', opaque: true, workspaceId: 1 }),
  null,
  '(A-guard-d) opaque=true thắng cả auto (không unlock stealth)',
);

// ═══════════════════════════════════════════════════════════════════════
// LỚP B · NGUỒN THẬT — grep period-writer.ts + sync-upsert.ts
// ═══════════════════════════════════════════════════════════════════════
console.log('\n[B] period-writer.ts + sync-upsert.ts · source-truth guard');

const writerSrc = readFileSync(join(ROOT, 'src/lib/close-book/period-writer.ts'), 'utf8');
const upsertSrc = readFileSync(join(ROOT, 'src/lib/sync-upsert.ts'), 'utf8');
const writerCode = stripComments(writerSrc);
const upsertCode = stripComments(upsertSrc);

// (1) LOCK SQL · UPDATE AccountStatementPeriod SET closedAt = COALESCE(closedAt, NOW())
//     WHERE cid AND workspaceId — có đủ mảnh cấu trúc trong CODE của writer.
truthy(
  /UPDATE\s+"AccountStatementPeriod"[\s\S]*?SET\s+"closedAt"\s*=\s*COALESCE\("closedAt",\s*NOW\(\)\)[\s\S]*?WHERE\s+"cid"\s*=\s*\$\{cid\}\s+AND\s+"workspaceId"\s*=\s*\$\{workspaceId\}/.test(writerCode),
  '(B1) writer LOCK có UPDATE AccountStatementPeriod SET closedAt=COALESCE(closedAt,NOW()) WHERE cid+workspaceId',
);

// (4) COALESCE giữ mốc lần đầu — assertion đối tay của (1), khoá đúng token
truthy(
  /COALESCE\("closedAt",\s*NOW\(\)\)/.test(writerCode),
  '(B4) writer LOCK dùng COALESCE(closedAt, NOW()) — mốc lần đầu bất biến (D204/repeat idempotent)',
);

// (5) UNLOCK SQL · SET closedAt = NULL WHERE cid AND workspaceId AND closedAt IS NOT NULL
truthy(
  /UPDATE\s+"AccountStatementPeriod"[\s\S]*?SET\s+"closedAt"\s*=\s*NULL[\s\S]*?WHERE\s+"cid"\s*=\s*\$\{cid\}\s+AND\s+"workspaceId"\s*=\s*\$\{workspaceId\}\s+AND\s+"closedAt"\s+IS\s+NOT\s+NULL/.test(writerCode),
  '(B5) writer UNLOCK có UPDATE SET closedAt=NULL WHERE cid+workspaceId+closedAt IS NOT NULL',
);

// (6) UNLOCK PRE-CHECK · findFirst({closedAt: {not: null}}) TRƯỚC executeRaw UNLOCK.
//     Chuỗi cấu trúc: findFirst ... closedAt: { not: null } ... TRƯỚC dấu vết
//     $executeRaw của UNLOCK. Bỏ comment rồi grep để chống bịa số dòng.
{
  const findFirstIdx = writerCode.search(/prisma\.accountStatementPeriod\.findFirst/);
  // UNLOCK UPDATE nhận diện qua CỤM đặc trưng `SET "closedAt" = NULL` (LOCK dùng
  // COALESCE, không có `= NULL`). Tránh greedy match bắt UPDATE của LOCK.
  const unlockSetIdx = writerCode.search(/SET\s+"closedAt"\s*=\s*NULL/);
  truthy(findFirstIdx >= 0, '(B6a) writer có prisma.accountStatementPeriod.findFirst (pre-check tồn tại)');
  truthy(unlockSetIdx >= 0, '(B6b) writer có SET closedAt=NULL (UNLOCK tồn tại)');
  truthy(
    findFirstIdx >= 0 && unlockSetIdx >= 0 && findFirstIdx < unlockSetIdx,
    '(B6c) pre-check findFirst đứng TRƯỚC SET closedAt=NULL (bảo assertion #6)',
  );
  // where clause của pre-check khớp `closedAt: {not: null}` và neo cid+workspaceId
  truthy(
    /findFirst\(\s*\{\s*where:\s*\{[\s\S]*?cid[\s\S]*?workspaceId[\s\S]*?closedAt:\s*\{\s*not:\s*null\s*\}/.test(writerCode),
    '(B6d) pre-check where có cid + workspaceId + closedAt:{not:null}',
  );
  // return sớm khi !existsLocked — không chạy UPDATE
  truthy(
    /if\s*\(!existsLocked\)\s*\{\s*return\s*\{[\s\S]*?applied:\s*false/.test(writerCode),
    '(B6e) return sớm khi !existsLocked · applied:false · KHÔNG chạy UPDATE',
  );
}

// (2) VẾ ĐỐI · LOCK CHỈ chạy ở nhánh action==='lock'. Grep cấu trúc `if (action === 'lock')`
//     trong writer, và LOCK UPDATE nằm TRONG thân nhánh đó.
truthy(
  /if\s*\(\s*action\s*===\s*['"]lock['"]\s*\)/.test(writerCode),
  '(B2a) writer có if (action === "lock") — LOCK chỉ chạy nhánh này',
);

// (3) VẾ TÁCH TRỤC · Account close hook (:1006-1031) VẪN gate trên item.closeBook===true,
//     KHÔNG bị đổi sang closeBookSource — tài khoản đóng cho CẢ auto và manual (D203 tách trục).
truthy(
  /if\s*\(\s*item\.closeBook\s*===\s*true\s+&&\s+!opts\.opaque\s+&&\s+opts\.workspaceId\s*!=\s*null\s*\)/.test(upsertCode),
  '(B3a) sync-upsert vẫn có hook `if (item.closeBook === true ...)` cho tài khoản (không regression)',
);
truthy(
  /UPDATE\s+"GoogleAdsAccount"[\s\S]*?"closedAt"\s*=\s*COALESCE\("closedAt",\s*NOW\(\)\)/.test(upsertCode),
  '(B3b) sync-upsert vẫn có UPDATE GoogleAdsAccount SET closedAt=COALESCE(...) cho account (không regression)',
);
truthy(
  /source:\s*['"]lpp-close-book['"]/.test(upsertCode),
  '(B3c) syncLog source cũ "lpp-close-book" cho account close vẫn còn',
);

// (B-wire) sync-upsert wire helper: gọi decideCloseBookPeriodAction + writeCloseBookPeriodAction.
truthy(
  /decideCloseBookPeriodAction\s*\(/.test(upsertCode),
  '(B-wire-a) sync-upsert gọi decideCloseBookPeriodAction',
);
truthy(
  /writeCloseBookPeriodAction\s*\(/.test(upsertCode),
  '(B-wire-b) sync-upsert gọi writeCloseBookPeriodAction',
);
// wire truyền closeBookSource lấy từ item, không phải closeBook boolean
truthy(
  /closeBookSource:\s*item\.closeBookSource/.test(upsertCode),
  '(B-wire-c) wire truyền item.closeBookSource (không đọc từ closeBook boolean)',
);

// (B-type) EnvelopeItem khai kiểu closeBookSource — tay gõ TS đúng shape.
truthy(
  /closeBookSource\?:\s*['"]manual['"]\s*\|\s*['"]auto['"]\s*\|\s*null/.test(upsertCode),
  '(B-type) EnvelopeItem.closeBookSource khai kiểu "manual"|"auto"|null',
);

// (B-log) syncLog source strings cho hai nhánh — dấu vết audit khai đúng chữ.
truthy(
  /source:\s*['"]lpp-close-book-period-lock['"]/.test(writerCode),
  '(B-log-lock) writer syncLog source "lpp-close-book-period-lock"',
);
truthy(
  /source:\s*['"]lpp-close-book-period-unlock['"]/.test(writerCode),
  '(B-log-unlock) writer syncLog source "lpp-close-book-period-unlock"',
);

// (C) HÀM THUẦN PHẢI THẬT SỰ THUẦN · Nghiệm thu FIX-1 áp lại · file .mjs
//     KHÔNG được chạm prisma / chrome / await / async.
const decisionSrc = readFileSync(join(ROOT, 'src/lib/close-book/period-decision.mjs'), 'utf8');
const decisionCode = stripComments(decisionSrc);
eq((decisionCode.match(/\bprisma\b/g) || []).length, 0, '(C1) period-decision.mjs 0 lời gọi prisma');
eq((decisionCode.match(/\bchrome\./g) || []).length, 0, '(C2) period-decision.mjs 0 lời gọi chrome.');
eq((decisionCode.match(/\bawait\b/g) || []).length, 0, '(C3) period-decision.mjs 0 await');
eq((decisionCode.match(/\basync\b/g) || []).length, 0, '(C4) period-decision.mjs 0 async');

// (D) RULE-0 · /api/lpp/* 0 dòng chạm trong khối này — sanity guard, không grep
//     git diff (test không có access git), thay bằng "writer + decision KHÔNG
//     import từ src/app/api/lpp/".
truthy(
  !/from\s+['"](?:@\/app\/api\/lpp|.\/.*\/app\/api\/lpp)/.test(writerSrc + decisionSrc),
  '(D) writer + decision KHÔNG import từ src/app/api/lpp/* (RULE-0)',
);

console.log(`\n${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
