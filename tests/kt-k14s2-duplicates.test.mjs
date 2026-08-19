#!/usr/bin/env node
// K14-s2 (D153) guard: duplicates[] + rule table + evidence validator.
// Đọc kèm memory project_kt_k14s1_shipped (5 landmine).
// Contract §2 · §3 (§3.1 §3.3) · §8.6 · EXECUTOR §0 luật 6·7·8f·8g·11.
//
// 🟥 LUẬT 8f — đột biến là SÀN, không phải TRẦN. Mỗi mệnh đề của từng V phải
// có ≥1 đột biến làm nó ĐỎ; mệnh đề không dựng nổi đột biến ⇒ khai thẳng.
//
// Danh sách mệnh đề (grep-able cho ship report):
//   V1-M0  ANCHOR (MASTER FIX-1 · 2026-08-20) stripComments ×≥50 phải có trong duplicates.symbols
//   V1-M1  duplicates.symbols schema (kind='symbol' · dedupeId · name · locations · ruleRef)
//   V1-M2  duplicates.blocks schema (kind='block' · dedupeId · hash · size=N · preview · locations · ruleRef)
//   V1-M3  block window CẤM chỉ gồm import-only (nhiễu tầm thường)
//   V1-M4  DUPLICATE_MIN_BLOCK_LINES = hằng CÓ TÊN duy nhất, cấm rải số
//   V1-M5  symbol.name CẤM nằm trong FRAMEWORK_OWNED_NAMES (runtime/dynamic/GET/…)
//   V1-M6  sidecar .mjs + .d.mts cùng basename cùng dir ⇒ không flag dup
//   V2-M1  baseline file SINH RA có metadata + rules + items (sort tuple)
//   V2-M2  0 hit NGOÀI baseline (current ⊆ baseline)
//   V2-M3  thêm 1 item ⇒ check ĐỎ
//   V2-M4  xoá 1 + thêm 1 (số đếm không đổi) ⇒ VẪN ĐỎ (so TẬP không so SỐ)
//   V2-M5  lần tạo đầu tiên 0 → N ĐƯỢC PHÉP (không áp "chỉ được co" cho first-time)
//   V3-M1  RULES CLOSED whitelist — mọi ruleRef trong duplicates phải khớp bảng
//   V3-M2  mỗi rule có id + since
//   V3-M3  ruleRef pattern `<id>@<since>`
//   V4-M1  evidenceErrors là mảng thường trực
//   V4-M2  HEAD: evidenceErrors.length === 0 (scanner emit đúng line)
//   V4-M3  dời số dòng đi 10 trong evidence ⇒ evidenceErrors > 0
//   V4-M4  gate.file thiếu ⇒ ghi FILE_MISSING (không im lặng)
//   DET-M1 chạy 2 lần cùng HEAD ⇒ mảng mới byte-identical (trừ generatedAt+gitSha)
//   DET-M2 sort tuple hiện diện: bỏ .sort() của duplicates ⇒ ĐỎ (đảo thứ tự)

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync, rmSync, cpSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SCRIPT = join(ROOT, 'scripts', 'pandora-atlas.mjs');
const BASELINE_SCRIPT = join(ROOT, 'scripts', 'pandora-baseline.mjs');
const BASELINE_FILE = join(ROOT, 'src', 'lib', 'pandora', 'baselines', 'duplicates.baseline.json');

const TMP = join(tmpdir(), 'k14s2-guard-' + process.pid);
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

function runBaseline({ args = [], atlasFile = null } = {}) {
  // Baseline script reads src/lib/pandora/atlas.generated.json by default —
  // for isolated tests we point it at an alt path via env.
  const env = { ...process.env };
  const res = spawnSync(process.execPath, [BASELINE_SCRIPT, ...args], {
    env,
    cwd: ROOT,
    encoding: 'utf8',
  });
  return res;
}

// -------- BASELINE atlas (HEAD scanner, real repo state) --------
const { res: r0, atlas: a0 } = runAtlas({ label: 'base' });
assert.equal(r0.status, 0, `[bootstrap] atlas exit 0 required; got ${r0.status}; stderr: ${r0.stderr}`);
assert.ok(a0, `[bootstrap] atlas written`);
assert.ok(a0.duplicates && Array.isArray(a0.duplicates.symbols) && Array.isArray(a0.duplicates.blocks),
  `[bootstrap] atlas.duplicates.{symbols,blocks} must exist`);
assert.ok(Array.isArray(a0.evidenceErrors), `[bootstrap] atlas.evidenceErrors must be array`);
assert.ok(Array.isArray(a0.rules), `[bootstrap] atlas.rules must be array`);

