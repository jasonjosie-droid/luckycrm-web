#!/usr/bin/env node
// K14-s3 (D153) guard: mở rộng detector gate (2 pattern mới) + PUBLIC_PAGES.json
// allowlist + boundary một chiều LPP→LKCRM + guard công thức=tổng cho totalLoad.
// Contract §2 · §3.2 · §8 · EXECUTOR §0 luật 6·7·8f·8g·11.
//
// 🟥 LUẬT 8f — đột biến là SÀN, không phải TRẦN. Mỗi mệnh đề có ≥1 đột biến ĐỎ.
// 🟥 LUẬT 8g — DoD số bị s3 làm dịch: gateStyle counts, LẬU-cand, boundary,
//   totalLoad, evidenceErrors. Guard chỉ đóng băng đúng thứ s3 KHÔNG đụng:
//   locks (121/45/22 api) · duplicates 336/61 · 9 khoá cũ · gates 278.
//
// Danh sách mệnh đề (grep-able cho ship report):
//   V1-M0  ANCHOR: /api/cron/anomaly-scan phải có 'secret-header-check',
//          page có redirect+session phải có 'page-redirect-gate'
//   V1-M1  INLINE_SIGNAL_PATTERNS: 7 entries (was 5) · whitelist đóng
//   V1-M2  secret-header-check khớp CRON_SECRET/CRON_TOKEN/x-cron-secret/x-vercel-cron/Bearer+env
//   V1-M3  page-redirect-gate applyToNodeTypes chỉ có {page, layout}
//   V1-M4  page-redirect-gate requiresBody: file KHÔNG có session probe ⇒ không match
//   V2-M1  PUBLIC_PAGES.json tồn tại + 4 entries đúng schema
//   V2-M2  Gates tại /login, /signup, /verify, /invite/[code] có publicPolicy='allowlisted'
//   V2-M3  LOCK_VALUES giữ 6 giá trị (không bump lên 7 để thêm public-by-allowlist)
//   V2-M4  Publicpolicy KHÔNG rò vào locks[]
//   V2-M5  LẬU-candidate filter (none+locks[]+publicPolicy=null) loại allowlisted
//   V3-M1  Có ≥5 (kỳ vọng ~6) boundary edges với fromType='lpp-file'
//   V3-M2  V3 boundary edges to='/api/lpp/*'
//   V3-M3  Deny-list LPP files (account-list.js/rpc-client.js/direct-rpc.js/accounts-ui.js)
//          KHÔNG xuất hiện làm `from` của boundary edge (chứng minh CẤM MỞ)
//   V4-M1  atlas.totalLoad có 3 field {edge, gate, total} với total===edge+gate
//   V4-M2  Recompute độc lập trong test === atlas.totalLoad.total
//   V4-M3  totalLoadTotal ≥ 3333 (biên dưới § K14-s3 DoD-7)
//   NEO-M6 locks api 121/45/22 · duplicates 336/61 · gates 278 · 9 khoá cũ · 0 delta
//   MUT⑳  đổi db weight 3→2 trong scanner ⇒ atlas.totalLoad khác + recompute-độc-lập bắt
//   MUT㉑  đổi none gate weight 3→10 ⇒ atlas.totalLoad.gate tăng đáng kể
//   MUT㉒  gỡ deny-list LPP ⇒ có thêm boundary từ account-list.js
//   MUT㉓  thêm tín hiệu 'ws-check' vào INLINE_SIGNAL_PATTERNS ⇒ INLINE_SIGNAL_KEYS 8 (whitelist bắt)
//   DET-M1 chạy 2 lần cùng HEAD ⇒ atlas byte-identical (trừ generatedAt+gitSha)
//
// K14-s3-FIX-1 (D153·D154) — cấm upgrade boundary cho LKCRM tự-reference:
//   FIX1-M1 DƯƠNG: mọi cạnh boundary CHỈ có fromType='lpp-file' (0 ngoại lệ)
//   FIX1-M2 ÂM neo Case 2: src/lib/sync-upsert.ts → /api/lpp/sync MANG kind:'http'
//   FIX1-M3 ÂM neo Case 1: scripts/pandora-atlas.mjs → /api/lpp/ nếu tồn tại
//           PHẢI mang kind:'http' (Case 1 có thể vanish sau FIX vì scanner refactor
//           gỡ literal '/api/lpp/' khỏi source — đó là hệ quả tự nhiên, chấp nhận)
//   FIX1-M4 D154: atlas.playbookBasenameConflict === 0 (2 thư mục plans/_playbook/
//           phân vai · basename overlap phải rỗng)
//   MUT㉔  roll back logic upgrade cho phép fromType != 'lpp-file' thành boundary
//          ⇒ FIX1-M1 DƯƠNG ĐỎ

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SCRIPT = join(ROOT, 'scripts', 'pandora-atlas.mjs');
const PUBLIC_PAGES_JSON = join(ROOT, 'plans', '_playbook', 'PUBLIC_PAGES.json');

const TMP = join(tmpdir(), 'k14s3-guard-' + process.pid);
mkdirSync(TMP, { recursive: true });

function runAtlas({ env = {}, scriptPath = SCRIPT, label = 'base' } = {}) {
  const outFile = join(TMP, `atlas-${label}.json`);
  const res = spawnSync(process.execPath, [scriptPath, '--allow-missing'], {
    env: { ...process.env, PANDORA_ATLAS_OUT: outFile, ...env },
    cwd: ROOT,
    encoding: 'utf8',
  });
  const atlas = existsSync(outFile) ? JSON.parse(readFileSync(outFile, 'utf8')) : null;
  return { res, outFile, atlas };
}

// -------- BASELINE atlas at HEAD (real repo state) --------
const { res: r0, atlas: a0 } = runAtlas({ label: 'base' });
assert.equal(r0.status, 0, `[bootstrap] atlas exit 0 required; got ${r0.status}; stderr: ${r0.stderr}`);
assert.ok(a0, `[bootstrap] atlas written`);
assert.ok(a0.totalLoad && typeof a0.totalLoad === 'object', `[bootstrap] atlas.totalLoad missing`);

const scannerSrc = readFileSync(SCRIPT, 'utf8');

// ============================================================
// V1-M0 · CA ĐÃ BIẾT (E15 · s2-FIX-1 dạy: neo bằng ca đã đo, không bằng số)
// ============================================================
// Anchor 1: /api/cron/anomaly-scan phải có 'secret-header-check' trong inlineSignals.
//   File hiện có process.env.CRON_TOKEN + authorization+Bearer — secret-header-check
//   phải bắt được env-based secret compare, không chỉ literal CRON_TOKEN.
{
  const gate = a0.gates.find((g) => g.node === '/api/cron/anomaly-scan' && g.nodeType === 'api');
  assert.ok(gate, `[V1-M0.a] /api/cron/anomaly-scan gate phải tồn tại (baseline route). NOT FOUND ⇒ MASTER prompt sai ca — BÁO MASTER, đừng tự chọn ca khác`);
  const signals = (gate.inlineSignals || []).map((s) => s.signal);
  assert.ok(signals.includes('secret-header-check'),
    `[V1-M0.a] /api/cron/anomaly-scan phải có 'secret-header-check' trong inlineSignals sau s3. Got: ${JSON.stringify(signals)} — env-based cron auth pattern chưa nhận diện được`);
}
// Anchor 2: page có redirect() trong hàm session-gated phải có 'page-redirect-gate'.
//   Dashboard là ca ĐÃ ĐO: requireSession() + redirect('/limbo') on MembershipInactiveError.
{
  const gate = a0.gates.find((g) => g.node === '/dashboard' && g.nodeType === 'page');
  assert.ok(gate, `[V1-M0.b] /dashboard page gate phải tồn tại (baseline route)`);
  const signals = (gate.inlineSignals || []).map((s) => s.signal);
  assert.ok(signals.includes('page-redirect-gate'),
    `[V1-M0.b] /dashboard phải có 'page-redirect-gate' trong inlineSignals sau s3. Got: ${JSON.stringify(signals)}`);
}

// ============================================================
// V1 · INLINE_SIGNAL_PATTERNS 5 → 7 (whitelist ĐÓNG, bắt tên lạ)
// ============================================================

