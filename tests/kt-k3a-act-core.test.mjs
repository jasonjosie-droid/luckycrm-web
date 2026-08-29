// §K3a-ACT-CORE · khối K3a · kỳ 20260829-lkcrm-v2 · D308 (2026-08-29 · Jason
// chốt Lối A qua AskUserQuestion 29/08).
//
// Guard hai lớp (khuôn §CHOT-SO-SERVER):
//   A · Hành vi HÀM THUẦN — import isActivityKind/isActivitySource từ
//       src/lib/activity/kinds.ts + deriveDedupeKey từ emit.ts (KHÔNG mirror
//       · D209 RULE-3).
//   B · Nguồn thật — grep sync-upsert.ts + emit.ts + purge.ts + period-writer.ts
//       + kinds.ts + job-registry.ts cho các cấu trúc bắt buộc
//       (feedback_test_guard_reads_source · ARCH §8.6).
//
// Bất biến D177 · D281 (đột biến giáng file thật, hoàn tác sạch — MASTER Ⓜ
// giáng độc lập khi review):
//   ⓐ kinds.ts xoá 'CLOSE_BOOK_LOCK' khỏi ACTIVITY_KINDS ⇒ (A-kind-valid) đỏ
//   ⓑ kinds.ts thêm 'AUTH.LOGIN' vào ACTIVITY_KINDS ⇒ (A-kind-guard-c) đỏ
//   ⓒ sync-upsert.ts bỏ nhánh `if (opts.opaque)` cho activityEvents ⇒ (B-opaque-skip) đỏ
//   ⓓ sync-upsert.ts thay `opts.ownerUserId` bằng `evt.actorUserId` cho actor ⇒ (B-actor-server) đỏ
//   ⓔ sync-upsert.ts bỏ vòng `for (const evt of body.activityEvents ?? [])` ⇒ (B-wire-loop) đỏ
//   ⓕ emit.ts bỏ check isActivityKind ⇒ (B-emit-guard-kind) đỏ
//   ⓖ purge.ts đổi deleteMany thành select ⇒ (B-purge-writer) đỏ
//   ⓗ job-registry.ts xoá entry 'activity-purge' ⇒ (B-cron-registered) đỏ
//   ⓘ period-writer.ts bỏ emitActivityByUserId khỏi lock success ⇒ (B-hook-close-book-lock) đỏ
//
// Chạy: `node tests/kt-k3a-act-core.test.mjs` hoặc `npm test`.

import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  isActivityKind,
  isActivitySource,
  ACTIVITY_KINDS,
  ACTIVITY_SOURCES,
  PAYLOAD_JSON_CAP_BYTES,
  ACTIVITY_EVENTS_PER_ENVELOPE_CAP,
} from '../src/lib/activity/kinds.mjs';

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

console.log('\n▶ §K3a-ACT-CORE · ActivityEvent nền + sync-upsert cửa nhận + hooks + cron purge · hai lớp guard');

// ═══════════════════════════════════════════════════════════════════════
// LỚP A · HÀM THUẦN — kinds.ts whitelist enforcement
// ═══════════════════════════════════════════════════════════════════════
console.log('\n[A] isActivityKind + isActivitySource + caps (pure · D308 GUARD c)');

