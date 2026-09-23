// §CHOT-SO-SERVER · khối ⑧ · D267 · D277·D278·D288 (2026-08-28).
//
// Guard hai lớp (khuôn PHA 2):
//   A · Hành vi HÀM THUẦN — import decideCloseBookReopen từ
//       src/lib/close-book/period-decision.mjs (KHÔNG mirror · D209 RULE-3).
//   B · Nguồn thật — grep period-writer.ts + sync-upsert.ts + can-clear + access.ts
//       cho các cấu trúc bắt buộc (feedback_test_guard_reads_source · ARCH §8.6).
//
// Bất biến D177 · D281 (đột biến giáng file thật, hoàn tác sạch):
//   ⓐ decision trả 'unlock-request' khi source vắng/absence ⇒ test decision đỏ
//   ⓑ writer thi hành unlock records-path bỏ gọi canClearCloseBookLock         ⇒ B-wire đỏ
//   ⓒ records path nhận `manual-reopen` trên opaque ⇒ (A-guard) đỏ
//   ⓓ (PHA B ext) reopen quay lại XOÁ record thay tombstone ⇒ test ext đỏ
//   ⓔ canClearCloseBookLock đột biến luôn-TRUE (STAFF không sở hữu vẫn gỡ)    ⇒ D-role đỏ
//
// Chạy: `node tests/kt-chot-so-server.test.mjs` hoặc `npm test`.

import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { decideCloseBookReopen, decideCloseBookLockRecord } from '../src/lib/close-book/period-decision.mjs';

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

// D264 · strip comments trước source-matching.
function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');
}

console.log('\n▶ §CHOT-SO-SERVER · records path + cửa quyền · hai lớp guard');

// ═══════════════════════════════════════════════════════════════════════
// LỚP A · HÀM THUẦN — decideCloseBookReopen
// ═══════════════════════════════════════════════════════════════════════
console.log('\n[A] decideCloseBookReopen (pure) · D288 · D277');

// (A1) manual-reopen + ws + non-opaque ⇒ 'unlock-request'
eq(
  decideCloseBookReopen({ source: 'manual-reopen', opaque: false, workspaceId: 1 }),
  'unlock-request',
  '(A1) manual-reopen + ws + non-opaque ⇒ unlock-request',
);
eq(
  decideCloseBookReopen({ source: 'manual-reopen', opaque: false, workspaceId: 42 }),
  'unlock-request',
  '(A1b) manual-reopen với workspaceId khác vẫn unlock-request',
);

// (A2) D288 GUARD vế 1 — ABSENCE ⇒ null (reinstall/mất data KHÔNG gỡ)
eq(
  decideCloseBookReopen({ source: null, opaque: false, workspaceId: 1 }),
  null,
  '(A2) source null ⇒ null (D288 GUARD vế 1 · reinstall vô hại)',
);
eq(
  decideCloseBookReopen({ source: undefined, opaque: false, workspaceId: 1 }),
  null,
  '(A2b) source undefined ⇒ null',
);
eq(
  decideCloseBookReopen({ opaque: false, workspaceId: 1 }),
  null,
  '(A2c) field vắng hẳn ⇒ null',
);

// (A3) D277 — records path KHÔNG nhận 'manual' (items path đã lo, tránh double-lock)
eq(
  decideCloseBookReopen({ source: 'manual', opaque: false, workspaceId: 1 }),
  null,
  '(A3) source manual trên records ⇒ null (D277 · items path đã lo)',
);
eq(
  decideCloseBookReopen({ source: 'auto', opaque: false, workspaceId: 1 }),
  null,
  '(A3b) source auto trên records ⇒ null',
);

// (A-guard-opaque) D288 GUARD vế 3 — opaque ⇒ null (không có identity)
eq(
  decideCloseBookReopen({ source: 'manual-reopen', opaque: true, workspaceId: 1 }),
  null,
  '(A-guard-a) opaque=true thắng manual-reopen (D288 GUARD vế 3)',
);

// (A-guard-ws) thiếu workspaceId ⇒ null
eq(
  decideCloseBookReopen({ source: 'manual-reopen', opaque: false, workspaceId: null }),
  null,
  '(A-guard-b) workspaceId=null ⇒ null',
);
eq(
  decideCloseBookReopen({ source: 'manual-reopen', opaque: false }),
  null,
  '(A-guard-c) workspaceId vắng ⇒ null',
);