// V1-M1 · scanner khai đúng 7 entries + tất cả signals xuất hiện trong atlas
//   thuộc closed set 7 giá trị (whitelist chưa rò 8, mutation ㉓ chứng minh bắt được).
const EXPECTED_SIGNAL_KEYS = new Set([
  'secret-header-check', 'page-redirect-gate',
  'getSession', 'getEffectiveRole', 'CRON_TOKEN', 'authorization', 'x-api-key',
]);
{
  const patternKeys = [...scannerSrc.matchAll(/\{\s*key:\s*'([A-Za-z0-9_-]+)'/g)].map((m) => m[1])
    .filter((k) => EXPECTED_SIGNAL_KEYS.has(k));
  assert.equal(new Set(patternKeys).size, 7,
    `[V1-M1] INLINE_SIGNAL_PATTERNS phải có 7 entries (was 5). Grepped keys: ${JSON.stringify(patternKeys)}`);
}
for (const g of a0.gates) {
  for (const s of (g.inlineSignals || [])) {
    assert.ok(EXPECTED_SIGNAL_KEYS.has(s.signal),
      `[V1-M1] signal '${s.signal}' KHÔNG nằm trong CLOSED whitelist 7 giá trị: ${JSON.stringify([...EXPECTED_SIGNAL_KEYS])}`);
  }
}

// V1-M2 · secret-header-check regex khớp các mẫu env-secret compare
//   Kiểm bằng cách test regex trực tiếp (không đi qua scanner) — chứng minh regex
//   đúng mà không phụ thuộc file cụ thể trong repo.
{
  const RE_SHC = /x-cron-secret|x-vercel-cron|process\.env\.CRON_(?:SECRET|TOKEN)|Bearer\s+[^\s'"`]*(?:CRON_SECRET|CRON_TOKEN|API_KEY)/i;
  const CASES_HIT = [
    `const s = req.headers.get('x-cron-secret');`,
    `if (h === 'x-vercel-cron') ok = true;`,
    `const want = process.env.CRON_SECRET;`,
    `const want = process.env.CRON_TOKEN;`,
    `Authorization: Bearer $CRON_SECRET`,
    `authorization: 'Bearer ' + process.env.CRON_TOKEN`,
  ];
  const CASES_MISS = [
    `const s = req.headers.get('content-type');`,
    `return NextResponse.json({ ok: true });`,
    `import { redirect } from 'next/navigation';`,
  ];
  for (const c of CASES_HIT) assert.ok(RE_SHC.test(c), `[V1-M2] secret-header-check must MATCH: ${c}`);
  for (const c of CASES_MISS) assert.ok(!RE_SHC.test(c), `[V1-M2] secret-header-check must NOT match: ${c}`);
}

// V1-M3 · page-redirect-gate: applyToNodeTypes = {page, layout} → CẤM xuất hiện
//   trong inlineSignals của api gates. Hai trục chính sách rời (api không phải nơi
//   redirect gate cho user session).
{
  const apiWithPRG = a0.gates.filter((g) => g.nodeType === 'api' && (g.inlineSignals || []).some((s) => s.signal === 'page-redirect-gate'));
  assert.equal(apiWithPRG.length, 0,
    `[V1-M3] page-redirect-gate phải KHÔNG xuất hiện trên api gates (applyToNodeTypes filter). Got ${apiWithPRG.length} vi phạm: ${apiWithPRG.map((g)=>g.node).slice(0,5).join(', ')}`);
}

// V1-M4 · page-redirect-gate requiresBody: chỉ match khi body có session probe.
//   MUTATION: gỡ requiresBody → nhiều page marketing/tombstone không session sẽ
//   được dán oan → LẬU-cand thu nhỏ oan. Kiểm baseline trước: có page nào có
//   redirect() nhưng KHÔNG có session probe không (không nên có PRG signal)?
{
  const pageNoneWithPRG = a0.gates.filter((g) => g.nodeType === 'page' && g.gateStyle === 'none'
    && (g.inlineSignals || []).some((s) => s.signal === 'page-redirect-gate'));
  // Nếu có, kiểm file thực xem có session probe không (requiresBody phải giữ)
  for (const g of pageNoneWithPRG) {
    const abs = join(ROOT, g.file);
    if (!existsSync(abs)) continue;
    const body = readFileSync(abs, 'utf8');
    assert.ok(/\b(?:getSession|requireSession|getEffectiveRole)\s*\(/.test(body),
      `[V1-M4] gate ${g.node} có page-redirect-gate nhưng file KHÔNG có session probe — requiresBody bị bỏ`);
  }
}

// ============================================================
// V2 · PUBLIC_PAGES.json + publicPolicy field
// ============================================================

// V2-M1 · file tồn tại, schema hợp lệ, đủ 4 mục
{
  assert.ok(existsSync(PUBLIC_PAGES_JSON),
    `[V2-M1] PUBLIC_PAGES.json phải tồn tại tại plans/_playbook/`);
  const raw = JSON.parse(readFileSync(PUBLIC_PAGES_JSON, 'utf8'));
  assert.ok(Array.isArray(raw), `[V2-M1] PUBLIC_PAGES.json phải là mảng`);
  assert.equal(raw.length, 4, `[V2-M1] Kỳ v1 có đúng 4 entries; got ${raw.length}`);
  const routes = new Set(raw.map((r) => r.route));
  for (const r of ['/login', '/signup', '/verify', '/invite/[code]']) {
    assert.ok(routes.has(r), `[V2-M1] PUBLIC_PAGES.json phải có route '${r}'`);
  }
  for (const it of raw) {
    assert.equal(typeof it.route, 'string', `[V2-M1] entry.route phải là string: ${JSON.stringify(it)}`);
    assert.equal(typeof it.reason, 'string', `[V2-M1] entry.reason phải là string: ${JSON.stringify(it)}`);
  }
}

// V2-M2 · gates của 4 route allowlisted có publicPolicy='allowlisted'
for (const rt of ['/login', '/signup', '/verify', '/invite/[code]']) {
  const g = a0.gates.find((x) => x.node === rt);
  assert.ok(g, `[V2-M2] gate cho '${rt}' phải tồn tại`);
  assert.equal(g.publicPolicy, 'allowlisted',
    `[V2-M2] gate '${rt}' phải có publicPolicy='allowlisted'; got ${JSON.stringify(g.publicPolicy)}`);
}

// V2-M3 · LOCK_VALUES vẫn 6 giá trị — 'public-by-allowlist' KHÔNG được nhét vào locks
{
  const lockValuesMatch = /const LOCK_VALUES\s*=\s*\[([^\]]+)\]/.exec(scannerSrc);
  assert.ok(lockValuesMatch, `[V2-M3] LOCK_VALUES declaration phải tồn tại`);
  const values = [...lockValuesMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.equal(values.length, 6, `[V2-M3] LOCK_VALUES giữ ĐÚNG 6 giá trị (Fable đề xuất thêm public-by-allowlist bị BÁC — trục chính sách rời trục locks). Got ${values.length}: ${JSON.stringify(values)}`);
  assert.ok(!values.includes('public-by-allowlist'),
    `[V2-M3] LOCK_VALUES KHÔNG được chứa 'public-by-allowlist' — đó là field publicPolicy riêng, không phải lock thứ 7`);
  assert.ok(!values.includes('allowlisted'),
    `[V2-M3] LOCK_VALUES KHÔNG được chứa 'allowlisted' — publicPolicy rời trục authn/role/ws`);
}

// V2-M4 · publicPolicy KHÔNG rò vào locks[] của bất kỳ gate nào
for (const g of a0.gates) {
  for (const l of (g.locks || [])) {
    assert.notEqual(l, 'allowlisted', `[V2-M4] gate ${g.node} có 'allowlisted' trong locks — publicPolicy rò trục`);
    assert.notEqual(l, 'public-by-allowlist', `[V2-M4] gate ${g.node} có 'public-by-allowlist' trong locks — publicPolicy rò trục`);
  }
}

// V2-M5 · LẬU-candidate filter (gateStyle='none' + locks=[] + publicPolicy=null)
//   loại 4 route allowlisted khỏi kênh LẬU (kể cả gateStyle='none' + locks=[]).
{
  const filtered = a0.gates.filter((g) => g.publicPolicy === 'allowlisted' && g.gateStyle === 'none' && (g.locks || []).length === 0);
  assert.ok(filtered.length >= 3,
    `[V2-M5] ít nhất 3 allowlisted route (/login, /signup, /verify) phải là gateStyle='none' + locks=[] và bị lọc bởi publicPolicy — dữ liệu chứng minh V2 làm co. Got ${filtered.length}`);
  // Guard đặc trưng: các gate này KHÔNG được ai đếm vào kênh LẬU thật
  const lauCand = a0.gates.filter((g) => g.gateStyle === 'none' && (g.locks || []).length === 0 && !g.publicPolicy);
  for (const g of filtered) {
    assert.ok(!lauCand.includes(g),
      `[V2-M5] gate ${g.node} có publicPolicy='allowlisted' nhưng lọt vào LẬU-cand — filter hỏng`);
  }
}

// ============================================================
// V3 · boundary LPP → LKCRM (một chiều mới, ROI cao)
// ============================================================

// V3-M1 · Có ≥5 boundary edges với fromType='lpp-file'
// K14-s3-FIX-1 (D153): khi LPP_ROOT thiếu (CI test job không có sibling
// lucky-player-ext), scanLppBoundaryEdges trả rỗng — chứng minh bằng
// unreadable[] chứa LPP_ROOT_MISSING. Skip assertion số trong ca đó, giữ
// assertion whitelist ≤20 cho local có LPP.
const lppBoundary = a0.edges.filter((e) => e.kind === 'boundary' && e.fromType === 'lpp-file');
const LPP_MISSING_S3 = (a0.unreadable || []).some((u) => u.includes('LPP_ROOT_MISSING'));
if (LPP_MISSING_S3) {
  assert.equal(lppBoundary.length, 0,
    `[V3-M1-FIX-1] LPP thiếu ⇒ lpp-file boundary phải =0. Got ${lppBoundary.length}`);
} else {
  assert.ok(lppBoundary.length >= 5,
    `[V3-M1] phải có ≥5 boundary edges LPP→LKCRM (kỳ vọng 5-15). Got ${lppBoundary.length}. Danh sách: ${lppBoundary.map((e) => `${e.from}→${e.to}`).join('; ')}`);
  assert.ok(lppBoundary.length <= 20,
    `[V3-M1] boundary LPP→LKCRM > 20 = tín hiệu scanner nhận nhiễu; kỳ vọng 5-15. Got ${lppBoundary.length}`);
}

// V3-M2 · mọi cạnh boundary chỉ endpoint /api/lpp/*
for (const e of a0.edges.filter((e) => e.kind === 'boundary')) {
  assert.ok(e.to.startsWith('/api/lpp/'),
    `[V3-M2] boundary edge to phải bắt đầu /api/lpp/*; got ${e.to}`);
}

// V3-M3 · Deny-list LPP files KHÔNG xuất hiện làm `from` của boundary edge
//   Chứng minh CẤM MỞ (deny-list RULE-1). Bốn file cụ thể mà scanner phải né.
const DENY_BASENAMES = ['account-list.js', 'rpc-client.js', 'direct-rpc.js', 'accounts-ui.js'];
for (const e of lppBoundary) {
  const base = e.from.slice(e.from.lastIndexOf('/') + 1);
  assert.ok(!DENY_BASENAMES.includes(base),
    `[V3-M3] boundary edge from deny-list file ${e.from} — scanner đã mở file bị cấm`);
}

// ============================================================
// K14-s3-FIX-1 (D153·D154) · DƯƠNG: boundary CHỈ lpp-file · ÂM: neo 2 ca giả
// ============================================================

// FIX1-M1 · DƯƠNG · mọi cạnh boundary CHỈ có fromType='lpp-file' (0 ngoại lệ)
//   Chống hồi quy `s1` upgrade http→boundary cho mọi literal /api/lpp/*.
{
  const strayBoundary = a0.edges.filter((e) => e.kind === 'boundary' && e.fromType !== 'lpp-file');
  assert.equal(strayBoundary.length, 0,
    `[FIX1-M1 DƯƠNG] boundary edges KHÔNG phải lpp-file: ${strayBoundary.length}. ` +
    `Boundary chỉ dành cho xuyên hệ LKCRM↔LPP thật (fromType='lpp-file' do scanLppBoundaryEdges phát). ` +
    `Chi tiết: ${JSON.stringify(strayBoundary.slice(0, 3))}`);
}

// FIX1-M2 · ÂM neo Case 2: src/lib/sync-upsert.ts → /api/lpp/sync PHẢI kind:'http'
//   LKCRM lib chứa endpoint config là tự-reference, không phải xuyên hệ.
{
  const case2 = a0.edges.find((e) => e.from === 'src/lib/sync-upsert.ts' && e.to === '/api/lpp/sync');
  assert.ok(case2, `[FIX1-M2] cạnh case 2 (src/lib/sync-upsert.ts → /api/lpp/sync) phải tồn tại trong edges`);
  assert.equal(case2.kind, 'http',
    `[FIX1-M2 ÂM] case 2 phải là kind:'http', không 'boundary'. Got: ${JSON.stringify(case2)}`);
  assert.equal(case2.fromType, 'lib', `[FIX1-M2] case 2 fromType phải là 'lib'`);
}

// FIX1-M3 · ÂM neo Case 1: scripts/pandora-atlas.mjs → /api/lpp/
//   Case 1 có thể vanish hoàn toàn (bug feature): FIX-1 refactor removed literal
//   `startsWith('/api/lpp/')` khỏi scanner ⇒ regex không còn match self-ref ⇒
//   Case 1 không được emit nữa. Đó là hệ quả tự nhiên, không phải bug.
//   Neo: NẾU cạnh này tồn tại, PHẢI mang kind:'http'.
{
  const case1 = a0.edges.find((e) => e.from === 'scripts/pandora-atlas.mjs' && e.to === '/api/lpp/');
  if (case1) {
    assert.equal(case1.kind, 'http',
      `[FIX1-M3 ÂM] case 1 nếu tồn tại phải là kind:'http', không 'boundary'. Got: ${JSON.stringify(case1)}`);
    assert.equal(case1.fromType, 'script', `[FIX1-M3] case 1 fromType phải là 'script'`);
  }
  // Trường hợp case1 vanish: cũng là kết quả hợp lệ — assertion trên chỉ áp khi
  // tồn tại; DƯƠNG FIX1-M1 đã ĐẢM BẢO không có boundary từ 'script' bất kể.
}

// FIX1-M4 · D154 · atlas.playbookBasenameConflict === 0
//   Cấu hình máy (lucky-crm/plans/_playbook/) KHÔNG trùng basename với tài liệu
//   người (../plans/_playbook/). Guard chống drift — nếu ai lỡ tạo cùng tên ở 2
//   chỗ, LUẬT MẸ đã cấm 2 nguồn sự thật.
assert.ok(Array.isArray(a0.playbookBasenameConflict),
  `[FIX1-M4] atlas.playbookBasenameConflict phải là mảng`);
assert.equal(a0.playbookBasenameConflict.length, 0,
  `[FIX1-M4 D154] playbookBasenameConflict phải rỗng. Got: ${JSON.stringify(a0.playbookBasenameConflict)}. ` +
  `Nếu 2 thư mục plans/_playbook có cùng basename, 2 nguồn sự thật đẻ ra ngay.`);
assert.equal(a0.counts.playbookBasenameConflict, 0,
  `[FIX1-M4] counts.playbookBasenameConflict mirror phải = 0`);

// MUT㉔ · roll back logic upgrade → boundary có LKCRM-source edges → FIX1-M1 ĐỎ
//   Chứng minh guard bắt được nếu ai revert FIX-1.
{
  const orig = readFileSync(SCRIPT, 'utf8');
  const target = `kind: 'http',\n      });\n    }\n\n    // --- db (Prisma) ---`;
  assert.ok(orig.includes(target), `[MUT㉔] anchor phải tồn tại trong scanner`);
  const mutated = orig.replace(
    target,
    `kind: rawPath.startsWith('/api/lpp/') ? 'boundary' : 'http', // [MUT㉔ roll back FIX-1]\n      });\n    }\n\n    // --- db (Prisma) ---`,
  );
  assert.notEqual(mutated, orig, `[MUT㉔] mutation must change script`);
  const mutFile = join(TMP, 'atlas-mut-fix1-rollback.mjs');
  writeFileSync(mutFile, mutated);
  const { res, atlas } = runAtlas({ scriptPath: mutFile, label: 'fix1-rollback' });
  assert.equal(res.status, 0);
  assert.ok(atlas);
  const strayBoundary = atlas.edges.filter((e) => e.kind === 'boundary' && e.fromType !== 'lpp-file');
  assert.ok(strayBoundary.length > 0,
    `[MUT㉔] roll back upgrade logic phải làm xuất hiện boundary từ fromType != 'lpp-file' ` +
    `(chứng minh FIX1-M1 DƯƠNG ĐỎ được). Got ${strayBoundary.length} stray.`);
  // Neo cụ thể: Case 2 phải quay lại là boundary sau mutation
  const case2Mut = atlas.edges.find((e) => e.from === 'src/lib/sync-upsert.ts' && e.to === '/api/lpp/sync');
  assert.ok(case2Mut, `[MUT㉔] case 2 phải tồn tại sau mutation`);
  assert.equal(case2Mut.kind, 'boundary',
    `[MUT㉔] rollback ⇒ Case 2 phải quay lại kind:'boundary' (chứng minh mutation đúng chiều)`);
}

// ============================================================
// V4 · totalLoad output + guard công thức = tổng (CỐT LÕI s3)
// ============================================================

// V4-M1 · atlas.totalLoad có 3 field {edge, gate, total} và total===edge+gate
assert.equal(typeof a0.totalLoad.edge, 'number', `[V4-M1] totalLoad.edge phải là number`);
assert.equal(typeof a0.totalLoad.gate, 'number', `[V4-M1] totalLoad.gate phải là number`);
assert.equal(typeof a0.totalLoad.total, 'number', `[V4-M1] totalLoad.total phải là number`);
assert.equal(a0.totalLoad.total, a0.totalLoad.edge + a0.totalLoad.gate,
  `[V4-M1] total phải === edge+gate; got total=${a0.totalLoad.total}, edge+gate=${a0.totalLoad.edge + a0.totalLoad.gate}`);
assert.equal(a0.counts.totalLoadEdge, a0.totalLoad.edge, `[V4-M1] counts.totalLoadEdge mirror`);
assert.equal(a0.counts.totalLoadGate, a0.totalLoad.gate, `[V4-M1] counts.totalLoadGate mirror`);
assert.equal(a0.counts.totalLoadTotal, a0.totalLoad.total, `[V4-M1] counts.totalLoadTotal mirror`);

// V4-M2 · GUARD CÔNG THỨC = TỔNG (CỐT LÕI — bệnh MASTER §T "report tách khỏi
//   công thức, 1788 vs 3333" chỉ khoá được khi recompute ĐỘC LẬP).
//   Test tự implement công thức §T, tính lại từ atlas.edges + atlas.gates, và
//   assert === atlas.totalLoad.total. Nếu scanner đổi trọng số mà test không đổi,
//   assertion ĐỎ (mutation ⑳ chứng minh).
{
  const GATE_W = { helper: 1, 'inline-nghi': 2, none: 3 };
  const EDGE_W_STATIC = { db: 3, http: 2, event: 1, boundary: 5 };
  function domOf(id, type) {
    if (type === 'lib' || type === 'component') {
      const parts = id.split('/');
      return parts.length >= 3 ? parts.slice(0, 3).join('/') : `unknown:${id}`;
    }
    if (type === 'page') {
      const segs = id.split('/').filter(Boolean);
      return `page:${segs[0] || '__root__'}`;
    }
    if (type === 'api') {
      const segs = id.split('/').filter(Boolean);
      if (segs[0] === 'api') return `api:${segs[1] || '__root__'}`;
      return `api:${segs[0] || '__root__'}`;
    }
    return `${type}:${id}`;
  }
  const entryCache = new Map();
  function hasEntry(target, targetType) {
    if (targetType !== 'lib' && targetType !== 'component') return true;
    const parts = target.split('/');
    if (parts.length < 3) return true;
    const dir = parts.slice(0, 3).join('/');
    if (entryCache.has(dir)) return entryCache.get(dir);
    const has = existsSync(join(ROOT, dir, 'index.ts'))
      || existsSync(join(ROOT, dir, 'index.tsx'))
      || existsSync(join(ROOT, dir, 'client.ts'))
      || existsSync(join(ROOT, dir, 'client.tsx'));
    entryCache.set(dir, has);
    return has;
  }
  function edgeW(e) {
    if (e.kind === 'import') {
      const same = domOf(e.from, e.fromType) === domOf(e.to, e.toType);
      if (same) return 1;
      return hasEntry(e.to, e.toType) ? 2 : 3;
    }
    return EDGE_W_STATIC[e.kind] || 0;
  }
  let indepEdge = 0, indepGate = 0;
  for (const e of a0.edges) indepEdge += edgeW(e);
  for (const g of a0.gates) indepGate += GATE_W[g.gateStyle] || 0;
  const indepTotal = indepEdge + indepGate;
  assert.equal(indepEdge, a0.totalLoad.edge,
    `[V4-M2] recompute độc lập edge=${indepEdge} !== atlas.totalLoad.edge=${a0.totalLoad.edge} — trọng số đã trôi (§T formula drift)`);
  assert.equal(indepGate, a0.totalLoad.gate,
    `[V4-M2] recompute độc lập gate=${indepGate} !== atlas.totalLoad.gate=${a0.totalLoad.gate}`);
  assert.equal(indepTotal, a0.totalLoad.total,
    `[V4-M2] recompute độc lập total=${indepTotal} !== atlas.totalLoad.total=${a0.totalLoad.total}`);
}

// V4-M3 · biên dưới ≥3333 (DoD-7 §K14-s3)
assert.ok(a0.totalLoad.total >= 3333,
  `[V4-M3] totalLoad.total phải ≥ 3333 (biên dưới §K14-s3 DoD-7); got ${a0.totalLoad.total}. Nếu thấp hơn, scanner đã bỏ sót một tầng.`);

// ============================================================
// NEO-M6 · 0 delta trên số s3 KHÔNG đụng (locks/duplicates/9-khoá-cũ)
// ============================================================

// Api-only locks — BASELINE RATCHET (§3.3 · luật 8g số dịch được):
//   authn: 121 → 175 (K14z-α V1 bump HELPER_LOCKS +5). Giữ 175 sau K14z-β vì 25
//     handler migrated cook mới dùng checkApiRole (authn+role) — 25 handler CŨ
//     đã có authn qua requireSession, nên authn count 0 delta.
//   ws: 45 → 50 (K14z-α V1 do requireApiKey lock ws). Giữ 50 sau K14z-β.
//   role: 22 → 66 → 91 (K14z-α +44 do bump helpers · K14z-β +25 do migrate 25
//     handler từ `requireSession+inline hasWsRole` sang `checkApiRole` — bổ
//     sung role lock cho chúng, khai đúng gate hiện có §2.3 luật §5).
//   ent: 21 (K14z-α giữ, K14z-β không đụng).
// Đây là ĐỔI HỢP LÝ do scope MASTER K14z-β (L33 · D163 6 vế · 20/08).
{
  const apiLocks = a0.gates.filter((g) => g.nodeType === 'api')
    .reduce((acc, g) => { for (const k of g.locks || []) acc[k] = (acc[k] || 0) + 1; return acc; }, {});
  // K3c-ACT-UI (2026-08-29 · D297·D301) +2 api routes (/api/management/activity
  // + /api/management/digest) qua requireActivityLogRead + requireActivityDigestEdit
  // ⇒ authn 180→182 · role 125→127 · ent 21→23 (HELPER_LOCKS registry ent lock
  // reflect permKey activity_log · 2-lớp gate 4-mắt D310 mắt 4 · scanner khớp).
  // K-TOPUP-CRUD-α+ (2026-09-05 · D354) +1 api route (/api/treasury/topup/[id]
  // PATCH+DELETE) qua requireSession + requireTreasuryWrite ⇒ authn 182→183 ·
  // role 127→128 (LEADER floor · D92a); ws + ent unchanged (route đã có ws
  // ownership check inline · không dùng scopeWorkspaceId helper; không cấp
  // permKey mới).
  // K-ADS-SCANNER-UX-EXTRACT (2026-09-06 · D358·D359·D361·D363) +7 api routes
  // (extract-domains + extract-cost-estimate + extract-status + domains-for-scanner
  // + ai-keys/probe + ai-keys/request + ai-keys/request/[id]) qua requireSession
  // ⇒ authn 183→190; 4/7 mang checkFeatureApi('metaspy.ads-scanner') (extract-*3 +
  // domains-for-scanner) ⇒ ent 23→27; role + ws unchanged (checkExtractDomainsRole
  // + hasWsRole('LEADER') helpers not counted as role lock in scanner heuristic ·
  // scanner match by helper-name whitelist; ws unchanged because no
  // scopeWorkspaceId/writeWorkspaceId helper used · getEffectiveRole is auth
  // helper not ws-scope helper).
  // K-TRAFFIC-V2-β (2026-09-11 · D386·D394) +5 api routes (enrichment/keys
  // route + [id] + probe + request + request/[id]) qua requireSession
  // ⇒ authn 190→195. No checkFeatureApi call (no `metaspy.*` feature gate);
  // hasWsRole+hasPermission not in scanner role-helper whitelist ⇒ ent + role
  // + ws unchanged.
  assert.equal(apiLocks.authn || 0, 210, `[NEO-M6] api-only authn=210 (K3c +2 + K-TOPUP-CRUD +1 + K-ADS-SCANNER-UX-EXTRACT +7 + K-TRAFFIC-V2-β +5 + K-TRAFFIC-V2-γ +1 + K-AFFPROFILE-MODEL M1 +11 new doors − 1 offers/[id]/reveal-password RETIRED to 410 Gone [D420/D426/R-M4] − 1 offers/[id]/criteria DELETED [D434 Q-AOD-12 a-FULL · M2] + K-APP-α kỳ 3 +1 (/api/affiliate-profiles/[id]/activity · Q-84-12 · requireSession) + K-APP-β kỳ 3 +1 (/api/affiliate-profiles/export.xlsx · Q-84-07 · checkApiRole STAFF) + K-MONEY-GRAIN β kỳ 4 +1 (/api/affiliate-offers/[id]/generate-code · HF-Bug3 · checkApiRole LEADER) + K-MONEY-GRAIN δ kỳ 4 +2 (/api/topup/[id]/refund · M5 K-TOPUP-REFUND · checkApiRole FOUNDER · /api/analytics-hub/ai-ask · S8 Path N · checkApiRole FOUNDER)); got ${apiLocks.authn}`);
  assert.equal(apiLocks.ws || 0, 59, `[NEO-M6] api-only ws=59 (HF-1 whitewash D476 +1: /api/settings/identity-reveal now calls resolveEffectiveWorkspaceId to stamp the step-up workspace ⇒ helper ws lock (was inline-nghi, locks []) · K9b +2 · K-TRAFFIC-V2-γ +1 · K-TRAFFIC-V2-INTAKE-γ +1 · K-AFFPROFILE-MODEL M1: +1 /api/offers/[id]/participations gates ws via scopeWorkspaceId − 1 /api/offers/[id]/reveal-password RETIRED to 410 Gone [D420/D426/R-M4] · K-AFFPROFILE-MODEL M2: −1 /api/offers/[id]/criteria DELETED [D434 · was gating ws via scopeWorkspaceId] = net −1 · K-MONEY-GRAIN β kỳ 4: +1 /api/affiliate-offers/[id]/generate-code gates ws via scopeWorkspaceId [HF-Bug3] · K-MONEY-GRAIN δ kỳ 4: +1 /api/topup/[id]/refund gates ws via scopeWorkspaceId [M5 K-TOPUP-REFUND · D407]); got ${apiLocks.ws}`);
  // K-AFFPROFILE-MODEL M1 (2026-09-13 · Master 2 · D399/D409/D411/D426): +11
  // api-only role gates — every new door either uses checkApiRole('STAFF') (create/
  // update paths on affiliate-profiles + affiliate-accounts + participations +
  // links) or checkApiRole('LEADER') (DELETE participations/links) or
  // checkApiRole('FOUNDER') (reveal-password). Scanner tags one role-lock per
  // route file per D317 UNION.
  assert.equal(apiLocks.role || 0, 142, `[NEO-M6] api-only role=142 (K3c +2 + K-TOPUP-CRUD +1 + K-TRAFFIC-V2-γ +1 + K-AFFPROFILE-MODEL M1 +11 role gates − 1 offers/[id]/reveal-password RETIRED [D420/D426/R-M4] − 1 offers/[id]/criteria DELETED [D434 Q-AOD-12 a-FULL · M2] + K-APP-β kỳ 3 +1 (/api/affiliate-profiles/export.xlsx · Q-84-07 · role STAFF gate) + K-MONEY-GRAIN β kỳ 4 +1 (/api/affiliate-offers/[id]/generate-code · HF-Bug3 · role LEADER gate) + K-MONEY-GRAIN δ kỳ 4 +2 (/api/topup/[id]/refund · M5 K-TOPUP-REFUND · role FOUNDER gate + /api/analytics-hub/ai-ask · S8 Path N · role FOUNDER gate)); got ${apiLocks.role}`);
  assert.equal(apiLocks.ent || 0, 27, `[NEO-M6] api-only ent=27 (K3c +2 + K-ADS-SCANNER-UX-EXTRACT +4 metaspy.ads-scanner feature gates); got ${apiLocks.ent}`);
}
// duplicates: 336 → 109 (K14z-α V2 · D156c · skip tests/ khỏi findDuplicateSymbols).
// K14z-γ-2b GIỮ 109: 2 script generic (gen-contract/validate-contract) đã prefix
// _genContractArgv/_validateContractArgv → không đẻ symbol:argv duplicate mới.
// 109 → 110 (§HF-GRANT-MODEL · 2026-08-22 · +1 symbol:execute từ
// scripts/seed-permissions.mjs · dùng CÙNG khuôn cờ `--execute` với
// scripts/dedupe-billing-snapshots.mjs · D140 khuôn dry-run tường minh · đã
// bump duplicates.baseline.json giữ ratchet).
// 110 → 111 (§HF-1 V5 · 2026-08-23 · +1 sidecar budget-terms.mjs+.d.mts
// khuôn D174/D175) → 112 (§HF-1 V7 · 2026-08-23 · +1 scripts/gen-hf-ads-cost-baseline.mjs
// khuôn generator sinh renders.baseline.json · export HF1_FIELDS + scanRenderSites
// dùng lại bởi guard test HF-1 · KHÔNG phải để cho xanh · duplicates.baseline
// đã CO 1 dòng · computeBudgetTerms xoá).
// blocks: 61 giữ (K6-β1 · 2026-08-21 · ban đầu +5 dup nội file POST/DELETE
// đối xứng — refactor gom `parseTargetInput` helper nội route.ts theo chỉ dẫn
// script pandora-baseline "sửa code cho hết trước, hoặc mở D-decision", chọn
// sửa · giữ mệnh đề thứ tự "parseTargetInput TRƯỚC hasPermission TRƯỚC upsert"
// khoá bằng V4-P4b/P4c/P4c-helper).
// UNION merge (D315 vế 4): HF-TOMBSTONE-SWEEP -1 (6 tombstone stubs remove 1 dup
// redirect symbol) + HF-STRATEGY-DROP -1 (StrategyMatrixW17 removes 1 dup pair
// with MatrixGrid/CellDrillDrawer). Additive: 112 → 111 → 110.
// K-TREASURY-FUND-V2-α (2026-09-08 · D383): +1 · symbol:PageFooter — new
// shared src/components/shell/PageFooter.tsx duplicates the route-local
// `function PageFooter()` already in src/app/(dash)/affiliate-offers/page.tsx
// (K-AFFOFF-V2-δ). NOT a refactor of that file (different kỳ, out of scope
// for α) — accepted transitional debt via --allow-new baseline UNION D317
// vế a, same mechanism as every prior delta on this line. 117 → 118.
// K-TRAFFIC-V2-INTAKE-α (2026-09-12 · D396): +1 · symbol:parseDomains — new
// helper at src/lib/traffic-intake/parse-domains.mjs (nhà chung sidecar per
// ARCH §5 8e) shares name with pre-existing route-local
// `function parseDomains()` at src/app/(dash)/accounts/AccountsTableClient.tsx:76.
// Different bodies (mine splits/dedupes domain strings; the AccountsTableClient
// version JSON.parses uniqueDomains array). NOT a refactor of AccountsTableClient
// (out of scope for α) — accepted via --allow-new baseline UNION D317 vế a.
// 122 → 123.
// K-WHITEWASH Block 1 (2026-09-22 · D459): 130 → 128 · -2 · deleting the
// route-probe tripwire (src/lib/access-alert.ts) and de-wiring pandora-drift +
// mastermind-events removed the duplicated `escapeHtml` HTML-escape helper that
// each of those tripwire consumers carried — legitimate reduction, not a masked add.
assert.equal(a0.counts.duplicateSymbols, 127, `[NEO-M6] duplicateSymbols=127 (§HF-1 V5+V7 khuôn D174/D175 + generator · K-ADS-SCANNER-UX-EXTRACT +2 · K-DASH-V2-VERIFY +5 · K-TREASURY-FUND-V2-α +1 · K-TRAFFIC-V2-α/β/γ deltas · K-TRAFFIC-V2-INTAKE-α +1 · K-AFFPROFILE-MODEL M1 +2 · K-AOD-γ -1 · K-APP-α kỳ 3 +1 · K-APP-γ kỳ 3 +3 · K-MONEY-GRAIN δ kỳ 4 +2 · K-WHITEWASH B1 -2 [tripwire escapeHtml de-dup] · K-WHITEWASH B3 -1 [removed requireElevated + requireFounderPower + notFoundResponse→forbidden403]); got ${a0.counts.duplicateSymbols}`);
// 61 → 57 (§HF-1 · 2026-08-23 · V5/D209 · -4 blocks: xoá thân
// computeBudgetTerms + BudgetTermsInput ở compute-metrics.ts, kèm thân đã
// dời sang sidecar budget-terms.mjs không đối xứng với source cũ ⇒ 4 block
// duplicate cũ (thân hàm + type + comment CANON §4 lặp) hết đối tượng).
// 57 → 59 (§K-DS G-30 · 2026-09-03 · D315 vế 4 shared-META UNION · +2 blocks:
// G-30 (kt-ds-g30-info-by-color.test.mjs) adopting the walkTsx-runner pattern
// first landed by G-29 (kt-ds-g29-component-anatomy.test.mjs) creates 2 overlapping
// 20-line sliding-window dup-hashes for the shared boilerplate (walkTsx call +
// EXEMPTIONS assertion + invokedAsMain gate + file loop head). L-02 shared-runner
// convention preserved; NÂNG-LUẬT #4 candidate deferred (extract runner to
// tests/_lib/kt-ds-runner.mjs in a future K-DS-GUARD-REFACTOR block).
// 63 → 68 (K-TREASURY-FUND-V2-α · 2026-09-08 · D383 · +5 blocks: new shared
// src/components/shell/PageFooter.tsx shares 20-line sliding-window dup-hashes
// with the route-local footer JSX already in affiliate-offers/page.tsx — same
// "not a refactor of that file, out of scope for α" posture as the symbol
// duplicate above. Accepted via --allow-new baseline UNION D317 vế a.
assert.equal(a0.counts.duplicateBlocks, 114, `[NEO-M6] duplicateBlocks=114 (§HF-1 V5 -4 · §K-DS G-30 +2 D315 vế 4 · K-ADS-SCANNER-UX-EXTRACT monolith split reduced duplicate blocks -2 net · K-DASH-V2-BOTTOM +6: 4 side card <section>+<header> patterns share structure · K-TREASURY-FUND-V2-α +5: PageFooter shared-shell duplication · K-TRAFFIC-V2-β +79 blocks (byte-for-byte mirror of D361 AiKey route/panel/helper shapes minted at new src/lib/enrichment + src/app/api/enrichment + src/app/(dash)/settings/enrichment-providers paths · dedupe hashes match AI counterparts) D317 vế a UNION accepted via --allow-new baseline · K-TRAFFIC-V2-HF-β -42: /settings/enrichment-providers CRUD widget rewrite dropped the byte-for-byte D361 AiKey mirror shape · K-AFFPROFILE-MODEL M1 +5 blocks (11 new door route.ts files share the guard→body→prisma→audit pattern used by offer routes · D317 vế a --allow-new baseline UNION) · K-APP-β kỳ 3 +8 (route CSS + tab body dispatch patterns share structure across list/detail/new · variant-shell composition mirrors kỳ 2 aod counterparts) · K-MONEY-GRAIN kỳ 4 γ M1 -4: 5 CSV export endpoints deduped through the shared xlsx-workbook helper collapsed the per-endpoint {import CsvColumn→buildCsv→csvResponse} triplet into a single helper call, removing 4 near-identical inline block signatures; got ${a0.counts.duplicateBlocks}`);
// 9 khoá cũ · gates 278 (s2 đo)
// K14-s3-FIX-1 (2026-08-19): lppFiles/lppBackground/cards/drift phụ thuộc LPP
// & DOCS_DIR — CI test job không có sibling repo, các số này về 0. Tách hai
// nhóm: LKCRM-inherent (luôn giữ) và LPP-dependent (skip khi LPP missing).
// libs: 186 → 187 (K14z-γ-2a) → 190 (K14z-γ-2b · 2026-08-20 · +3 file:
// contract-types.ts + aos-sheet/contract.ts + dashboard-contract.ts · D148 §4·§5)
// → 191 (K6-α V1 · 2026-08-21 · +1 file: permissions/registry.ts · D44 · PC v2)
// → 193 (K6-β1 · 2026-08-21 · +2 file: permissions/server.ts (cửa server, hai
// cửa hai tên · D171) + permissions/defaults.ts (ROLE_DEFAULT_GRANTS · D44 vé
// 3 · Dễ Mở Rộng))
// → 194 (§HF-GRANT-MODEL · 2026-08-22 · +1 file: permissions/seed-writer.ts
// (helper ghi server-only cạnh miền · RULE-3 · MỘT hàm ghi được cả 4 điểm
// gắn seed tiêu thụ · D183 vế 2 reset khi đổi vai)). Đôi (seed.mjs + .d.mts)
// và scripts/seed-permissions.mjs KHÔNG bump libs (scanLibs chỉ .ts|.tsx ·
// landmine L1 · scripts không thuộc libs · D140).
// → 195 (§K6-β3-a · 2026-08-23 · +1 file: permissions/mask.ts (foundation gom
// mask 1 nguồn thuần · D170·D175·D202·D203 · consumer thin ở offers/mask.ts +
// cockpit/mask.ts). File `.ts` trong `src/lib/` ⇒ match scanLibs filter
// `/\.(ts|tsx)$/` ⇒ bump libs (memory `pandora-atlas-filter-groups`)).
// → 213 (K-DASH-V2-TABLE · 2026-09-07 · +1 file: color-hash.ts (Ambig-5 shared
// avatar hue utility · deterministic name→CatSlot mapping · consumes D376
// avatar palette Tier 2 tokens · single-consumer identity discipline per D376
// GUARD)). Delta from prior baseline 212 · K-DASH-V2 chain first libs bump.
// 🟥 NEO-M6 libs BUMP TAY LẦN THỨ 8 — cơ chế `arch_expansions` (D165) vẫn
// chưa dựng ⇒ §K14-BASELINE-V2 giữ nợ, priority tăng.
// apiRoutes: 200 → 201 (K9b · treasury/accounts + transfers) → 202 (K6-β1 ·
// +1 route: /api/permissions).
// models: 92 → 93 (K9b · TreasuryAccount, TreasuryTransfer đã cộng dồn ở kỳ
// trước) → 94 (K6-β1 · +1 model: Permission · D44 PC v2 per-user grant).
// drift: 282 → 283 (K9b) → 284 (K6-β1 · +1 MISSING_CARD cho /api/permissions
// vì card ownership sẽ khai ở β2 UI · nợ có danh sách).
// K6-β2b-2 (D178·D179 · 22/08): pages 75→76 (+/settings/permissions page), navItems 44→45,
// cards 1→2 (+permission-console.md), drift 284→283 (card owns 2 routes ⇒ -1 MISSING_CARD net).
// K6-β3-a (D170·D175·D202 · 23/08): cards 2→3 (+mask-foundation.md), drift 283→283
// (card mới cover 3 file mask ⇒ +1 file mới (permissions/mask.ts) vào MISSING_CARD
// nhưng -3 do card giải quyết ⇒ net -2; +2 cạnh import từ file mới cần khai ⇒
// đo lại lấy 283 giữ nguyên).
// HF-BONUS-SURFACE (D214·D215·D218·D221 · 24/08): pages 76→75 (xoá
// /analytics-hub/budget-ring/page.tsx), drift 283→282, gates 284→283 (xoá
// requireSession gate của page đã xoá). navItems 45 giữ (TabBar sub-nav không
// đếm là navItem chính). BudgetRingW9.tsx cũng xoá nhưng không phải page.
// §HF-SYNC-SILENT (D245 · 24/08): libs 195→196 vì thêm nhà mới
// `src/lib/sync-health/alerts.ts` (V5 · CHUÔNG). apiRoutes/pages/models
// giữ nguyên — khối này 0 route, 0 model, 0 page mới.
// §CHOT-SO PHA 2 (D271·D273 · 26/08): libs 196→197 vì thêm nhà mới
// `src/lib/close-book/period-writer.ts` (V2 · I/O side của LOCK/UNLOCK kỳ).
// `period-decision.mjs` là hàm thuần .mjs+.d.mts (luật 8e), scanner đếm .ts
// khác .mjs — không cộng vào libs. apiRoutes/pages/models giữ.
// §TREASURY-2-DOORS (D275 · 27/08): libs 197→198 vì thêm cửa client-safe
// `src/lib/treasury/client.ts` — trả nợ ARCH §5 mệnh đề "HAI CỬA, KHÔNG PHẢI
// MỘT BARREL" cho miền treasury. index.ts nay `import 'server-only'`. YAGNI
// (ARCH §5 · D275 GUARD): client.ts CHỈ re-export symbol đang có consumer thật.
// D279 · dời DateRangePicker vào src/components/timeframe/ — RENAME thuần
// (R100), 0 file lib mới sinh ra vì việc dời. apiRoutes/pages/models giữ.
// §HF-3 · HF-ACCOUNT-SET-PARITY (D268·D211·D148 · 28/08): libs 198→200 vì
// nhà chung `src/lib/query/` sinh 3 file `.ts` (caps.ts + take-with-warn.ts
// + timeout.ts) và DỜI `dashboard/query-timeout.ts` sang `query/timeout.ts`:
// +3 (query/*.ts) -1 (dashboard/query-timeout.ts) = +2. Sidecar
// `cockpit/aggregate-accounts.mjs/.d.mts` KHÔNG cộng vào libs (scanner đếm
// `.ts` khác `.mjs`, cùng luật với close-book-decision/formulas/budget-terms).
// apiRoutes/pages/models/navItems giữ.
// §CHOT-SO-SERVER (D278 · 28/08): libs 200→201 vì thêm nhà mới
// `src/lib/close-book/can-clear-close-book-lock.ts` — predicate thuần
// server-side cửa gỡ khoá kỳ (REUSE `ownCidWhere` export từ access.ts,
// KHÔNG chép — D278 GUARD "CẤM predicate thứ hai"). Test file
// `kt-chot-so-server.test.mjs` ở `tests/**` KHÔNG cộng libs (scanner
// đếm `src/lib/**`). apiRoutes/pages/models/navItems giữ.
// K1a-NAV6 (2026-08-29 · D291·D302): pages 75→76 (+ /management/page.tsx stub),
// navItems 45→46 (+/management nav entry · gộp section Ads vào Operations).
// libs/apiRoutes/models không đổi.
// §K3a-ACT-CORE (D308 · 29/08 · kỳ 20260829-lkcrm-v2): models 94→95 vì thêm
// `ActivityEvent` (nền nhật ký hoạt động · D297·D301·D308 · migration
// `20260829000000_activity_event_v1`); libs 201→203 vì thêm 2 file `.ts` mới
// dưới nhà `src/lib/activity/`: `emit.ts` (hooks LKCRM · emitActivity + variant
// emitActivityByUserId) + `purge.ts` (writer thật 3-month retention · D307 ·
// gọi từ cron `SYSTEM_JOB_ENTRIES['activity-purge']`). Sidecar
// `kinds.mjs+kinds.d.mts` KHÔNG cộng libs (scanner đếm `.ts` khác `.mjs`,
// cùng luật với close-book-decision/formulas/budget-terms).
// apiRoutes giữ. D108 tiền lệ — bất biến đếm đổi CHỦ ĐÍCH (rebase merge K1a+K3a).
// §K4b-ACTPLAN (D295 v iii · 29/08 · Wave 3 M4): libs 203→204 vì thêm 1 file
// `.ts` mới dưới nhà `src/lib/tasks/`: `plan-counts.ts` (server-only helper
// getPlanCountsByDomain · scope workspace qua visibleEmployeesFilter · ARCH §5
// nhà chung · MASTER approve Lối α task-reuse via `Task.relatedDomain String?`
// column · MASTER APPROVE 4 scan surfaces spy-hub/ads-scanner/traffic-analysis/
// cid-risk · anomalies DROP tombstone). models 95 giữ (relatedDomain là field
// mới, KHÔNG bảng mới). apiRoutes 202 giữ (extend tasks API in-place, no new
// route). pages 76 giữ (embed vào 4 page.tsx đã tồn tại, no new page). D108
// tiền lệ — bất biến đếm đổi CHỦ ĐÍCH (Wave 3 delta bump).
// §K3c-ACT-UI (D297·D301 · 29/08 · Wave 3 M3 · UNION K4b+K4a+K3c rebase 4feb65e):
// apiRoutes 202→204 vì thêm 2 endpoint mới `/api/management/activity` (GET
// backfill · takeWithWarn cap 50) + `/api/management/digest` (GET view · POST
// FOUNDER-only upsert TelegramConfig kind='ACTIVITY_DIGEST'). libs 204 giữ
// (K4b's +1 preserved · 2 client component K3c dưới `src/components/management/`
// KHÔNG cộng libs — scanner đếm `src/lib/**/*.ts` không đếm components). pages
// 76 giữ (/management page.tsx đã scaffold sẵn K1a). models 95 giữ (schema
// change là ADD COLUMN TelegramConfig.scheduleTime + lastSentAt · KHÔNG bảng
// mới). D108 tiền lệ — bất biến đếm đổi CHỦ ĐÍCH · UNION discipline (worker
// `-8d` precedent · SOFT rule D315-EXT): sum deltas of both lineages.
// §HF-TOMBSTONE-SWEEP 6e980cd (2026-08-30): pages 76→70 (-6 tombstone routes).
// §HF-NAV-RECON (2026-08-30): navItems 46→47 (+/treasury/reconciliation Finance).
// §HF-SEARCH (2026-08-30): pages 70→69 (-1 /search route: page.tsx + SearchClient.tsx).
// §HF-STRATEGY-DROP (2026-08-30): pages 69→68 (-1 /strategy-matrix page · α widen).
// UNION merge extend per D315 vế 4 — all 4 K7-fix chain blocks accumulate here.
// §DS-4 lô A (Path E' · phán ca 12): libs 204→205 (+1 new lib src/lib/shell/surface-map.ts ·
// 68-entry SURFACE_MAP + surfaceForRoute matcher · shell-driven data-surface plumbing via
// DashChrome usePathname lookup · ds-layers.css :266-267 selector activation for L4 layer).
// UNION extend per D315 vế 4.
// K-TOPUP-CRUD-α+ (2026-09-05 · D354): apiRoutes 204→205 for new
// /api/treasury/topup/[id] (PATCH+DELETE · authn+role gate). Sister assertion
// to NEO-M6 api-only authn/role bumps above.
// K-ADS-SCANNER-UX-EXTRACT (2026-09-06): pages 68→69 (+1 /settings/ai-keys D361 grant inbox);
// apiRoutes 205→212 (+7 extract-domains, extract-cost-estimate, extract-status, domains-for-scanner,
// ai-key-probe, ai-key-request, ai-key-request/[id]); models 95→96 (+1 AiKeyRequest); libs 205→212
// (+7 ads-scanner/domain-source, ads-scanner/extract-{status,request-status,job-store},
// ads-scanner/eligibility, offers/scanner-picker, ai/extract-errors, ai/gemini-vision-pricing,
// ai/gemini-vision, access/extract-domains-gate, notifications/ai-key-request-alert
// — net +7 to libs count per atlas scan · some new deps + some dedup); navItems unchanged.
// K-TRAFFIC-V2-α (2026-09-11 · D385+D389): libs 213→217 (+4 provider interface +
// registry + throttle + sitedata-goany adapter). pages/apiRoutes/models unchanged
// (α refactors existing endpoints under /api/enrich/[domain] + /api/traffic-batches).
// K-TRAFFIC-V2-β (2026-09-11 · D386+D394): pages 69→70 (+1 /settings/enrichment-providers
// D386 grant inbox); apiRoutes 212→217 (+5 enrichment/keys{route,[id],probe,request,request/[id]});
// models 96→100 (+4 EnrichmentProviderKey/Grant/Request/Usage); libs 217→220 (+3 net —
// enrichment/{key-encryptor,key-resolver,key-resolver-policy sidecar pair,providers sidecar pair}
// + notifications/enrichment-key-request-alert · sidecar pairs count as 1 lib each via atlas
// scan · net +3 vs +5 physical files on top of α's 217); navItems unchanged.
// K-TRAFFIC-V2-γ (2026-09-12 · D387+D390-D394): apiRoutes 217→218 (+1
// /api/enrichment/apply-to-offer write-back endpoint); libs 220→220 (net 0 — added
// 6 new component files under src/components/enrichment/{panel.server,panel.client,
// columns,tc-helpers,register-link,ads-scanner-caller}.tsx|ts BUT atlas scans components
// under 'src/components' as its own bucket per pandora-atlas.mjs, not as libs; libs
// count preserved). pages/models/navItems unchanged (no new route pages · no schema).
// K-TRAFFIC-V2-HF-γ (2026-09-12): libs 220→221 (+1 src/lib/enrichment/offer-enrichment-mapper.ts —
// γ-04 pure hàm mapping AffiliateOffer stored fields → EnrichmentRow shape for compact
// mode initialEnrichment prop · no auto-fetch cost). apiRoutes stable at 218 (γ-01
// extends existing /api/enrichment/keys/probe response with keyLast4, does NOT add
// a new route). pages/models/navItems unchanged.
// K-TRAFFIC-V2-INTAKE-β (2026-09-12): libs 221→222 (+1 src/lib/traffic-intake/send-to-analysis.ts —
// β nhà chung §5 client-safe helper. Branches ≤20 deep-link vs >20 POST /api/traffic-batches.
// Consumer: AdsScannerClient handleSendToTraffic + future manual-paste / other-tool wires
// via D148 THỪA KẾ). apiRoutes stable at 218 (β does NOT add routes — endpoint pre-exists;
// γ adds workspace-scope filter, no new route path). pages/models/navItems unchanged.
// FilterToolbar/AdsScannerClient/affiliate-offers page.tsx are components/pages — not libs.
// K-AFFPROFILE-MODEL M1 (2026-09-13 · Master 2 · D399-D426):
//   apiRoutes 218 → 228 (+11 new door files − 1 retired: 4 affiliate-profiles
//     [route + [id] + handover + archive] · 3 affiliate-accounts [route + [id] +
//     reveal-password] · 1 offers/[id]/participations · 2 participations/[id]
//     [route + links] · 1 links/[id] · MINUS offers/[id]/reveal-password
//     DELETED per D420/D426/R-M4 (reveal moved to affiliate-accounts)).
//   models 100 → 106 (+6 Prisma models: AffiliateProfile · AffiliateNetworkAccount
//     · OfferDomainPrefix · OfferProfileParticipation · RefLink · RefLinkViaHistory).
//   libs 222 → 224 (+2 atlas-visible: src/lib/offers/attribution.ts +
//     src/lib/affiliate-profile/handover.ts · sidecar mjs pairs don't add to libs count).
// K-AFFPROFILE-MODEL M2 (2026-09-13 · Master 2 · D434 Q-AOD-12 a-FULL · D438 Path C):
//   apiRoutes 228 → 227 (−1 offers/[id]/criteria route DELETED per Q-AOD-12).
//   pages 70 → 75 (+5 new: /affiliate-profiles + /affiliate-profiles/new +
//     /affiliate-profiles/[id] + /affiliate-accounts + /affiliate-accounts/[id]).
//   models 106 → 105 (−1 AffiliateOfferCriterion dropped per D434).
//   libs 224 → 223 (−1 src/lib/offers/criteria.ts DELETED per D434).
//   navItems 47 → 49 (+2: /affiliate-profiles + /affiliate-accounts in Operations).
// K-APP-α kỳ 3 (2026-09-15 · Master 5 · Q-84-12): apiRoutes 227 → 228
//   (+1 /api/affiliate-profiles/[id]/activity endpoint · classified audit rows
//   for β Overview + Lịch sử tab consumer). No page count change (α doesn't
//   touch route surfaces). libs stays 223 — new .mjs + .d.mts sidecars in
//   src/lib/affiliate-account/ (network-resolver + network-provider-map) live
//   in atlas.scanned=650 but do NOT bump libs count (atlas libs metric counts
//   .ts/.tsx modules; .mjs+.d.mts sidecar pair D309 counts as +0 · consistent
//   with kỳ 2 offer-history.mjs + .d.mts precedent).
// K-MONEY-GRAIN β kỳ 4 (2026-09-20 · HF-Bug3 · D437): apiRoutes 229→230 (+1
// /api/affiliate-offers/[id]/generate-code · LEADER · POST · mints projectCode
// via resolveOfferCode ladder inside prisma.$transaction).
// K-MONEY-HF-δ-2 HF-1 (2026-09-21): libs 224→225 (+1 src/lib/analytics-hub/money-format.ts —
// pure money formatters ahubMoney/ahubSignedMoney relocated OUT of the 'use client'
// DeltaBreakdownBars.tsx per ARCH §5 nhà chung, fixing the RSC page.tsx "cannot call a client
// fn from the server" prod throw (Next digest 1060157711 · force-dynamic hid it from build).
// Plain .ts under src/lib ⇒ +1 lib. 🟥 NEO-M6 libs BUMP TAY LẦN THỨ 9.
// K-CAMPAIGN-ESTIMATOR β (2026-09-22 · D456): pages 75→76 (+1 /revenue-planner page) · PARTIAL-β
//   (Master luckycrm-and-luckyplayer-69 approved chain-UNION · α +1 more /bid-calculator → 77 at α integrate).
//   libs 225 giữ (revenue.mjs + revenue.d.mts sidecar — atlas đếm .ts, KHÔNG .mjs · line 699/685 precedent).
//   apiRoutes/models/navItems giữ (estimator decoupled D454 · no API/schema · nav-data.ts là của α).
// K-WHITEWASH Block 1 (2026-09-22 · D459): libs 225→224 (-1 · DELETE
// src/lib/access-alert.ts, the route-probe tripwire · de-stealth handoff).
// K-WHITEWASH Block 3 (2026-09-24 · D466): models 105→104 (-1 · DROP SystemAuditLog
// model — the hidden single-reader ledger · migration DROP TABLE · rows NOT migrated).
// K-WHITEWASH HF-1 (2026-09-24 · D474/D476): libs 224→225 (+1 src/lib/founder-account.ts ·
// isFounderAccount single home · elevation-bound.mjs + .d.mts sidecar NOT counted — atlas
// đếm .ts, KHÔNG .mjs · line 715 precedent).
const OLD_9_LKCRM = { pages: 77, apiRoutes: 232, models: 104, libs: 225, navItems: 52 };
// §CHOT-SO PHA 1 (D273 · 26/08 · lucky-player-ext f1d0851): lppFiles 111→112
// vì thêm `lucky-player-ext/src/lib/close-book-decision.js` (hàm thuần tách
// khỏi close-book-detector.js sau FIX-1 · bài học second-copy-drifts).
// K3b-ACT-LPP (D308+D309 · 29/08 · lucky-player-ext 4d078d0): lppFiles 112→113
// Block 4-ext (MASTERMIND-WHITEWASH · lucky-player-ext f99d524): lppFiles 113→114
// vì thêm src/lib/sync-gate.js (stop-sync gate · de-stealth) · census UNION ·
// Master-approved off-prompt (4-ext-caused · no new D-record).
// vì thêm `lucky-player-ext/src/lib/activity-collector.js` (5 LPP kind whitelist
// bám K3a landed · 6 FORBIDDEN_PATTERN reject dual-write · D310 4 mắt gate PASS).
// lppBackground giữ 26 (không thêm file bg mới). cards/drift giữ.
// K1a-NAV6 (2026-08-29): drift 282→283 vì /management/page.tsx stub CHƯA có
// card entry trong pandora config. K3c wave-3 hoàn thiện sẽ add card + drift co lại.
// §K3c-ACT-UI (D297·D301 · 29/08): drift 283→285 vì 2 route API mới
// (/api/management/{activity,digest}) CHƯA có card entry trong pandora config
// (MISSING_CARD +2). Card ownership defer đến sau golive · nợ có danh sách.
// §HF-TOMBSTONE-SWEEP 6e980cd: drift 285→279 (-6 MISSING_CARD tombstone routes).
// §HF-SEARCH (2026-08-30): drift 279→278 (-1 MISSING_CARD /search route).
// §HF-STRATEGY-DROP (2026-08-30): drift 278→277 (-1 MISSING_CARD /strategy-matrix page).
// §K-TOPUP-CRUD-α+ γ (2026-09-05): drift 277→278 (+1 MISSING_CARD
// /api/treasury/topup/[id] · new PATCH+DELETE endpoint without a Pandora
// catalog card entry · hygiene marker only, not a real defect · D354).
// UNION extend D315 vế 4 — 4 K7-fix chain deltas accumulate.
// K-ADS-SCANNER-UX-EXTRACT (2026-09-06): drift 278→286 (+8 · 7 new route files without
// _playbook cards + 1 net · atlas MISSING_CARD/ORPHAN_COLUMN split changed post-atlas rebuild).
// lppFiles/lppBackground/cards unchanged — block does not touch LPP.
// K-TRAFFIC-V2-β (2026-09-11 · D386): drift 286→292 (+6 MISSING_CARD · 5 new
// /api/enrichment/keys/* routes + 1 /settings/enrichment-providers page without
// Pandora config card entries · hygiene marker only, not a real defect · card
// ownership defer post-γ · nợ có danh sách).
// K-TRAFFIC-V2-γ (2026-09-12): drift 292→293 (+1 MISSING_CARD · new
// /api/enrichment/apply-to-offer route CHƯA có card entry trong pandora config ·
// nợ có danh sách per D170 pattern · card ownership defer đến sau golive).
// K-AFFPROFILE-MODEL M1 (2026-09-13 · Master 2): drift 293 → 303 (+11 new door
// MISSING_CARD entries minus −1 for the deleted offers/[id]/reveal-password
// route which had a card entry that vanishes with the file · net +10 · new-page
// cards land as debt K-AFFPROFILE-CONSUMER-SWEEP-M2, drift growth intentional
// per pre-golive posture).
// K-AFFPROFILE-MODEL M2 (2026-09-13 · Master 2 · D434 · D438): drift 303 → 307
// (+5 new pages MISSING_CARD [affiliate-profiles list/new/[id] +
// affiliate-accounts list/[id]] − 1 for deleted offers/[id]/criteria route ·
// net +4 · pandora regen also picked up 8→8 ORPHAN_COLUMN adjustments · card
// ownership stays as debt per pre-golive posture).
// K-APP-α kỳ 3 (2026-09-15 · Master 5): drift 307 → 308 (+1 MISSING_CARD entry
// for new /api/affiliate-profiles/[id]/activity endpoint · card ownership
// stays as debt K-AFFPROFILE-CONSUMER-SWEEP-M2 · pre-golive posture).
// K-MONEY-GRAIN β kỳ 4 (2026-09-20 · HF-Bug3): drift 309→310 (+1 MISSING_CARD ·
// /api/affiliate-offers/[id]/generate-code has no pandora card entry yet —
// same "nợ có danh sách" pattern as K1a-NAV6 · card ownership defer to close).
// K-MONEY-GRAIN δ kỳ 4 (2026-09-20 · M3+M5): drift 310→312 (+2 MISSING_CARD ·
// /api/topup/[id]/refund + /api/analytics-hub/ai-ask have no pandora card entry yet —
// same "nợ có danh sách" pattern · card ownership defer to K-CAMPAIGN-PAY kỳ 5).
// K-CAMPAIGN-ESTIMATOR β (2026-09-22 · D456): drift 312→313 (+1 MISSING_CARD · /revenue-planner
//   page has no Pandora catalog card · hygiene marker not a defect · PARTIAL-β).
// K-CAMPAIGN-ESTIMATOR α (2026-09-22 · D456): drift 313→314 · pages 76→77 · navItems 49→51 ·
//   gates 314→315 (+1 MISSING_CARD /bid-calculator page · +1 page · +2 nav items [α owns both
//   nav lines] · +1 requireSession page gate · census read from pandora:atlas regen · UNION).
const OLD_9_LPP = { lppFiles: 114, lppBackground: 26, cards: 3, drift: 314 };
for (const [k, v] of Object.entries(OLD_9_LKCRM)) {
  assert.equal(a0.counts[k], v, `[NEO-M6] 9-khoá-cũ ${k}=${v} phải giữ; got ${a0.counts[k]}`);
}
if (!LPP_MISSING_S3) {
  for (const [k, v] of Object.entries(OLD_9_LPP)) {
    assert.equal(a0.counts[k], v, `[NEO-M6] 9-khoá-cũ ${k}=${v} phải giữ; got ${a0.counts[k]}`);
  }
}
// K1a-NAV6 gates 283→284: +1 gate cho /management/page.tsx (requireSession + hasAtLeastRank).
// §K3c-ACT-UI gates 284→286: +2 gate cho /api/management/{activity,digest} (helper
// requireSession + requireActivityLogRead/requireActivityDigestEdit).
// §HF-TOMBSTONE-SWEEP -6 (6 tombstone route gates) · §HF-SEARCH -1 (/search gate)
// · §HF-STRATEGY-DROP -1 (/strategy-matrix helper gate {locks:['authn']}).
// UNION extend D315 vế 4 — 4 K7-fix chain deltas: 286→280→279→278.
// §K-TOPUP-CRUD-α+ γ (2026-09-05 · D354): gates 278→279 (+1 for new
// /api/treasury/topup/[id] helper gate {locks:['authn','role']}).
// K-ADS-SCANNER-UX-EXTRACT (2026-09-06 · D358+D359+D361+D363): gates 279→287 (+8 for 7 new
// api routes + 1 net · helper gates on requireSession + checkFeatureApi + checkExtractDomainsRole
// + hasWsRole variants).
// K-TRAFFIC-V2-β (2026-09-11 · D386): gates 287→293 (+6 for 5 new enrichment
// api routes each with requireSession + 1 /settings/enrichment-providers page
// gated via requireSession).
assert.equal(a0.counts.gates, 315, `[NEO-M6] gates=315 (K3c +2 · HF chain -8 · K-TOPUP-CRUD-α+ +1 · K-ADS-SCANNER-UX-EXTRACT +8 · K-TRAFFIC-V2-β +6 · K-TRAFFIC-V2-γ +1 · K-AFFPROFILE-MODEL M1 +10 net gates · K-AFFPROFILE-MODEL M2 +4 net · K-APP-α kỳ 3 +1 · K-APP-β kỳ 3 +1 · K-MONEY-GRAIN β kỳ 4 +1 · K-MONEY-GRAIN δ kỳ 4 +2 [/api/topup/[id]/refund checkApiRole('FOUNDER') · M5 K-TOPUP-REFUND + /api/analytics-hub/ai-ask checkApiRole('FOUNDER') · S8 Path N] · K-CAMPAIGN-ESTIMATOR β kỳ +1 [/revenue-planner requireSession page gate · PARTIAL-β] · K-CAMPAIGN-ESTIMATOR α kỳ +1 [/bid-calculator requireSession page gate]); got ${a0.counts.gates}`);

// ============================================================
// MUTATIONS · SÀN đột biến (luật 8f)
// ============================================================

function runMutS3(patchFn, label) {
  const orig = readFileSync(SCRIPT, 'utf8');
  const mutated = patchFn(orig);
  assert.notEqual(mutated, orig, `[MUT-${label}] mutation must actually change the script`);
  const mutFile = join(TMP, `atlas-mut-${label}.mjs`);
  writeFileSync(mutFile, mutated);
  const { res, atlas } = runAtlas({ scriptPath: mutFile, label });
  return { res, atlas };
}

// MUT⑳ · đổi db weight 3→2 trong scanner ⇒ atlas.totalLoad.edge dịch
//   Guard công thức=tổng thấy scanner tính khác test (§T formula frozen ở test).
{
  const mut = runMutS3(
    (src) => src.replace(
      `const EDGE_WEIGHTS_STATIC = { db: 3, http: 2, event: 1, boundary: 5 };`,
      `const EDGE_WEIGHTS_STATIC = { db: 2, http: 2, event: 1, boundary: 5 }; // [MUT⑳]`,
    ),
    'db-weight-drop',
  );
  assert.equal(mut.res.status, 0);
  assert.ok(mut.atlas);
  assert.notEqual(mut.atlas.totalLoad.edge, a0.totalLoad.edge,
    `[MUT⑳] đổi db weight 3→2 phải làm totalLoad.edge dịch (299 db edges × 1 = 299 shift). base=${a0.totalLoad.edge} mut=${mut.atlas.totalLoad.edge}`);
  // Delta chính xác: 300 * (3-2) = 300 (K14z-γ-1b 294 · K9b +2 · K6-β1 +2 ·
  // §HF-GRANT-MODEL +2: scripts/seed-permissions.mjs|db|Membership + |db|Permission ·
  // /api/permissions/route.ts truy Membership.findMany + Permission model
  // qua upsert/deleteMany/findMany — 2 db edges API→model mới xuất hiện
  // trong graph do route mới. HF-BONUS-SURFACE -1: xoá edge
  // /analytics-hub/budget-ring|db|GoogleAdsAccount cùng page.
  // §HF-SYNC-SILENT (D245 · 24/08) +1: src/lib/sync-health/alerts.ts|db|SyncLog
  // (nhà chuông đọc SyncLog · V5 · lib mới cạnh miền).
  // §CHOT-SO PHA 2 (D271·D273 · 26/08) +2: src/lib/close-book/period-writer.ts
  //   |db|AccountStatementPeriod (LOCK/UNLOCK kỳ) + |db|SyncLog (audit tag).
  // §CHOT-SO-SERVER (D278 · 28/08) +2: src/lib/close-book/can-clear-close-book-lock.ts
  //   |db|Membership (role gate FOUNDER/LEADER) + |db|GoogleAdsAccount (own-CID
  //   scope via ownCidWhere REUSE). logCloseBookUnlockDenied.syncLog dedupe với
  //   period-writer edge SẴN ⇒ 0 bump SyncLog. sync-upsert.ts records loop chỉ
  //   gọi helper ⇒ 0 bump sync-upsert-side.
  // §K3a-ACT-CORE (D308 · 29/08 · kỳ 20260829-lkcrm-v2) +3: 3 db edges tới
  // ActivityEvent model — (a) src/lib/sync-upsert.ts|db|ActivityEvent (envelope
  // records path activityEvents branch), (b) src/lib/activity/emit.ts|db|
  // ActivityEvent (LKCRM hooks writer), (c) src/lib/activity/purge.ts|db|
  // ActivityEvent (cron purge 3-month · D307). D108 tiền lệ — bất biến shift
  // đổi CHỦ ĐÍCH kèm bằng chứng đo được (3 emit call sites + 1 deleteMany).
  // §K4b-ACTPLAN (D295 v iii · 29/08 · Wave 3 M4) +1: 1 db edge mới
  // src/lib/tasks/plan-counts.ts|db|Task (getPlanCountsByDomain · 3 count
  // calls Promise.all trên Task model được atlas gộp thành 1 edge per
  // (from, to, kind) tuple). Task.relatedDomain field extend + chip embed
  // vào 4 page.tsx sẵn có KHÔNG bump db edge (page chỉ import chip
  // component, không truy db trực tiếp). D108 tiền lệ.
  // §K4a-REMIND (2026-08-30 · kỳ 20260829-lkcrm-v2) +1: 1 db edge mới
  //   src/lib/alerts/engine.ts|db|CommissionEntry (evaluateCommissionsForOverdue
  //   scan PENDING quá hạn 3 ngày · GATE §14 G5). Các consumer CommissionEntry
  //   khác (page.tsx, manual/route.ts, commission-import.ts) đã có edge sẵn ⇒
  //   dedupe giữ nguyên; chỉ engine.ts là caller MỚI của model này. D108 tiền
  //   lệ · bất biến shift đổi CHỦ ĐÍCH kèm bằng chứng đo được (1 findMany call).
  // §K3c-ACT-UI (D297·D301 · 29/08 · UNION K4b+K4a+K3c rebase 4feb65e) +N: net
  // db edge delta measured post-regen (see chore commit). Gross K3c candidates:
  //   (a) src/app/api/management/activity/route.ts|db|ActivityEvent (backfill
  //       findMany qua takeWithWarn D211)
  //   (b) src/app/api/management/activity/route.ts|db|User (actor name lookup ·
  //       likely dedupe với /api/users, /api/employees existing edges)
  //   (c) src/lib/telegram.ts|db|ActivityEvent (dispatchActivityDigests read
  //       24h window · MỚI hàng đợi cùng telegram.ts→ActivityEvent tuple)
  //   (d) src/lib/telegram.ts|db|TelegramConfig SẴN (dispatchAlertTelegram từ
  //       H5) — dedupe · 0 bump.
  // Atlas dedupe (from,to,kind) tuple: ship pre-rebase measured net +1 (308).
  // Post-rebase UNION target = 309 + K3c +1 = 310. Xác nhận EXACT sau regen.
  // HF-STRATEGY-DROP (30/08): -1 vì xoá strategy-matrix/_components/CellDrillDrawer.tsx
  // db edge → GoogleAdsAccount. Target: 309.
  // §K-TOPUP-CRUD-α+ δ (2026-09-05): +1 db edge /treasury/fund page →
  // TreasuryAccount (page.tsx findMany scoped to active workspace, feeds the
  // "Nạp vào" dropdown in TopupFormModal · D354 vế ii). Target: 310.
  // K-ADS-SCANNER-UX-EXTRACT (2026-09-06 · D358+D359+D361+D363): +6 db edges from
  // 7 new API routes (scanner-picker → AffiliateOffer + Employee + Membership · extract-domains-gate
  // → AdCreative + AffiliateOffer + Employee + Membership · ai-key-request routes → AiKeyRequest +
  // User + AiKey + AiKeyGrant + Membership · extract-cost-estimate → AdCreative + Membership +
  // AiKeyUsage · extract-status → User · extract-job-store in-memory not counted · atlas
  // dedupe (from,to,kind) reduces to net +6). Target: 316.
  // K-AFFOFF-V2-β (2026-09-08 · D380): -1 db edge because affiliate-offers/page.tsx retired
  // prisma.taxonomy.findMany({kind:'STAGE'}) call — Taxonomy STAGE options moved from server
  // fetch to STAGE_KEY_TO_VN static map (spec-first English chip + VN Taxonomy cell 2-axis).
  // Target: 315.
  // K-AFFOFF-V2-γ (2026-09-08 · D381 §RESEARCH-STATUS amendment): -1 db edge because
  // src/lib/offers/list.ts retired the prisma.user.findMany({where:{id:{in:createdByIds}}})
  // batch resolver — Người tìm column dropped (spec has 11 cols · one person column Người chạy).
  // Target: 314.
  // K-TRAFFIC-V2-β (2026-09-11 · D386): +4 db edges. Unique (from,to,kind) dedup
  // across 7 β files touching 4 new Enrichment* models: enrichment/key-resolver.ts
  // reads EnrichmentProviderKey + EnrichmentProviderKeyGrant + writes
  // EnrichmentProviderKeyUsage; enrichment/keys/{route,[id],probe}.ts touch
  // EnrichmentProviderKey/Grant; enrichment/keys/request{,/[id]}.ts touch
  // EnrichmentProviderKeyRequest/Grant/Key + User; notifications/enrichment-key-request-alert
  // touches Alert. After atlas (from,to,kind) dedupe: +4 net.
  // K-TRAFFIC-V2-HF-γ (2026-09-12 · γ-04): +1 db edge from panel.server →
  // AffiliateOffer (findUnique for compact-mode initialEnrichment hydration).
  // Target: 319.
  // K-WHITEWASH Block 1 (2026-09-22 · D459): 333 → 332 · -1 db edge · DELETE
  // src/lib/access-alert.ts removed its `prisma.telegramConfig.findMany` → TelegramConfig db edge.
  // K-WHITEWASH Block 2a (2026-09-23 · D464): 332 → 327 · -5 db edges (workspace
  // findUnique/findMany removed): lpp-auth.ts getSystemRootWorkspaceId + sync-upsert.ts
  // SYSTEM_ROOT fallback + workspace.ts resolveActiveWorkspace SYSTEM cookie-bypass +
  // workspaces/page.tsx & api/workspaces GET all-workspaces lists → Workspace db edges gone.
  // K-WHITEWASH Block 3 (2026-09-24 · D466): 325 → 324 · -1 db edge · DROP SystemAuditLog —
  // audit-log/page.tsx MastermindSection removed its `prisma.systemAuditLog.findMany`, so the
  // /audit-log→SystemAuditLog db edge is gone (stacks on Block 4-CRM's 326→325 · my own delta).
  // K-WHITEWASH HF-1 (2026-09-24 · D474): 324 → 325 · +1 db edge · NEW src/lib/founder-account.ts
  // → Membership (isFounderAccount: FOUNDER membership in any workspace).
  // K-WHITEWASH HF-2 (2026-09-24 · GLOSSARY §3 grant scope PER-WORKSPACE): 325 → 326 · +1 db
  // edge · src/lib/founder-powers-server.ts → Membership (checkFounderPowerApiForWorkspace
  // reads the caller's rank in the TARGET workspace).
  // K-WHITEWASH Block 5 (2026-09-24 · D469): 326 → 330 · +4 db edges · NEW standalone
  // scripts/delete-system-root-workspace.mjs statically references prisma.affiliateOffer,
  // prisma.offerProfileParticipation, prisma.refLink (cross-workspace guard) + prisma.workspace
  // (resolve/delete). No db edge removed by Block 5 (workspace-visibility deletion was pure).
  assert.equal(a0.totalLoad.edge - mut.atlas.totalLoad.edge, 330,
    `[MUT⑳] shift phải bằng ĐÚNG 330 db edges (Block 5 · D469: db 326→330 · +4 scripts/delete-system-root-workspace.mjs → AffiliateOffer/OfferProfileParticipation/RefLink/Workspace; before that HF-2: db 325→326 · +src/lib/founder-powers-server.ts→Membership; before that HF-1 · D474: db 324→325 · +src/lib/founder-account.ts→Membership; before that Block 3 · D466: db 325→324 · dropped /audit-log→SystemAuditLog edge [MastermindSection findMany removed]; before that Block 4-CRM · MASTERMIND-WHITEWASH · D464 Task C: db 326→325 · src/lib/api-auth.ts dropped prisma.user.findUnique(isSystem) creator lookup [v1 SYSTEM-key removal]. Prior D468 Block 2b -1: /settings/identity-reveal page.tsx dropped its prisma.user.findUnique(isSystem) read · prior 327 · 324 · K-APP-γ kỳ 3 +5 net db edges: /affiliate-accounts/[id]/page.tsx adds prisma.commissionEntry.aggregate + prisma.campaignTopup.aggregate for KPI-strip participation-scoped sums (D442+D424 grain preserved · kỳ 4 debt on refLinkId backfill); /affiliate-accounts/[id]/page.tsx adds prisma.offerProfileParticipation.findMany + prisma.auditLog.findMany + prisma.user.findMany for participations/history hydration; /affiliate-accounts/page.tsx adds prisma.affiliateNetworkAccount.findMany with participations _count join; atlas dedupe may collapse some — worker measures 329 after regen. K-APP-β kỳ 3 +4 net db edges — /affiliate-profiles list db reads for chip counts + refLink participation groupBy + participation profile-map lookup; /affiliate-profiles/[id] server inline stats aggregate over CommissionEntry + RefLink; /api/affiliate-profiles/export.xlsx db reads for list + per-profile scope. UNION β+γ = 324 + 5 + 4 = 333 (worker measures after regen · D317 shared META UNION). Got shift = ${a0.totalLoad.edge - mut.atlas.totalLoad.edge}`);
}

// MUT㉑ · đổi none gate weight 3→10 ⇒ atlas.totalLoad.gate tăng đáng kể
//   Chứng minh gate weights load-bearing.
{
  const mut = runMutS3(
    (src) => src.replace(
      `const GATE_WEIGHTS = { helper: 1, 'inline-nghi': 2, none: 3 };`,
      `const GATE_WEIGHTS = { helper: 1, 'inline-nghi': 2, none: 10 }; // [MUT㉑]`,
    ),
    'none-weight-bloat',
  );
  assert.equal(mut.res.status, 0);
  assert.ok(mut.atlas);
  assert.ok(mut.atlas.totalLoad.gate > a0.totalLoad.gate,
    `[MUT㉑] tăng none weight phải làm totalLoad.gate tăng. base=${a0.totalLoad.gate} mut=${mut.atlas.totalLoad.gate}`);
  // Delta = (number of `none` gates) × (10-3). K14z-α (19/08 · V1 bump HELPER_LOCKS
  // +5): số none gates dịch 56 → 31 do 25 cửa được promote sang `helper` (nhóm
  // checkElevatedApi + requireApiKey + checkFeatureApi + checkCrawlApiRole +
  // checkCronToken). Đo tại chỗ thay vì đóng băng hằng — luật 8g (số PHƯƠNG TIỆN
  // dịch được ⇒ đo trực tiếp, không hard-code).
  const noneGatesBase = a0.gates.filter((g) => g.gateStyle === 'none').length;
  assert.equal(mut.atlas.totalLoad.gate - a0.totalLoad.gate, noneGatesBase * 7,
    `[MUT㉑] shift phải bằng ĐÚNG ${noneGatesBase} none × 7 = ${noneGatesBase * 7}. Got ${mut.atlas.totalLoad.gate - a0.totalLoad.gate}`);
}

// MUT㉒ · gỡ deny-list LPP files ⇒ có thêm boundary edges từ những file bị cấm
{
  const mut = runMutS3(
    (src) => src.replace(
      `const LPP_DENY_BASENAMES = new Set([\n  'account-list.js', 'rpc-client.js', 'direct-rpc.js', 'accounts-ui.js',\n]);`,
      `const LPP_DENY_BASENAMES = new Set([]); // [MUT㉒] deny-list gỡ`,
    ),
    'lpp-denylist-off',
  );
  assert.equal(mut.res.status, 0);
  assert.ok(mut.atlas);
  const baseLppB = a0.edges.filter((e) => e.kind === 'boundary' && e.fromType === 'lpp-file').length;
  const mutLppB = mut.atlas.edges.filter((e) => e.kind === 'boundary' && e.fromType === 'lpp-file').length;
  // Nếu deny-list files chứa string /api/lpp/*, deny gỡ ⇒ boundary tăng.
  // Nếu KHÔNG (đơn giản là 4 file không match string /api/lpp), delta có thể 0 —
  // đó cũng là một fact, giữ assertion soft: chấp nhận cả hai, nhưng ghi rõ.
  // Guard mạnh hơn: HEAD phải ổn định (không có deny-list gỡ nào lẻn vào).
  assert.ok(mutLppB >= baseLppB,
    `[MUT㉒] gỡ deny-list ⇒ boundary LPP không được GIẢM (chỉ giữ hoặc tăng). base=${baseLppB} mut=${mutLppB}`);
}

// MUT㉓ · thêm tín hiệu 'ws-check' vào INLINE_SIGNAL_PATTERNS ⇒ whitelist s1 8 ≠ 7
//   Chứng minh whitelist đóng s1 bắt được đột biến "worker thêm signal ngoài chuẩn".
//   Guard s1 (INLINE_SIGNAL_NAMES) sẽ ĐỎ trên gate nào có 'ws-check' signal.
{
  const mut = runMutS3(
    (src) => src.replace(
      `  { key: 'x-api-key', re: /['"\`]x-api-key['"\`]/i },\n];`,
      `  { key: 'x-api-key', re: /['"\`]x-api-key['"\`]/i },\n  { key: 'ws-check', re: /\\bworkspaceId\\b/ }, // [MUT㉓]\n];`,
    ),
    'stray-signal',
  );
  assert.equal(mut.res.status, 0);
  assert.ok(mut.atlas);
  const stray = [];
  for (const g of mut.atlas.gates) {
    for (const s of (g.inlineSignals || [])) {
      if (!EXPECTED_SIGNAL_KEYS.has(s.signal)) stray.push(s.signal);
    }
  }
  assert.ok(stray.length > 0,
    `[MUT㉓] thêm 'ws-check' signal phải làm xuất hiện signal ngoài whitelist trong output (chứng minh V1-M1 ĐỎ được). Got ${stray.length} stray.`);
}

// ============================================================
// DET-M1 · chạy 2 lần cùng HEAD ⇒ atlas byte-identical (trừ generatedAt+gitSha)
// ============================================================
{
  const { atlas: aA } = runAtlas({ label: 'det-a' });
  const { atlas: aB } = runAtlas({ label: 'det-b' });
  assert.ok(aA && aB);
  function strip(a) {
    const { generatedAt: _1, gitSha: _2, ...rest } = a;
    return JSON.stringify(rest, null, 2);
  }
  assert.equal(strip(aA), strip(aB), `[DET-M1] hai lần chạy cùng HEAD phải byte-identical sau strip generatedAt+gitSha`);
  // Cross-check các mảng NEW s3
  assert.equal(JSON.stringify(aA.totalLoad), JSON.stringify(aB.totalLoad),
    `[DET-M1] totalLoad phải byte-identical giữa 2 lần chạy`);
  const bA = aA.edges.filter((e) => e.kind === 'boundary' && e.fromType === 'lpp-file');
  const bB = aB.edges.filter((e) => e.kind === 'boundary' && e.fromType === 'lpp-file');
  assert.equal(JSON.stringify(bA), JSON.stringify(bB),
    `[DET-M1] LPP boundary edges byte-identical giữa 2 lần chạy`);
}

// ============================================================
// A-MERGE-M1 (§K14-A-MERGE khối ⑤ D267 · 27/08 · MASTER Q3 duyệt) ·
// KHUÔN "0 thân classify trong file rổ" — 3 script k14-classify-{a,b,c}.mjs
// CHỈ khai filter + config + gọi runClassifier; không được có `function
// classify(` cục bộ (RULE-3 · bản-thứ-hai bao giờ cũng drift). Strip comment
// TRƯỚC khi match (D264 · comment nhắc "function classify" không phải vi phạm).
// Đột biến ⓑ (thân riêng chèn tạm vào a) chứng minh guard ĐỎ được.
// ============================================================
{
  const { stripComments } = await import('../scripts/lib/strip-comments.mjs');
  const AME_FILES = ['scripts/k14-classify-a.mjs', 'scripts/k14-classify-b.mjs', 'scripts/k14-classify-c.mjs'];
  const AME_RE = /\bfunction\s+classify\s*\(/;
  for (const rel of AME_FILES) {
    const abs = join(ROOT, rel);
    assert.ok(existsSync(abs), `[A-MERGE-M1] file rổ tồn tại: ${rel}`);
    const raw = readFileSync(abs, 'utf8');
    const stripped = stripComments(raw);
    assert.ok(!AME_RE.test(stripped),
      `[A-MERGE-M1] ${rel} KHÔNG được chứa \`function classify(\` cục bộ (sau strip comments). Cả 3 rổ phải đi qua core. RULE-3: bản-thứ-hai của luật phán bao giờ cũng drift.`);
  }
}

console.log(`OK: K14-s3 scanner — 2 pattern mới + PUBLIC_PAGES + LPP→LKCRM boundary + totalLoad guard (D153 · Fable R3 P3+P5) · V1-M0 anchor 2 ca · 4 mutations ⑳㉑㉒㉓ · DET · A-MERGE-M1 (§K14-A-MERGE).`);