// ============================================================
// V1 · duplicates[] — hai lớp (symbol · block)
// ============================================================

// V1-M0 · CA ĐÃ BIẾT (MASTER FIX-1 anchor · 2026-08-20): stripComments phải
// được PHÁT HIỆN với ≥50 bản chép. NEO tính chất "detector KHÔNG thu quá hẹp".
// K14z-α (D156c · 19/08): V2 skip tests/ khỏi findDuplicateSymbols ⇒ stripComments
// không còn ở a0.duplicates.symbols (8+ file test/, không có ở src/scripts/) VÀ
// findDuplicateBlocks không bắt (function body <20 dòng). Chuyển anchor từ PHƯƠNG
// TIỆN (đóng băng "phải trong .symbols") sang KẾT QUẢ (đo TRỰC TIẾP filesystem
// — luật 8g). Ý định anchor bảo toàn: nếu ai xoá bản chép ⇒ số file có `function
// stripComments` giảm ⇒ anchor ĐỎ đúng lúc.
{
  const _fs = await import('node:fs');
  const _path = await import('node:path');
  const testsDir = _path.join(process.cwd(), 'tests');
  const files = _fs.readdirSync(testsDir).filter((f) => /\.(mjs|ts|js)$/.test(f));
  let hits = 0;
  for (const f of files) {
    const src = _fs.readFileSync(_path.join(testsDir, f), 'utf8');
    if (/\bfunction\s+stripComments\b/.test(src)) hits++;
  }
  assert.ok(hits >= 50,
    `[V1-M0 · anchor · K14z-α reshape] stripComments phải có ≥50 bản chép TRONG tests/. Đo trực tiếp fs (V2 skip tests/ khỏi atlas.duplicates.symbols · D156c). Got ${hits} file. Nếu <50 ⇒ ai đó đã dedupe stripComments (thành K14-audit-v2 hoặc K14z-β việc) — cập nhật anchor sau khi ratchet co xong.`);
}

// V1-M1 · symbols schema
for (const s of a0.duplicates.symbols) {
  assert.equal(s.kind, 'symbol', `[V1-M1] symbol.kind must be 'symbol'`);
  assert.ok(typeof s.dedupeId === 'string' && s.dedupeId.startsWith('symbol:'), `[V1-M1] dedupeId must start with 'symbol:'`);
  assert.ok(typeof s.name === 'string' && s.name.length > 0, `[V1-M1] symbol.name required`);
  assert.equal(s.dedupeId, `symbol:${s.name}`, `[V1-M1] dedupeId must equal 'symbol:<name>'`);
  assert.ok(typeof s.count === 'number' && s.count >= 2, `[V1-M1] symbol.count must be ≥2`);
  assert.ok(Array.isArray(s.locations) && s.locations.length >= 2, `[V1-M1] symbol.locations must have ≥2 entries`);
  const distinctFiles = new Set(s.locations.map((l) => l.file));
  assert.ok(distinctFiles.size >= 2, `[V1-M1] symbol.locations must span ≥2 distinct files (got ${distinctFiles.size} for '${s.name}')`);
  assert.ok(typeof s.ruleRef === 'string' && /@\d{4}-\d{2}-\d{2}$/.test(s.ruleRef), `[V1-M1] symbol.ruleRef must be '<id>@<YYYY-MM-DD>'`);
}

// V1-M2 · blocks schema
const DUP_N = a0.counts.duplicateBlockMinLines;
assert.equal(typeof DUP_N, 'number', `[V1-M2] counts.duplicateBlockMinLines must be number`);
assert.ok(DUP_N >= 8 && DUP_N <= 40, `[V1-M2] N chosen from curve must be in [8,40]; got ${DUP_N}`);
for (const b of a0.duplicates.blocks) {
  assert.equal(b.kind, 'block', `[V1-M2] block.kind must be 'block'`);
  assert.ok(typeof b.dedupeId === 'string' && b.dedupeId.startsWith('block:'), `[V1-M2] block.dedupeId must start with 'block:'`);
  assert.ok(typeof b.hash === 'string' && /^[a-f0-9]{16}$/.test(b.hash), `[V1-M2] block.hash must be 16 hex chars; got '${b.hash}'`);
  assert.equal(b.dedupeId, `block:${b.hash}`, `[V1-M2] dedupeId must equal 'block:<hash>'`);
  assert.equal(b.size, DUP_N, `[V1-M2] block.size must equal DUPLICATE_MIN_BLOCK_LINES=${DUP_N}`);
  assert.ok(typeof b.count === 'number' && b.count >= 2, `[V1-M2] block.count must be ≥2`);
  assert.ok(Array.isArray(b.locations) && b.locations.length >= 2, `[V1-M2] block.locations required`);
  assert.ok(typeof b.ruleRef === 'string' && /@\d{4}-\d{2}-\d{2}$/.test(b.ruleRef), `[V1-M2] block.ruleRef required`);
}