// ═══════════════════════════════════════════════════════════════════════
// LỚP A4 · FIX-C rev3 · decideCloseBookLockRecord (records path VẾ LOCK)
// ═══════════════════════════════════════════════════════════════════════
console.log('\n[A4-lock-record] decideCloseBookLockRecord (pure) · FIX-C rev3 · D277 records path lock');

// (A4-1) source='manual' + ws + non-opaque ⇒ 'lock-request'
eq(
  decideCloseBookLockRecord({ source: 'manual', opaque: false, workspaceId: 1 }),
  'lock-request',
  '(A4-1) manual + ws + non-opaque ⇒ lock-request (bug PHA B fix: panel Chốt sổ CID không snapshot pending vẫn tới server)',
);
eq(
  decideCloseBookLockRecord({ source: 'manual', opaque: false, workspaceId: 42 }),
  'lock-request',
  '(A4-1b) manual với workspaceId khác vẫn lock-request',
);

// (A4-2) 'manual-reopen' KHÔNG rơi vào nhánh lock (mutually exclusive với decideCloseBookReopen)
eq(
  decideCloseBookLockRecord({ source: 'manual-reopen', opaque: false, workspaceId: 1 }),
  null,
  '(A4-2) manual-reopen ⇒ null (mutually exclusive · decideCloseBookReopen handle)',
);

// (A4-3) opaque/absence/auto ⇒ null (D288 vế 3 kế thừa)
eq(
  decideCloseBookLockRecord({ source: 'manual', opaque: true, workspaceId: 1 }),
  null,
  '(A4-3-opaque) opaque=true thắng manual (D288 vế 3)',
);
eq(
  decideCloseBookLockRecord({ source: 'manual', opaque: false, workspaceId: null }),
  null,
  '(A4-3-ws) workspaceId=null ⇒ null',
);
eq(
  decideCloseBookLockRecord({ source: null, opaque: false, workspaceId: 1 }),
  null,
  '(A4-3-null) source null ⇒ null (records[] không nên rơi vào đây)',
);
eq(
  decideCloseBookLockRecord({ source: 'auto', opaque: false, workspaceId: 1 }),
  null,
  '(A4-3-auto) source auto trên records ⇒ null (auto không cần lock server-side)',
);

// ═══════════════════════════════════════════════════════════════════════
// LỚP B · NGUỒN THẬT — grep sync-upsert + period-writer + can-clear + access
// ═══════════════════════════════════════════════════════════════════════
console.log('\n[B] source-truth grep · period-writer + sync-upsert + can-clear + access');

const writerSrc  = readFileSync(join(ROOT, 'src/lib/close-book/period-writer.ts'), 'utf8');
const upsertSrc  = readFileSync(join(ROOT, 'src/lib/sync-upsert.ts'), 'utf8');
const canClrSrc  = readFileSync(join(ROOT, 'src/lib/close-book/can-clear-close-book-lock.ts'), 'utf8');
const accessSrc  = readFileSync(join(ROOT, 'src/lib/access.ts'), 'utf8');
const decisionSrc = readFileSync(join(ROOT, 'src/lib/close-book/period-decision.mjs'), 'utf8');

const writerCode  = stripComments(writerSrc);
const upsertCode  = stripComments(upsertSrc);
const canClrCode  = stripComments(canClrSrc);
const accessCode  = stripComments(accessSrc);
const decisionCode = stripComments(decisionSrc);

// (B-writer) writer LOCK có `closedByUserId = COALESCE("closedByUserId", ${...}::int)`
truthy(
  /SET\s+"closedAt"[\s\S]*?COALESCE\("closedAt",\s*NOW\(\)\)[\s\S]*?"closedByUserId"\s*=\s*COALESCE\("closedByUserId",\s*\$\{ownerUserId\s*\?\?\s*null\}::int\)/.test(writerCode),
  '(B-writer-lock) writer LOCK stamp closedByUserId qua COALESCE (D277 · first-close-wins · cast ::int)',
);

// (B-writer-unlock) writer UNLOCK set NULL cả hai cột
truthy(
  /SET\s+"closedAt"\s*=\s*NULL[\s\S]*?"closedByUserId"\s*=\s*NULL/.test(writerCode),
  '(B-writer-unlock) writer UNLOCK set NULL cả closedAt lẫn closedByUserId',
);