// (A-kind-valid) CLOSE_BOOK_LOCK trong whitelist ⇒ TRUE
eq(
  isActivityKind('CLOSE_BOOK_LOCK'),
  true,
  '(A-kind-valid) CLOSE_BOOK_LOCK ∈ ACTIVITY_KINDS ⇒ TRUE',
);
// (A-kind-guard-c) AUTH.LOGIN KHÔNG được nằm trong whitelist (sự kiện quyền · D308 GUARD c)
eq(
  isActivityKind('AUTH.LOGIN'),
  false,
  '(A-kind-guard-c) AUTH.LOGIN ∉ ACTIVITY_KINDS (D308 GUARD c chống dual-write cho sự kiện quyền đã có audit())',
);
// (A-kind-guard-c-2) FEATURE_GRANT KHÔNG được nằm trong whitelist
eq(
  isActivityKind('FEATURE_GRANT'),
  false,
  '(A-kind-guard-c-2) FEATURE_GRANT ∉ ACTIVITY_KINDS (D308 GUARD c)',
);
// (A-kind-guard-c-3) 2FA_ENABLE KHÔNG được nằm trong whitelist
eq(
  isActivityKind('2FA_ENABLE'),
  false,
  '(A-kind-guard-c-3) 2FA_ENABLE ∉ ACTIVITY_KINDS (D308 GUARD c)',
);
// (A-source-valid) 'lpp' và 'lkcrm' được phép
eq(isActivitySource('lpp'), true, '(A-source-valid-1) lpp ∈ ACTIVITY_SOURCES');
eq(isActivitySource('lkcrm'), true, '(A-source-valid-2) lkcrm ∈ ACTIVITY_SOURCES');
eq(isActivitySource('ext'), false, '(A-source-invalid) ext ∉ ACTIVITY_SOURCES (đóng)');
// (A-cap-payload) PAYLOAD_JSON_CAP_BYTES = 4096 (P5 flood defense)
eq(PAYLOAD_JSON_CAP_BYTES, 4096, '(A-cap-payload) PAYLOAD_JSON_CAP_BYTES = 4096');
// (A-cap-events) ACTIVITY_EVENTS_PER_ENVELOPE_CAP = 200 (P5 flood defense · D141 khuôn)
eq(ACTIVITY_EVENTS_PER_ENVELOPE_CAP, 200, '(A-cap-events) ACTIVITY_EVENTS_PER_ENVELOPE_CAP = 200');
// (A-kinds-count) Đóng — đếm chính xác. 15 kind D301 + PLAN §5-K3a (10 lkcrm + 5 lpp).
// Số này CÓ THỂ đổi có chủ đích nhưng cần D-record mới (GATE G3 mở lại).
eq(ACTIVITY_KINDS.length, 15, '(A-kinds-count) ACTIVITY_KINDS đóng 15 giá trị (D301 + PLAN §5-K3a)');

// ═══════════════════════════════════════════════════════════════════════
// LỚP B · NGUỒN THẬT — grep sync-upsert + emit + purge + period-writer + job-registry
// ═══════════════════════════════════════════════════════════════════════
console.log('\n[B] source-truth grep · sync-upsert + emit + purge + period-writer + job-registry');

const upsertSrc   = readFileSync(join(ROOT, 'src/lib/sync-upsert.ts'), 'utf8');
const emitSrc     = readFileSync(join(ROOT, 'src/lib/activity/emit.ts'), 'utf8');
const purgeSrc    = readFileSync(join(ROOT, 'src/lib/activity/purge.ts'), 'utf8');
const writerSrc   = readFileSync(join(ROOT, 'src/lib/close-book/period-writer.ts'), 'utf8');
const registrySrc = readFileSync(join(ROOT, 'src/lib/cron/job-registry.ts'), 'utf8');
const schemaSrc   = readFileSync(join(ROOT, 'prisma/schema.prisma'), 'utf8');

const upsertCode   = stripComments(upsertSrc);
const emitCode     = stripComments(emitSrc);
const purgeCode    = stripComments(purgeSrc);
const writerCode   = stripComments(writerSrc);
const registryCode = stripComments(registrySrc);