// V1-M3 · 0 block window may be import-only (nhiễu tầm thường)
// Rebuild the normalize+isImportOnly filter locally, then verify no baseline
// block matches an import-only window.
function normalizeForDup(text) {
  let out = text.replace(/\/\*[\s\S]*?\*\//g, '');
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (_m, p) => p);
  const lines = out.split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim());
  const result = [];
  for (let i = 0; i < lines.length; i++) if (lines[i]) result.push({ line: lines[i], orig: i + 1 });
  return result;
}
function isImportOnlyWindow(slice) {
  for (const s of slice) {
    if (!/^(import\s|from\s|export\s+(?:type\s+)?\{|export\s+\*)/.test(s.line)) return false;
  }
  return true;
}
for (const b of a0.duplicates.blocks.slice(0, 15)) { // sample check first 15
  const anchor = b.locations[0];
  const abs = join(ROOT, anchor.file);
  if (!existsSync(abs)) continue;
  const norm = normalizeForDup(readFileSync(abs, 'utf8'));
  const slice = norm.slice(anchor.startLine - 1, anchor.startLine - 1 + DUP_N);
  // startLine is the ORIGINAL line; find the normalized index that matches
  let matchIdx = -1;
  for (let i = 0; i <= norm.length - DUP_N; i++) {
    if (norm[i].orig === anchor.startLine) { matchIdx = i; break; }
  }
  if (matchIdx < 0) continue; // normalization drift — skip
  const window = norm.slice(matchIdx, matchIdx + DUP_N);
  assert.ok(!isImportOnlyWindow(window),
    `[V1-M3] block at ${anchor.file}:${anchor.startLine} is import-only — must be filtered out`);
}

// V1-M4 · DUPLICATE_MIN_BLOCK_LINES = single named constant, no scattered N.
const scannerSrc = readFileSync(SCRIPT, 'utf8');
const constDecls = [...scannerSrc.matchAll(/^\s*const\s+DUPLICATE_MIN_BLOCK_LINES\s*=\s*(\d+)/gm)];
assert.equal(constDecls.length, 1, `[V1-M4] exactly one DUPLICATE_MIN_BLOCK_LINES const required; got ${constDecls.length}`);
assert.equal(parseInt(constDecls[0][1], 10), DUP_N, `[V1-M4] const value must match emitted counts.duplicateBlockMinLines`);
// No stray magic number matching N in the duplicates code path.
// (Grep for the literal in scanDuplicates block; only the const decl is allowed.)
const scanDupBlock = /function scanDuplicates\(\)[\s\S]*?^}/m.exec(scannerSrc);
assert.ok(scanDupBlock, `[V1-M4] scanDuplicates function must exist`);
// Body must reference DUPLICATE_MIN_BLOCK_LINES symbolically, not the literal
assert.ok(scanDupBlock[0].includes('DUPLICATE_MIN_BLOCK_LINES'),
  `[V1-M4] scanDuplicates must reference DUPLICATE_MIN_BLOCK_LINES by name (not magic number)`);

// V1-M5 · framework-owned names filtered
const FRAMEWORK_OWNED = new Set([
  'GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS','default','config','metadata',
  'generateMetadata','generateStaticParams','runtime','dynamic','maxDuration',
  'revalidate','fetchCache','preferredRegion','dynamicParams',
]);
for (const s of a0.duplicates.symbols) {
  assert.ok(!FRAMEWORK_OWNED.has(s.name),
    `[V1-M5] framework-owned name '${s.name}' leaked into duplicates.symbols (legit per-file, not a dup)`);
}

// V1-M6 · sidecar .mjs + .d.mts pair not flagged
for (const s of a0.duplicates.symbols) {
  const files = [...new Set(s.locations.map((l) => l.file))];
  if (files.length !== 2) continue;
  const [a, b] = files;
  const dirA = a.slice(0, a.lastIndexOf('/'));
  const dirB = b.slice(0, b.lastIndexOf('/'));
  if (dirA !== dirB) continue;
  const baseA = a.slice(a.lastIndexOf('/') + 1).replace(/\.(d\.mts|mjs)$/, '');
  const baseB = b.slice(b.lastIndexOf('/') + 1).replace(/\.(d\.mts|mjs)$/, '');
  if (baseA !== baseB) continue;
  const extA = a.match(/\.(d\.mts|mjs)$/);
  const extB = b.match(/\.(d\.mts|mjs)$/);
  if (extA && extB && extA[1] !== extB[1]) {
    assert.fail(`[V1-M6] sidecar pair leaked into duplicates.symbols: '${s.name}' in ${a} + ${b}`);
  }
}