// (B-writer-denied) writer có helper logCloseBookUnlockDenied
truthy(
  /export\s+async\s+function\s+logCloseBookUnlockDenied\s*\(/.test(writerCode),
  '(B-writer-denied) writer export logCloseBookUnlockDenied',
);
truthy(
  /source:\s*['"]lpp-close-book-period-unlock-denied['"]/.test(writerCode),
  '(B-writer-denied-src) syncLog source "lpp-close-book-period-unlock-denied" (đếm, không im · ARCH §8.2)',
);

// (B-wire) sync-upsert wire records path
truthy(
  /decideCloseBookReopen\s*\(/.test(upsertCode),
  '(B-wire-decide) sync-upsert gọi decideCloseBookReopen',
);
truthy(
  /canClearCloseBookLock\s*\(/.test(upsertCode),
  '(B-wire-canclear) sync-upsert gọi canClearCloseBookLock (F6 · D278 GUARD)',
);
truthy(
  /logCloseBookUnlockDenied\s*\(/.test(upsertCode),
  '(B-wire-denied) sync-upsert gọi logCloseBookUnlockDenied cho FALSE path',
);
// Vòng lặp records: `for (const record of body.closeBookRecords ?? [])`
truthy(
  /for\s*\(\s*const\s+record\s+of\s+body\.closeBookRecords\s*\?\?\s*\[\]\s*\)/.test(upsertCode),
  '(B-wire-loop) sync-upsert có `for (const record of body.closeBookRecords ?? [])` (backward-compat cứng)',
);

// (B-type) EnvelopeCloseBookRecord union khai đúng — chở 'manual-reopen'
truthy(
  /source:\s*['"]manual['"]\s*\|\s*['"]auto['"]\s*\|\s*['"]manual-reopen['"]\s*\|\s*null/.test(upsertCode),
  '(B-type-record) EnvelopeCloseBookRecord.source union chứa "manual-reopen"',
);
// Envelope thêm trường closeBookRecords?
truthy(
  /closeBookRecords\?:\s*EnvelopeCloseBookRecord\[\]/.test(upsertCode),
  '(B-type-env) Envelope.closeBookRecords? khai kiểu EnvelopeCloseBookRecord[]',
);

// (B-precedence) items path GIỮ union cũ 'manual'|'auto'|null (F3 · KHÔNG chở manual-reopen)
truthy(
  /closeBookSource\?:\s*['"]manual['"]\s*\|\s*['"]auto['"]\s*\|\s*null\s*;/.test(upsertCode),
  '(B-precedence) EnvelopeItem.closeBookSource GIỮ union cũ "manual"|"auto"|null (F3 · contract không đổi)',
);

// (B-writer-reuse) records path REUSE writeCloseBookPeriodAction với action='unlock'
truthy(
  /writeCloseBookPeriodAction\s*\(\s*\{[\s\S]{0,200}?action:\s*['"]unlock['"]/.test(upsertCode),
  '(B-writer-reuse) records path REUSE writer khối ② action="unlock" (assertion [E] ONE writer GIỮ)',
);

// (B-lock-workspace-lookup) FIX-D rev4 · D289 vế 1: records loop TRƯỚC gate/writer
// phải lookup `prisma.accountStatementPeriod.findFirst({where:{cid: rawCid}})` để
// lấy workspaceId thật của period. Bug FIX-C rev3: dùng opts.workspaceId (ws ext
// token) mismatched với ws period ⇒ writer 'lock' chạy 58 lần với ws sai ⇒ 0 rows
// affected. Assertion neo token `findFirst` cạnh `cid: rawCid` trong records loop.
truthy(
  /prisma\.accountStatementPeriod\.findFirst\s*\(\s*\{\s*where:\s*\{\s*cid:\s*rawCid[\s\S]{0,120}?workspaceId:\s*true/.test(upsertCode),
  '(B-lock-workspace-lookup) records loop lookup existingPeriod.workspaceId từ AccountStatementPeriod TRƯỚC gate/writer (D289 vế 1)',
);
// D289 GUARD: existingPeriod NULL ⇒ continue (không INSERT period mới trong records).
truthy(
  /if\s*\(\s*!existingPeriod\s*\)\s*continue\s*;/.test(upsertCode),
  '(B-lock-no-period-skip) records loop `if (!existingPeriod) continue` (D289 GUARD: KHÔNG INSERT period mới)',
);
// targetWorkspaceId khai biến — không dùng lại opts.workspaceId trong writer/gate.
truthy(
  /const\s+targetWorkspaceId\s*=\s*existingPeriod\.workspaceId\s*;/.test(upsertCode),
  '(B-lock-target-ws-decl) `const targetWorkspaceId = existingPeriod.workspaceId` — biến trung gian rõ ràng',
);

// (B-lock-canClear-gate) FIX-D rev4 · D289 vế 2: nhánh 'lock-request' PHẢI có
// canClearCloseBookLock (đối xứng với unlock). Rev3 KHÔNG gate ⇒ bug ws mismatch
// leo quyền chéo tenant tiềm năng. Đếm số lần canClearCloseBookLock xuất hiện
// trong upsertCode: PHẢI ≥2 (1 cho lock branch + 1 cho unlock branch).
{
  const canClearCalls = (upsertCode.match(/canClearCloseBookLock\s*\(/g) || []).length;
  truthy(
    canClearCalls >= 2,
    `(B-lock-canClear-gate) canClearCloseBookLock gọi ≥2 lần (lock + unlock đối xứng); got ${canClearCalls}`,
  );
}
// logCloseBookLockDenied phải xuất hiện (đối xứng logCloseBookUnlockDenied).
truthy(
  /logCloseBookLockDenied\s*\(/.test(upsertCode),
  '(B-lock-denied-log) sync-upsert gọi logCloseBookLockDenied cho FALSE path (đối xứng unlock-denied)',
);

// (B-lock-uses-target-ws) FIX-D rev4 Ⓜⓘ core: writer 'lock' PHẢI nhận targetWorkspaceId,
// KHÔNG opts.workspaceId. Neo cụ thể call site writer với action='lock'.
truthy(
  /writeCloseBookPeriodAction\s*\(\s*\{[\s\S]{0,300}?workspaceId:\s*targetWorkspaceId[\s\S]{0,200}?action:\s*['"]lock['"]/.test(upsertCode),
  '(B-lock-uses-target-ws) writer action="lock" nhận `workspaceId: targetWorkspaceId` (chống Ⓜⓘ mutation về opts.workspaceId)',
);
// Đối xứng: writer 'unlock' cũng dùng targetWorkspaceId (D289 áp cho cả hai nhánh).
truthy(
  /writeCloseBookPeriodAction\s*\(\s*\{[\s\S]{0,300}?workspaceId:\s*targetWorkspaceId[\s\S]{0,200}?action:\s*['"]unlock['"]/.test(upsertCode),
  '(B-unlock-uses-target-ws) writer action="unlock" cũng nhận `workspaceId: targetWorkspaceId` (D289 đối xứng)',
);
// Belt-and-suspenders D289 GUARD: trong RECORDS LOOP BODY, KHÔNG có
// `writeCloseBookPeriodAction({..., workspaceId: opts.workspaceId, ...})` —
// cấm quay lại bug FIX-C. (Items path :1076 GIỮ opts.workspaceId hợp lệ vì
// item ws khớp token ws; records path bug là vì record không mang ws.)
// Trích thân for-loop `for (const record of body.closeBookRecords ...)` bằng
// balanced-brace, chỉ kiểm phạm vi đó.
{
  const loopStart = upsertCode.search(/for\s*\(\s*const\s+record\s+of\s+body\.closeBookRecords/);
  truthy(loopStart >= 0, '(B-no-opts-ws-anchor) tìm thấy records loop trong upsertCode');
  // Bỏ tới `{` mở body của for-loop, rồi balanced-brace.
  let i = loopStart;
  while (i < upsertCode.length && upsertCode[i] !== '{') i++;
  let depth = 0;
  const bodyStart = i;
  for (; i < upsertCode.length; i++) {
    if (upsertCode[i] === '{') depth++;
    else if (upsertCode[i] === '}') { depth--; if (depth === 0) break; }
  }
  const loopBody = upsertCode.slice(bodyStart, i + 1);
  falsy(
    /writeCloseBookPeriodAction\s*\(\s*\{[\s\S]{0,300}?workspaceId:\s*opts\.workspaceId/.test(loopBody),
    '(B-no-opts-ws) records loop body 0 lời gọi writer dùng `opts.workspaceId` (D289 GUARD chống quay lại bug FIX-C)',
  );
}
// period-writer.ts export logCloseBookLockDenied — source truth cho helper mới.
truthy(
  /export\s+async\s+function\s+logCloseBookLockDenied\s*\(/.test(writerCode),
  '(D-writer-lock-denied) period-writer.ts export logCloseBookLockDenied',
);
truthy(
  /source:\s*['"]lpp-close-book-period-lock-denied['"]/.test(writerCode),
  '(D-writer-lock-denied-src) syncLog source "lpp-close-book-period-lock-denied" (audit tách bạch unlock-denied)',
);

// (B-lock-record-writer-called) FIX-C rev3: records path có nhánh 'lock-request'
// gọi writer action='lock'. Chống Ⓜⓗ mutation bỏ nhánh.
truthy(
  /decideCloseBookLockRecord\s*\(/.test(upsertCode),
  '(B-lock-record-decide) sync-upsert gọi decideCloseBookLockRecord (FIX-C rev3 · vế lock đối xứng)',
);
truthy(
  /lockAction\s*===\s*['"]lock-request['"]/.test(upsertCode),
  '(B-lock-record-branch) sync-upsert có nhánh `lockAction === "lock-request"`',
);
truthy(
  /writeCloseBookPeriodAction\s*\(\s*\{[\s\S]{0,200}?action:\s*['"]lock['"]/.test(upsertCode),
  '(B-lock-record-writer-called) records path lock nhánh gọi writer action="lock" (assertion [E] REUSE, không viết writer thứ 2)',
);
// Precedence: lock branch đứng TRƯỚC reopen branch (else records manual sẽ bị
// reopen check trước ⇒ null, không tới lock — thứ tự quan trọng).
{
  const lockIdx = upsertCode.search(/lockAction\s*===\s*['"]lock-request['"]/);
  const reopenIdx = upsertCode.search(/reopenAction\s*!==\s*['"]unlock-request['"]/);
  truthy(
    lockIdx >= 0 && reopenIdx >= 0 && lockIdx < reopenIdx,
    '(B-lock-record-order) lock nhánh đứng TRƯỚC reopen check (records[].source=manual xử ở lock trước khi tới reopen)',
  );
}

// ═══════════════════════════════════════════════════════════════════════
// LỚP D · can-clear-close-book-lock · D278 GUARD
// ═══════════════════════════════════════════════════════════════════════
console.log('\n[D] can-clear-close-book-lock · D278 · role gate + own-CID REUSE');

// (D-role) role gate cho FOUNDER/LEADER — literal Set
truthy(
  /new\s+Set\(\[\s*['"]FOUNDER['"]\s*,\s*['"]LEADER['"]\s*\]\)/.test(canClrCode),
  '(D-role) role gate literal Set(["FOUNDER","LEADER"])',
);

// (D-membership) membership.findUnique bằng khoá composite userId_workspaceId
truthy(
  /prisma\.membership\.findUnique\s*\(\s*\{[\s\S]*?userId_workspaceId:\s*\{\s*userId\s*,\s*workspaceId\s*\}/.test(canClrCode),
  '(D-membership) membership.findUnique dùng khoá composite userId_workspaceId',
);

// (D-own-reuse) can-clear IMPORT ownCidWhere từ access — CẤM chép predicate hai lần
truthy(
  /import\s*\{[^}]*ownCidWhere[^}]*\}\s*from\s*['"]\.\.\/access['"]/.test(canClrCode),
  '(D-own-reuse) can-clear import ownCidWhere từ access.ts (D278 GUARD · CẤM chép predicate)',
);

// (D-own-scope) findFirst có AND cid + workspaceId + ownCidWhere(...)
truthy(
  /findFirst\s*\(\s*\{[\s\S]*?AND:\s*\[[\s\S]*?cid,\s*workspaceId[\s\S]*?ownCidWhere\s*\(/.test(canClrCode),
  '(D-own-scope) own-CID check neo (cid + workspaceId) TRÁNH cross-tenant leak',
);

// (D-no-session-claim) canClearCloseBookLock KHÔNG nhận role/wsId từ tham số dạng "raw" —
// Args field khai đủ tên (userId/workspaceId là DANH TÍNH RESOLVE, khớp phiên).
falsy(
  /isElevated\s*[:?]/.test(canClrCode),
  '(D-no-session-claim) can-clear KHÔNG đọc isElevated từ tham số (ARCH §2.3 luật âm)',
);

// (D-owned-derived) return CUỐI của canClearCloseBookLock phải DERIVE từ `owned`
// (kết quả findFirst), KHÔNG được literal `true`. Ⓜⓔ mutation "luôn-TRUE" (STAFF
// không sở hữu vẫn gỡ) sẽ bị bắt tại đây.
truthy(
  /return\s+!!owned\s*;/.test(canClrCode),
  '(D-owned-derived) can-clear return derive `!!owned` (chống Ⓜⓔ mutation luôn-TRUE)',
);

// (D-role-gate-literal) role gate PHẢI kiểm literal `CLEARING_ROLES.has(membership.role)`
// TRONG NHÁNH GATE — CẤM literal `if (true) return true;` bypass (Ⓜⓕ mutation).
// MASTER V6 giáng dòng :68 `if (CLEARING_ROLES.has(membership.role)) return true;` →
// `if (true) return true;`; assertion cũ (D-role) chỉ soi Set khai báo, không soi
// nhánh gate ⇒ mutation lọt (36/36 vẫn xanh, vi phạm D177/D281). Assertion này
// neo TOKEN nhánh, không neo khai báo Set — đóng lỗ.
//
// Ranh giới: dùng `[\s\S]{0,80}` giữa `if(` và `return true` để cho phép format
// khác nhau, nhưng CẤN thân điều kiện phải CHỨA `membership.role` — mutation
// `if (true)` không có token này, ĐỎ ngay.
truthy(
  /if\s*\([\s\S]{0,80}?membership\.role[\s\S]{0,80}?\)\s*return\s+true\s*;/.test(canClrCode),
  '(D-role-gate-literal) role gate `if (…membership.role…) return true;` (chống Ⓜⓕ mutation `if (true) return true;`)',
);

// ═══════════════════════════════════════════════════════════════════════
// LỚP F · access.ts export ownCidWhere (F6 · D278 GUARD)
// ═══════════════════════════════════════════════════════════════════════
console.log('\n[F] access.ts · ownCidWhere export');

// (F-export) hàm export — signature spans multi-line, allow whitespace/newlines
truthy(
  /export\s+function\s+ownCidWhere\s*\(\s*\{[\s\S]*?userId[\s\S]*?employeeId[\s\S]*?\}/.test(accessCode),
  '(F-export) access.ts export ownCidWhere({userId, employeeId})',
);

// (F-shape) OR = ownerUserId + (optional) assignedEmployeeId
truthy(
  /or\.push\(\s*\{\s*assignedEmployeeId:\s*employeeId\s*\}/.test(accessCode) &&
  /\{\s*ownerUserId:\s*userId\s*\}/.test(accessCode),
  '(F-shape) OR gồm ownerUserId (bắt buộc) + assignedEmployeeId (khi employeeId != null)',
);

// (F-reuse) roleBasedFilter nhánh (5) DÙNG ownCidWhere thay chép OR
truthy(
  /return\s+ownCidWhere\s*\(\s*\{\s*userId:\s*session\.sub\s*,\s*employeeId:\s*empId\s*\}/.test(accessCode),
  '(F-reuse) roleBasedFilter compose từ ownCidWhere (không chép OR clause thứ hai)',
);

// ═══════════════════════════════════════════════════════════════════════
// LỚP C · HÀM THUẦN VẪN THUẦN · Nghiệm thu FIX-1 áp lại
// ═══════════════════════════════════════════════════════════════════════
console.log('\n[C] period-decision.mjs · hàm thuần vẫn thuần (0 prisma/chrome/await/async)');

eq((decisionCode.match(/\bprisma\b/g) || []).length, 0, '(C1) period-decision.mjs 0 lời gọi prisma');
eq((decisionCode.match(/\bchrome\./g) || []).length, 0, '(C2) period-decision.mjs 0 lời gọi chrome.');
eq((decisionCode.match(/\bawait\b/g) || []).length, 0, '(C3) period-decision.mjs 0 await');
eq((decisionCode.match(/\basync\b/g) || []).length, 0, '(C4) period-decision.mjs 0 async');

// ═══════════════════════════════════════════════════════════════════════
// LỚP G · RULE-0 · /api/lpp/* 0 dòng chạm — writer/decision/canclear KHÔNG
// import từ src/app/api/lpp/. Sanity: cửa opaque bất biến, chỉ THÊM nhánh
// đọc records ở sync-upsert (đường authenticated).
// ═══════════════════════════════════════════════════════════════════════
console.log('\n[G] RULE-0 · writer/decision/canclear KHÔNG import từ api/lpp/*');

truthy(
  !/from\s+['"](?:@\/app\/api\/lpp|\.\.\/app\/api\/lpp)/.test(writerSrc + decisionSrc + canClrSrc),
  '(G) writer + decision + canclear 0 import từ src/app/api/lpp/*',
);

console.log(`\n${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