// (B-schema-model) Prisma model ActivityEvent tồn tại + workspaceId Int
truthy(
  /model\s+ActivityEvent\s*\{[\s\S]*?workspaceId\s+Int[\s\S]*?actorUserId\s+Int\?/.test(schemaSrc),
  '(B-schema-model) Prisma model ActivityEvent có workspaceId Int + actorUserId Int? (nullable · D308 GUARD b vẫn giữ)',
);
// (B-schema-unique) @@unique([workspaceId, dedupeKey]) — D141 khuôn
truthy(
  /@@unique\(\[workspaceId,\s*dedupeKey\]\)/.test(schemaSrc),
  '(B-schema-unique) @@unique([workspaceId, dedupeKey]) — Prisma P2002 → skip + count (D141)',
);
// (B-schema-idx-time) @@index([workspaceId, serverTime]) — query pattern chính
truthy(
  /@@index\(\[workspaceId,\s*serverTime\]\)/.test(schemaSrc),
  '(B-schema-idx-time) @@index([workspaceId, serverTime]) — RULE-4 orderBy tất định',
);

// (B-env-type) EnvelopeActivityEvent type tồn tại + KHÔNG có actorUserId (D308 GUARD b)
truthy(
  /export\s+type\s+EnvelopeActivityEvent\s*=\s*\{[\s\S]{0,400}?\}/.test(upsertCode),
  '(B-env-type-exists) EnvelopeActivityEvent type khai trong sync-upsert.ts',
);
// (B-env-type-no-actor) type KHÔNG chứa `actorUserId` (D308 GUARD b · CẤM từ payload)
{
  const envTypeMatch = upsertCode.match(/export\s+type\s+EnvelopeActivityEvent\s*=\s*\{[\s\S]{0,400}?\}/);
  const envTypeBody = envTypeMatch ? envTypeMatch[0] : '';
  falsy(
    /actorUserId/.test(envTypeBody),
    '(B-env-type-no-actor) EnvelopeActivityEvent KHÔNG có field actorUserId (D308 GUARD b · ARCH §2.3 luật ÂM tối thượng)',
  );
  // Cũng CẤM workspaceId ở payload
  falsy(
    /workspaceId/.test(envTypeBody),
    '(B-env-type-no-ws) EnvelopeActivityEvent KHÔNG có field workspaceId (server lấy từ opts · D308 GUARD a)',
  );
  // Cũng CẤM source ở payload (server set = 'lpp' cho envelope path)
  falsy(
    /\bsource\b/.test(envTypeBody),
    '(B-env-type-no-source) EnvelopeActivityEvent KHÔNG có field source (server ép = "lpp")',
  );
}
// (B-env-field) Envelope thêm trường activityEvents?
truthy(
  /activityEvents\?:\s*EnvelopeActivityEvent\[\]/.test(upsertCode),
  '(B-env-field) Envelope.activityEvents? khai kiểu EnvelopeActivityEvent[] (backward-compat cứng)',
);
// (B-wire-loop) sync-upsert có vòng `for (const evt of body.activityEvents ?? [])` hoặc slice loop
truthy(
  /for\s*\(\s*const\s+evt\s+of\s+eventsToProcess\s*\)/.test(upsertCode),
  '(B-wire-loop) sync-upsert có vòng lặp activity events (backward-compat qua `?? []` upstream)',
);
// (B-opaque-skip) opaque path skip toàn bộ activityEvents (D308 GUARD d)
truthy(
  /if\s*\(\s*opts\.opaque\s*\)\s*\{[\s\S]{0,120}?activitySkippedOpaque\s*=\s*activityEventsInput\.length/.test(upsertCode),
  '(B-opaque-skip) opaque path SKIP toàn bộ + count (D308 GUARD d · parity closeBookRecords vế 3)',
);
// (B-actor-server) actorUserId lấy từ opts.ownerUserId (server-side), KHÔNG từ evt/payload
truthy(
  /actorUserId:\s*targetActorUserId/.test(upsertCode),
  '(B-actor-server-1) records loop pass actorUserId = targetActorUserId (variable) trong prisma.activityEvent.create',
);
truthy(
  /const\s+targetActorUserId\s*=\s*opts\.ownerUserId\s*;/.test(upsertCode),
  '(B-actor-server-2) targetActorUserId = opts.ownerUserId (D308 GUARD b · ARCH §2.3 · CẤM từ payload)',
);
// (B-ws-server) workspaceId lấy từ opts.workspaceId
truthy(
  /workspaceId:\s*targetWorkspaceId/.test(upsertCode),
  '(B-ws-server) records loop pass workspaceId = targetWorkspaceId (biến trung gian, không dùng lại opts trong closure)',
);
// (B-source-forced) source ép = 'lpp' (không lấy từ payload)
truthy(
  /source:\s*['"]lpp['"]/.test(upsertCode),
  '(B-source-forced) envelope activity ingest ép source = "lpp" (server truth, không từ payload)',
);
// (B-kind-guard) sync-upsert dùng isActivityKind() để reject invalid kind
truthy(
  /if\s*\(\s*!isActivityKind\s*\(\s*evt\??\.type\s*\)\s*\)/.test(upsertCode),
  '(B-kind-guard) sync-upsert check isActivityKind(evt.type) trước khi ghi (D308 GUARD c)',
);
// (B-cap-slice) cap ACTIVITY_EVENTS_PER_ENVELOPE_CAP áp qua slice + đếm phần vượt
truthy(
  /slice\(0,\s*ACTIVITY_EVENTS_PER_ENVELOPE_CAP\)/.test(upsertCode),
  '(B-cap-slice) sync-upsert cap qua slice(0, ACTIVITY_EVENTS_PER_ENVELOPE_CAP) (P5 flood defense)',
);
// (B-payload-cap) sync-upsert check Buffer.byteLength > PAYLOAD_JSON_CAP_BYTES
truthy(
  /Buffer\.byteLength\(\s*rawPayload\s*,\s*['"]utf8['"]\s*\)\s*>\s*PAYLOAD_JSON_CAP_BYTES/.test(upsertCode),
  '(B-payload-cap) sync-upsert check Buffer.byteLength(rawPayload,"utf8") > PAYLOAD_JSON_CAP_BYTES (P5)',
);
// (B-p2002-skip) sync-upsert bắt P2002 → skip + count (không throw · D141)
truthy(
  /err\s+as\s+\{\s*code\?:\s*unknown\s*\}\)\?\.code\s*===\s*['"]P2002['"]/.test(upsertCode),
  '(B-p2002-skip) sync-upsert bắt code=P2002 → activitySkippedDuplicate++ (D141 khuôn)',
);

// (B-emit-guard-kind) emit.ts check isActivityKind trước create
truthy(
  /if\s*\(\s*!isActivityKind\s*\(\s*input\.kind\s*\)\s*\)/.test(emitCode),
  '(B-emit-guard-kind) emit.ts check isActivityKind(input.kind) (D308 GUARD c)',
);
// (B-emit-actor-from-session) emit.ts lấy actorUserId từ session.sub (KHÔNG từ input).
// Sau §HF-1 dedupe: emitActivity() forward session?.sub sang writeActivityRow().
truthy(
  /writeActivityRow\(session\?\.sub\s*\?\?\s*null,\s*input\)/.test(emitCode),
  '(B-emit-actor-from-session) emit.ts forward session?.sub sang writeActivityRow (D308 GUARD b · CẤM lấy từ input)',
);
// (B-emit-signature-no-actor) emitActivity signature CẤM `actorUserId` field trong EmitActivityInput
{
  const inputTypeMatch = emitCode.match(/export\s+type\s+EmitActivityInput\s*=\s*\{[\s\S]{0,600}?\}/);
  const inputTypeBody = inputTypeMatch ? inputTypeMatch[0] : '';
  falsy(
    /actorUserId/.test(inputTypeBody),
    '(B-emit-signature-no-actor) EmitActivityInput KHÔNG có field actorUserId (D308 GUARD b)',
  );
}
// (B-emit-p2002) emit.ts bắt P2002 → return duplicate
truthy(
  /return\s*\{\s*ok:\s*false,\s*reason:\s*['"]duplicate['"]\s*\}/.test(emitCode),
  '(B-emit-p2002) emit.ts P2002 → return { ok:false, reason:"duplicate" } (D141 khuôn)',
);
// (B-emit-ws-required) emit.ts require workspaceId
truthy(
  /reason:\s*['"]missing-workspace['"]/.test(emitCode),
  '(B-emit-ws-required) emit.ts trả reason "missing-workspace" khi workspaceId null (RULE-2)',
);

// (B-purge-writer) purge.ts có writer THẬT (deleteMany), không phải comment
truthy(
  /prisma\.activityEvent\.deleteMany\s*\(\s*\{[\s\S]{0,120}?where:\s*\{\s*serverTime:\s*\{\s*lt:\s*cutoff/.test(purgeCode),
  '(B-purge-writer) purge.ts có prisma.activityEvent.deleteMany({where:{serverTime:{lt:cutoff}}}) — writer thật (memory data_gate_needs_a_writer HARD)',
);
// (B-purge-days) ACTIVITY_RETENTION_DAYS = 90 (D307 3-month)
truthy(
  /export\s+const\s+ACTIVITY_RETENTION_DAYS\s*=\s*90/.test(purgeCode),
  '(B-purge-days) purge.ts ACTIVITY_RETENTION_DAYS = 90 (D307 3-month retention)',
);

// (B-cron-registered) job-registry.ts có entry 'activity-purge' (kind:'system')
truthy(
  /\[\s*['"]activity-purge['"]\s*,\s*\{[\s\S]{0,400}?kind:\s*['"]system['"][\s\S]{0,400}?purgeExpiredActivity/.test(registryCode),
  '(B-cron-registered) job-registry.ts entry "activity-purge" kind:"system" dispatch purgeExpiredActivity',
);

// (B-hook-close-book-lock) period-writer.ts emit CLOSE_BOOK_LOCK sau success
truthy(
  /emitActivityByUserId\s*\(\s*ownerUserId\s*,\s*\{[\s\S]{0,200}?kind:\s*['"]CLOSE_BOOK_LOCK['"]/.test(writerCode),
  '(B-hook-close-book-lock) period-writer.ts emit CLOSE_BOOK_LOCK sau writer success (hook 1/5+)',
);
// (B-hook-close-book-unlock) period-writer.ts emit CLOSE_BOOK_UNLOCK
truthy(
  /emitActivityByUserId\s*\(\s*ownerUserId\s*,\s*\{[\s\S]{0,200}?kind:\s*['"]CLOSE_BOOK_UNLOCK['"]/.test(writerCode),
  '(B-hook-close-book-unlock) period-writer.ts emit CLOSE_BOOK_UNLOCK sau writer success (hook 2/5+)',
);
// (B-hook-count) đếm tổng số emit call trong toàn source — phải ≥5 (V3 DoD)
{
  const expenseRouteSrc = readFileSync(join(ROOT, 'src/app/api/treasury/expense/route.ts'), 'utf8');
  const commissionManualSrc = readFileSync(join(ROOT, 'src/app/api/commission/manual/route.ts'), 'utf8');
  const commissionEditSrc = readFileSync(join(ROOT, 'src/app/api/commission/edit-sale/route.ts'), 'utf8');
  const allEmit = writerCode
    + stripComments(expenseRouteSrc)
    + stripComments(commissionManualSrc)
    + stripComments(commissionEditSrc);
  const emitCalls = (allEmit.match(/emitActivity(?:ByUserId)?\s*\(/g) || []).length;
  truthy(
    emitCalls >= 5,
    `(B-hook-count) tổng số emitActivity(ByUserId)? call ≥5 (V3 DoD · 5+ hooks); got ${emitCalls}`,
  );
}

// (B-guard-c-no-audit-kind) whitelist ACTIVITY_KINDS KHÔNG chứa string 'AUTH.*' hay '*FEATURE_GRANT*'
// (audit.action = 'AUTH.LOGIN' etc. — vòng lặp qua tất cả kinds, phải không match).
{
  const forbiddenPatterns = [/^AUTH\./, /FEATURE_GRANT/, /2FA_/, /PERMISSION_UPDATE/, /FOUNDER_POWER/, /INVITE_/];
  const violators = ACTIVITY_KINDS.filter((k) =>
    forbiddenPatterns.some((p) => p.test(k)),
  );
  eq(
    violators.length,
    0,
    '(B-guard-c-no-audit-kind) ACTIVITY_KINDS KHÔNG chứa AUTH.*/FEATURE_GRANT/2FA_*/PERMISSION_UPDATE/FOUNDER_POWER/INVITE_* (D308 GUARD c chống dual-write)',
  );
}

// ═══════════════════════════════════════════════════════════════════════
// TỔNG
// ═══════════════════════════════════════════════════════════════════════
console.log(`\n═══ ${pass} pass · ${fail} fail ═══`);
if (fail > 0) {
  process.exit(1);
}