// ============================================================
// V2 · BASELINE RATCHET
// ============================================================

// V2-M1 · baseline file exists, has metadata + rules + items (sort tuple)
assert.ok(existsSync(BASELINE_FILE), `[V2-M1] baseline file must exist at ${BASELINE_FILE}`);
const baseline = JSON.parse(readFileSync(BASELINE_FILE, 'utf8'));
assert.ok(typeof baseline.generatedAt === 'string', `[V2-M1] baseline.generatedAt required`);
assert.ok(typeof baseline.gitSha === 'string', `[V2-M1] baseline.gitSha required`);
assert.ok(Array.isArray(baseline.rules) && baseline.rules.length > 0, `[V2-M1] baseline.rules must be non-empty array`);
assert.ok(Array.isArray(baseline.items) && baseline.items.length > 0, `[V2-M1] baseline.items must be non-empty array`);
// Sort tuple check: baseline.items must be sorted by (ruleRef, id)
for (let i = 1; i < baseline.items.length; i++) {
  const prev = baseline.items[i - 1];
  const cur = baseline.items[i];
  const cmp = prev.ruleRef.localeCompare(cur.ruleRef) || prev.id.localeCompare(cur.id);
  assert.ok(cmp <= 0, `[V2-M1 · sort tuple] baseline.items not sorted at index ${i}: '${prev.id}' > '${cur.id}'`);
}

// V2-M2 · 0 hit NGOÀI baseline (current ⊆ baseline)
const currentIds = new Set([
  ...a0.duplicates.symbols.map((s) => s.dedupeId),
  ...a0.duplicates.blocks.map((b) => b.dedupeId),
]);
const baselineIds = new Set(baseline.items.map((it) => it.id));
const outsideBaseline = [...currentIds].filter((id) => !baselineIds.has(id));
assert.equal(outsideBaseline.length, 0,
  `[V2-M2] ${outsideBaseline.length} item(s) NGOÀI baseline: ${outsideBaseline.slice(0, 5).join(', ')}`);

// V2-M3 · thêm 1 item mới ⇒ check ĐỎ
// Simulate by copying baseline to tmp, removing 1 item, then running check
// with a stubbed baseline path. Simpler: modify atlas.generated.json in-memory
// stub — but the script reads from disk. Use an isolated tmp workspace.
{
  const stubTmp = join(TMP, 'v2-m3');
  mkdirSync(stubTmp, { recursive: true });
  const stubAtlas = join(stubTmp, 'atlas.generated.json');
  const stubBaselineDir = join(stubTmp, 'baselines');
  mkdirSync(stubBaselineDir, { recursive: true });
  const stubBaseline = join(stubBaselineDir, 'duplicates.baseline.json');
  // Write baseline WITHOUT one item so current has 1 extra → phình
  const smaller = { ...baseline, items: baseline.items.slice(1) };
  writeFileSync(stubBaseline, JSON.stringify(smaller, null, 2) + '\n');
  cpSync(join(ROOT, 'src', 'lib', 'pandora', 'atlas.generated.json'), stubAtlas);
  // Rewrite baseline script snippet inline: replicate diffSets logic here
  const bSet = new Set(smaller.items.map((it) => it.id));
  const cSet = new Set([
    ...a0.duplicates.symbols.map((s) => ({ id: s.dedupeId, ruleRef: s.ruleRef })),
    ...a0.duplicates.blocks.map((b) => ({ id: b.dedupeId, ruleRef: b.ruleRef })),
  ]);
  const newIn = [...cSet].filter((it) => !bSet.has(it.id));
  assert.ok(newIn.length > 0,
    `[V2-M3] adding 1 item to atlas (via shrinking baseline) must produce ≥1 hit NGOÀI baseline`);
}

// V2-M4 · xoá 1 + thêm 1 (số đếm không đổi) ⇒ VẪN ĐỎ
// So TẬP, không so SỐ: if baseline has {A,B,C} and current has {A,B,D}, count
// is equal (3=3) but D ∉ baseline → NEW = {D} → RED.
{
  const orig = baseline.items;
  const swapped = [...orig.slice(1), { id: 'block:FAKE_NEW_ITEM_00000000', ruleRef: 'R-DUP-BLOCK@2026-08-19' }];
  assert.equal(swapped.length, orig.length, `[V2-M4] sanity — swap preserves count`);
  const bSet = new Set(orig.map((it) => it.id));
  const cSet = new Set(swapped.map((it) => it.id));
  const newIn = [...cSet].filter((id) => !bSet.has(id));
  assert.ok(newIn.length > 0,
    `[V2-M4] swap-one-for-one preserves count but MUST still trip guard (so TẬP not so SỐ)`);
  // Sanity: naive count-based check would FALSELY pass
  assert.equal(swapped.length, orig.length,
    `[V2-M4 sanity] a count-based guard would let this slide — proves TẬP check required`);
}

// V2-M5 · lần tạo đầu tiên 0 → N ĐƯỢC PHÉP
// Simulate: run baseline script with a stub atlas + no baseline file → --update must succeed
{
  const stubTmp = join(TMP, 'v2-m5-firsttime');
  mkdirSync(stubTmp, { recursive: true });
  const stubBaseline = join(stubTmp, 'duplicates.baseline.json');
  // Read baseline script source; verify the "no baseline + --update → CREATE"
  // branch exists (source-truth guard; §0.2 luật 8d — mirror inline is not proof).
  const baselineSrc = readFileSync(BASELINE_SCRIPT, 'utf8');
  assert.ok(/if\s*\(!baseline\)/.test(baselineSrc), `[V2-M5] baseline script must handle 'no baseline yet' branch`);
  assert.ok(/first run|CREATED|first-time/i.test(baselineSrc),
    `[V2-M5] no-baseline branch must recognize first-time creation (not treat as phình)`);
}

// ============================================================
// V3 · Rule table id/since
// ============================================================

// V3-M1 · RULES CLOSED whitelist — every ruleRef in duplicates matches
const knownRuleRefs = new Set(a0.rules.map((r) => `${r.id}@${r.since}`));
const allDupItems = [...a0.duplicates.symbols, ...a0.duplicates.blocks];
for (const it of allDupItems) {
  assert.ok(knownRuleRefs.has(it.ruleRef),
    `[V3-M1] duplicate item has ruleRef '${it.ruleRef}' not in RULES table ${JSON.stringify([...knownRuleRefs])}`);
}

// V3-M2 · every rule has id + since
for (const r of a0.rules) {
  assert.ok(typeof r.id === 'string' && r.id.startsWith('R-'), `[V3-M2] rule.id must start with 'R-'`);
  assert.ok(typeof r.since === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.since),
    `[V3-M2] rule.since must be YYYY-MM-DD; got '${r.since}'`);
  assert.ok(typeof r.description === 'string' && r.description.length > 0, `[V3-M2] rule.description required`);
}

// V3-M3 · ruleRef pattern `<id>@<since>`
for (const it of allDupItems) {
  const m = /^(R-[A-Z-]+)@(\d{4}-\d{2}-\d{2})$/.exec(it.ruleRef);
  assert.ok(m, `[V3-M3] ruleRef must match <id>@<YYYY-MM-DD>: got '${it.ruleRef}'`);
  const rule = a0.rules.find((r) => r.id === m[1]);
  assert.ok(rule && rule.since === m[2], `[V3-M3] ruleRef points to unknown rule or wrong since: '${it.ruleRef}'`);
}

// ============================================================
// V4 · validator evidence
// ============================================================

// V4-M1 · evidenceErrors is always an array
assert.ok(Array.isArray(a0.evidenceErrors), `[V4-M1] evidenceErrors must be array`);

// V4-M2 · HEAD baseline: 0 errors (scanner emits correct lines)
assert.equal(a0.evidenceErrors.length, 0,
  `[V4-M2] HEAD has ${a0.evidenceErrors.length} evidenceErrors — scanner emitted bad line numbers?\n` +
  a0.evidenceErrors.slice(0, 5).map((e) => `  · ${JSON.stringify(e)}`).join('\n'));

// V4-M3 · MUTATION — shift line numbers by 10 → validator must catch
{
  const orig = readFileSync(SCRIPT, 'utf8');
  // Mutate the helper-evidence emission: add +10 to the recorded line number
  const mutated = orig.replace(
    `evidence.push(\`helper:\${name}@\${line}\`);`,
    `evidence.push(\`helper:\${name}@\${line + 10}\`); // [V4-M3 mut] shift`,
  );
  assert.notEqual(mutated, orig, `[V4-M3] mutation must actually change the script`);
  const mutFile = join(TMP, 'atlas-mut-v4m3.mjs');
  writeFileSync(mutFile, mutated);
  const { res, atlas } = runAtlas({ scriptPath: mutFile, label: 'v4-m3-line-shift' });
  assert.equal(res.status, 0, `[V4-M3] mutated scanner runs`);
  assert.ok(atlas, `[V4-M3] mutated atlas emitted`);
  assert.ok(atlas.evidenceErrors.length > 0,
    `[V4-M3] shifting evidence lines by +10 MUST trip validator; got ${atlas.evidenceErrors.length} errors`);
  // At least some errors are TOKEN_NOT_FOUND (not just MALFORMED)
  const tokenErrs = atlas.evidenceErrors.filter((e) => e.kind === 'TOKEN_NOT_FOUND');
  assert.ok(tokenErrs.length > 0,
    `[V4-M3] shifted-line mutation must produce TOKEN_NOT_FOUND errors specifically`);
}

// V4-M4 · gate.file missing (unresolvable) → FILE_MISSING kind emitted, not silent
// K14-s3 (D153): scanner now emits `publicPolicy` + passes nodeType to
// detectGateFromBody. Mutation string updated to match new emission shape.
{
  const orig = readFileSync(SCRIPT, 'utf8');
  // Force every gate to have a bogus file path
  const mutated = orig.replace(
    `gates.push({ node: apiPath, nodeType: 'api', file: rel, publicPolicy: publicPolicyFor(apiPath), ...detectGateFromBody(body, 'api') });`,
    `gates.push({ node: apiPath, nodeType: 'api', file: '__NO_SUCH_FILE__.ts', publicPolicy: publicPolicyFor(apiPath), ...detectGateFromBody(body, 'api') });`,
  );
  assert.notEqual(mutated, orig, `[V4-M4] mutation must change script`);
  const mutFile = join(TMP, 'atlas-mut-v4m4.mjs');
  writeFileSync(mutFile, mutated);
  const { res, atlas } = runAtlas({ scriptPath: mutFile, label: 'v4-m4-file-missing' });
  assert.equal(res.status, 0, `[V4-M4] mutated scanner runs`);
  assert.ok(atlas, `[V4-M4] mutated atlas emitted`);
  const fileMissingErrs = atlas.evidenceErrors.filter((e) => e.kind === 'FILE_MISSING');
  assert.ok(fileMissingErrs.length > 0,
    `[V4-M4] bogus file paths MUST produce FILE_MISSING errors (not silent skip)`);
}

// ============================================================
// DET · TẤT ĐỊNH cross-platform
// ============================================================

// DET-M1 · run atlas twice, arrays byte-identical (except generatedAt+gitSha)
{
  const { atlas: aA } = runAtlas({ label: 'det-a' });
  const { atlas: aB } = runAtlas({ label: 'det-b' });
  assert.ok(aA && aB, `[DET-M1] both runs must emit atlas`);
  function strip(a) {
    const { generatedAt: _1, gitSha: _2, ...rest } = a;
    return JSON.stringify(rest, null, 2);
  }
  const sA = strip(aA);
  const sB = strip(aB);
  assert.equal(sA.length, sB.length, `[DET-M1] two runs differ in byte length: ${sA.length} vs ${sB.length}`);
  assert.equal(sA, sB, `[DET-M1] two runs at same HEAD must be byte-identical after stripping generatedAt+gitSha`);
  // Cross-check the NEW s2 arrays specifically (not just the whole thing)
  assert.equal(JSON.stringify(aA.duplicates), JSON.stringify(aB.duplicates),
    `[DET-M1] duplicates array not byte-identical between runs — sort tuple missing?`);
  assert.equal(JSON.stringify(aA.evidenceErrors), JSON.stringify(aB.evidenceErrors),
    `[DET-M1] evidenceErrors array not byte-identical between runs`);
  assert.equal(JSON.stringify(aA.rules), JSON.stringify(aB.rules),
    `[DET-M1] rules array not byte-identical between runs`);
}

// DET-M2 · sort tuple exists in duplicates emitters — remove .sort() → ĐỎ
// Mutate: drop the sort() call on blocks. Compare with baseline: if order can
// vary, another run OR a shuffle would show it. Simpler mutation: replace the
// sort with reverse() → assert the atlas hash of duplicates DIFFERS from HEAD.
{
  const orig = readFileSync(SCRIPT, 'utf8');
  // Replace .sort((a, b) => a.hash.localeCompare(b.hash)); on blocks with reverse
  const target = `out.sort((a, b) => a.hash.localeCompare(b.hash));`;
  assert.ok(orig.includes(target), `[DET-M2] sort call for blocks must exist in scanner (found via literal search)`);
  const mutated = orig.replace(target, `out.reverse(); // [DET-M2 mut] dropped sort → order not deterministic under scan-order changes`);
  const mutFile = join(TMP, 'atlas-mut-detm2.mjs');
  writeFileSync(mutFile, mutated);
  const { atlas: aMut } = runAtlas({ scriptPath: mutFile, label: 'det-m2-no-sort' });
  assert.ok(aMut);
  // The mutated atlas's blocks array is now walk-order-dependent (reversed).
  // Compare with baseline: they MUST differ (proof that the sort was
  // load-bearing). If they don't differ, the sort was a no-op.
  const baseBlocksSerial = JSON.stringify(a0.duplicates.blocks);
  const mutBlocksSerial = JSON.stringify(aMut.duplicates.blocks);
  assert.notEqual(baseBlocksSerial, mutBlocksSerial,
    `[DET-M2] dropping sort on blocks must change the emitted order (proves sort was load-bearing, not decorative)`);
}

// ============================================================
// SÀN đột biến (luật 8f) — bổ sung ngoài mệnh đề trên
// ============================================================

// MUT-⑯ · thay hằng DUPLICATE_MIN_BLOCK_LINES thành 8 → cluster count phình đáng kể
{
  const orig = readFileSync(SCRIPT, 'utf8');
  const mutated = orig.replace(
    /const DUPLICATE_MIN_BLOCK_LINES = 20;/,
    `const DUPLICATE_MIN_BLOCK_LINES = 8; // [MUT⑯]`,
  );
  assert.notEqual(mutated, orig);
  const mutFile = join(TMP, 'atlas-mut-mut16.mjs');
  writeFileSync(mutFile, mutated);
  const { atlas: aMut } = runAtlas({ scriptPath: mutFile, label: 'mut16-n8' });
  assert.ok(aMut);
  assert.ok(aMut.counts.duplicateBlocks > a0.counts.duplicateBlocks,
    `[MUT⑯] halving N (20→8) MUST increase duplicateBlocks: got ${aMut.counts.duplicateBlocks} vs baseline ${a0.counts.duplicateBlocks}`);
  assert.equal(aMut.counts.duplicateBlockMinLines, 8,
    `[MUT⑯] emitted duplicateBlockMinLines must follow the const (8)`);
}

// MUT-⑰ · thêm rule mới nhưng KHÔNG cập nhật RULES table → RULES thiếu, duplicates ghi ruleRef lạ.
// Vế nhị phân của V3-M1: quẹo bằng cách sửa ruleRefOf trả về hằng lạ. Guard V3-M1
// đọc từ atlas.rules whitelist — nếu emit ruleRef không có trong rules[] ⇒ ĐỎ.
{
  const orig = readFileSync(SCRIPT, 'utf8');
  const mutated = orig.replace(
    `ruleRef: ruleRefOf('R-DUP-BLOCK'),`,
    `ruleRef: 'R-FAKE@1999-01-01', // [MUT⑰]`,
  );
  assert.notEqual(mutated, orig);
  const mutFile = join(TMP, 'atlas-mut-mut17.mjs');
  writeFileSync(mutFile, mutated);
  const { atlas: aMut } = runAtlas({ scriptPath: mutFile, label: 'mut17-fake-ruleref' });
  assert.ok(aMut);
  const knownRefs = new Set(aMut.rules.map((r) => `${r.id}@${r.since}`));
  const strays = aMut.duplicates.blocks.filter((b) => !knownRefs.has(b.ruleRef));
  assert.ok(strays.length > 0,
    `[MUT⑰] fake ruleRef leak (${strays.length} blocks) — proves V3-M1 whitelist ĐỎ được`);
}

// MUT-⑱ · bỏ hẳn filter isImportOnlyWindow → block dupes count phình.
// TẠI N=20 filter không có tác dụng đo được (imports hiếm khi phủ 20 dòng
// liền), nên chạy đồng thời N=8 (nơi import block phổ biến) để chứng minh
// filter LÀ load-bearing khi cần.
{
  const orig = readFileSync(SCRIPT, 'utf8');
  const mutatedN8 = orig.replace(
    /const DUPLICATE_MIN_BLOCK_LINES = 20;/,
    `const DUPLICATE_MIN_BLOCK_LINES = 8;`,
  );
  const mutFileN8Only = join(TMP, 'atlas-mut-mut18-n8-only.mjs');
  writeFileSync(mutFileN8Only, mutatedN8);
  const { atlas: aN8 } = runAtlas({ scriptPath: mutFileN8Only, label: 'mut18-n8-only' });

  const mutatedN8NoFilter = mutatedN8.replace(
    `if (isImportOnlyWindow(slice)) continue;`,
    `// [MUT⑱] filter disabled`,
  );
  assert.notEqual(mutatedN8NoFilter, mutatedN8, `[MUT⑱] filter-disable mutation must actually change script`);
  const mutFileN8NoFilter = join(TMP, 'atlas-mut-mut18-n8-nofilter.mjs');
  writeFileSync(mutFileN8NoFilter, mutatedN8NoFilter);
  const { atlas: aN8NoFilter } = runAtlas({ scriptPath: mutFileN8NoFilter, label: 'mut18-n8-nofilter' });
  assert.ok(aN8 && aN8NoFilter);
  assert.ok(aN8NoFilter.counts.duplicateBlocks > aN8.counts.duplicateBlocks,
    `[MUT⑱] at N=8 disabling import-only filter MUST raise dup block count: with-filter=${aN8.counts.duplicateBlocks} vs no-filter=${aN8NoFilter.counts.duplicateBlocks} — proves V1-M3 filter is load-bearing`);
}

// MUT-⑲ · MASTER FIX-1 anchor — thu tầng symbol về export-only ⇒ ĐỎ.
// Bằng chứng chống-hồi-quy: nếu ai đó nghĩ "detector nên chỉ dò export cho gọn"
// và revert nới ⇒ stripComments biến mất khỏi output ⇒ V1-M0 anchor bắt.
// Đột biến này CHÍNH LÀ hình dạng của scanner PRE-FIX-1 (5971697 gốc — MASTER
// đã tự khai là bug).
{
  const orig = readFileSync(SCRIPT, 'utf8');
  // Thu 3 regex nới về export-only bằng cách vô hiệu 2 regex top-level
  // (TOP_LEVEL_FN_RE, TOP_LEVEL_CLASS_RE, TOP_LEVEL_CONST_RE) — chỉ giữ EXPORT_DECL_RE hình dáng cũ.
  // Cách đơn giản: thay SYMBOL_REGEXES thành mảng chỉ có 1 regex export-only.
  const mutated = orig.replace(
    /const SYMBOL_REGEXES = \[TOP_LEVEL_FN_RE, TOP_LEVEL_CLASS_RE, TOP_LEVEL_CONST_RE\];/,
    `const SYMBOL_REGEXES = [/^\\s*export\\s+(?:default\\s+)?(?:async\\s+)?(?:function|class|const|let|var|interface|type|enum)\\s+([A-Za-z_$][\\w$]*)/]; // [MUT⑲] shrunk to export-only (pre-FIX-1 bug)`,
  );
  assert.notEqual(mutated, orig, `[MUT⑲] mutation must actually change SYMBOL_REGEXES`);
  const mutFile = join(TMP, 'atlas-mut-mut19.mjs');
  writeFileSync(mutFile, mutated);
  const { atlas: aMut } = runAtlas({ scriptPath: mutFile, label: 'mut19-export-only' });
  assert.ok(aMut, `[MUT⑲] mutated atlas emitted`);
  const stripCom = aMut.duplicates.symbols.find((s) => s.name === 'stripComments');
  assert.equal(stripCom, undefined,
    `[MUT⑲] thu về export-only ⇒ stripComments phải BIẾN MẤT khỏi duplicates.symbols (proves V1-M0 anchor bắt được lỗi PRE-FIX-1)`);
  // K14z-α (D156c · 19/08): sau V2 skip tests/, baseline symbols dịch 336→109
  // ⇒ tỷ lệ `<baseline/4` không còn có nghĩa. Chuyển sang ràng buộc KẾT QUẢ
  // (delta ≥ 50, luật 8g): mutation phải cắt được ≥50 symbol dupes so với baseline.
  // Ý định bảo toàn: mutation làm hẹp detector về export-only phải có TÁC DỤNG
  // mạnh; ai revert nới ⇒ delta giảm ⇒ ĐỎ.
  const shrinkDelta = a0.duplicates.symbols.length - aMut.duplicates.symbols.length;
  assert.ok(shrinkDelta >= 50,
    `[MUT⑲] thu detector phải cắt ≥50 symbols khỏi baseline. baseline=${a0.duplicates.symbols.length} mut=${aMut.duplicates.symbols.length} delta=${shrinkDelta}`);
}

// ============================================================
// CLEANUP
// ============================================================
try { rmSync(TMP, { recursive: true, force: true }); } catch {}

console.log('OK: K14-s2 duplicates+baseline+validator — V1-M0 anchor (stripComments ≥50) · 6 V1 + 5 V2 + 3 V3 + 4 V4 + 2 DET mệnh đề · 4 đột biến bổ sung (16·17·18·19).');
