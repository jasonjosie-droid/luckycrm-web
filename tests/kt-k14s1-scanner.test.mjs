#!/usr/bin/env node
// K14-s1 (D153) guard for scripts/pandora-atlas.mjs
// Contract §2 · §3 · §8 · EXECUTOR §0 luật 6·7·8f·11.
//
// Design principles wired in (each mệnh đề named for ship report traceability):
//   [E1..E8]  edges schema WHITELIST ĐÓNG + kind/typeOnly rules
//   [G1..G7]  gates schema WHITELIST ĐÓNG + coverage
//   [M1..M3]  mapping rule-id CLOSED enum + unmappedSources=0
//   [C1..C3]  counts.found === independent walk (§8.2 mẫu số ĐỘC LẬP)
//   [U1..U2]  V5b nuốt lỗi — LPP_ROOT thiếu ⇒ unreadable populated, exit 0
//   [S1..S3]  V6 shape — 9 old keys preserved
//   [COV1]    độ phủ libs — every lib appears in mapping, incl. zero-edge libs
//   [MUT①..④] sàn 4 đột biến (luật 8f) — plus one mệnh-đề đột biến per V beyond sàn
//
// This test WILL rewrite atlas outputs into a temp dir (PANDORA_ATLAS_OUT env),
// never touching the committed src/lib/pandora/atlas.generated.json.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SCRIPT = join(ROOT, 'scripts', 'pandora-atlas.mjs');

const TMP = join(tmpdir(), 'k14s1-guard-' + process.pid);
mkdirSync(TMP, { recursive: true });

function toPosix(p) { return p.split(sep).join('/'); }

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

// ---------------- BASELINE ----------------
const { res: r0, atlas: a0 } = runAtlas({ label: 'base' });
assert.equal(r0.status, 0, `baseline scanner must exit 0 (got ${r0.status}); stderr: ${r0.stderr}`);
assert.ok(a0, 'baseline atlas must be written');

// ============================================================
// [S1..S3] V6 — 9 old keys preserved + counts still carry old counters
// ============================================================
const OLD_KEYS = ['pages', 'apiRoutes', 'models', 'navItems', 'libs', 'lppFiles', 'lppColumns', 'cards', 'drift'];
for (const k of OLD_KEYS) {
  assert.ok(k in a0, `[S1] old key '${k}' missing from atlas output`);
  assert.ok(Array.isArray(a0[k]), `[S2] old key '${k}' must remain an array`);
}
const OLD_COUNT_KEYS = ['pages', 'apiRoutes', 'models', 'libs', 'navItems', 'lppFiles', 'lppBackground', 'lppLibs', 'lppParsers', 'lppColumns', 'cards', 'drift'];
for (const k of OLD_COUNT_KEYS) {
  assert.equal(typeof a0.counts[k], 'number', `[S3] counts.${k} must remain a number`);
}

// ============================================================
// [E1..E8] WHITELIST ĐÓNG for edges
// FIX-1: EDGE_KEYS adds `trigger` (event-only field); EVENT_TRIGGERS is CLOSED
// (3 values), and every event edge MUST carry a valid trigger — proves "who
// kích hoạt" survives the self-loop encoding.
// ============================================================
const EDGE_KINDS = new Set(['import', 'http', 'db', 'event', 'boundary']);
const EDGE_KEYS = new Set(['from', 'fromType', 'to', 'toType', 'kind', 'typeOnly', 'trigger']);
const EVENT_TRIGGERS = new Set(['cron', 'webhook', 'sse']);
// FIX-2 (D153): whitelist 6 khoá (added `authn` — CONTRACT §2.3 updated by MASTER).
// A 7th value ⇒ ĐỎ (mutation ⑪ proves).
const LOCK_VALUES = new Set(['ws', 'role', 'runtime', 'deny', 'ent', 'authn']);
const KNOWN_MODEL_NAMES = new Set(a0.models.map((m) => m.name));

for (const e of a0.edges) {
  // E2: only allowed keys
  for (const k of Object.keys(e)) {
    assert.ok(EDGE_KEYS.has(k), `[E2] edge has stray key '${k}': ${JSON.stringify(e)}`);
  }
  // E1: kind whitelist
  assert.ok(EDGE_KINDS.has(e.kind), `[E1] edge.kind '${e.kind}' not in whitelist: ${JSON.stringify(e)}`);
  // E8: typeOnly if present is boolean
  if ('typeOnly' in e) assert.equal(typeof e.typeOnly, 'boolean', `[E8] typeOnly must be boolean`);
  // E3: import edges must resolve to a real node (to should exist as some node)
  if (e.kind === 'import') {
    assert.ok(typeof e.to === 'string' && e.to.length > 0, `[E3] import edge missing 'to'`);
  }
  // E4: http edges target /api/. K14-s3-FIX-1 (D153): CHO PHÉP http tới /api/lpp/*
  // khi nguồn là LKCRM tự-reference (script/lib/component/page/api). Boundary CHỈ
  // dành cho fromType='lpp-file' (scanLppBoundaryEdges phát). Xem E6 để ràng buộc.
  if (e.kind === 'http') {
    assert.ok(e.to.startsWith('/api/'), `[E4] http edge 'to' must start with /api/: ${e.to}`);
    if (e.to.startsWith('/api/lpp/')) {
      // FIX-1: http → /api/lpp/* hợp lệ CHỈ khi fromType ∈ LKCRM (không phải lpp-file)
      assert.notEqual(e.fromType, 'lpp-file',
        `[E4-FIX-1] http edge từ lpp-file tới /api/lpp/* phải mang kind:'boundary' (xuyên hệ thật). Got: ${JSON.stringify(e)}`);
    }
  }
  // E5: db edges target a known model
  if (e.kind === 'db') {
    assert.ok(KNOWN_MODEL_NAMES.has(e.to), `[E5] db edge target '${e.to}' not a known model`);
  }
  // E6: boundary edges target /api/lpp/*
  if (e.kind === 'boundary') {
    assert.ok(e.to.startsWith('/api/lpp/'), `[E6] boundary edge must target /api/lpp/*: ${e.to}`);
  }
  // E7: event edges are self-loops (from === to, both api)
  if (e.kind === 'event') {
    assert.equal(e.from, e.to, `[E7] event edge must be self-loop`);
    assert.equal(e.fromType, 'api', `[E7] event edge fromType must be 'api'`);
    assert.equal(e.toType, 'api', `[E7] event edge toType must be 'api'`);
    // FIX-1 V2: event MUST carry trigger from CLOSED whitelist
    assert.ok('trigger' in e, `[E7-FIX1] event edge missing 'trigger': ${JSON.stringify(e)}`);
    assert.ok(EVENT_TRIGGERS.has(e.trigger), `[E7-FIX1] event.trigger '${e.trigger}' not in whitelist ${JSON.stringify([...EVENT_TRIGGERS])}`);
  }
  // FIX-1 V2 corollary: `trigger` field is ONLY valid on event edges
  if ('trigger' in e && e.kind !== 'event') {
    assert.fail(`[E7-FIX1] 'trigger' field on non-event edge: ${JSON.stringify(e)}`);
  }
}
// At least one edge of each declared kind must exist OR the kind must be explicitly justified;
// event/boundary in particular were the reason MASTER said "cài thật hoặc XOÁ khỏi từ vựng".
// K14-s3-FIX-1 (D153): boundary CHỈ được phát bởi scanLppBoundaryEdges (fromType='lpp-file').
// Khi LPP_ROOT thiếu (CI test job), boundary=0 là kết quả HỢP LỆ — chứng minh
// bằng unreadable[] chứa LPP_ROOT_MISSING. Ngoài trường hợp đó, boundary vẫn phải >0.
const kindCounts = {};
for (const e of a0.edges) kindCounts[e.kind] = (kindCounts[e.kind] || 0) + 1;
const LPP_MISSING = (a0.unreadable || []).some((u) => u.includes('LPP_ROOT_MISSING'));
for (const k of ['import', 'http', 'db', 'event', 'boundary']) {
  if (k === 'boundary' && LPP_MISSING) {
    assert.equal(kindCounts.boundary || 0, 0,
      `[E1-FIX-1] LPP_ROOT thiếu ⇒ boundary phải =0 (scanLppBoundaryEdges rỗng). Got ${kindCounts.boundary}`);
    continue;
  }
  assert.ok((kindCounts[k] || 0) > 0, `[E1] kind '${k}' has 0 edges — either populate OR remove from whitelist (D153)`);
}

// ============================================================
// [G1..G7] WHITELIST ĐÓNG for gates + coverage
// ============================================================
const GATE_STYLES = new Set(['helper', 'inline-nghi', 'none']);
// LOCK_VALUES defined above (FIX-2 whitelist 6 giá trị).
// FIX-3: GATE_KEYS + `inlineSignals`. FIX-4 (luật 8g): CLOSED set 5 call-site
// signals only — session/workspaceId trần bị gỡ (86% noise, sai chiều bằng chứng).
// K14-s3 (D153): +`publicPolicy` (trục chính sách rời trục locks) — CLOSED
// whitelist mở thành 9 khoá. Xoá quan hệ "tất cả gate phải có" vì middleware/
// server-action không có publicPolicy — chỉ áp CLOSED whitelist trên key hiện có.
const GATE_KEYS = new Set(['node', 'nodeType', 'file', 'locks', 'gateStyle', 'evidence', 'matchers', 'inlineSignals', 'publicPolicy']);
// K14-s3 (D153): +2 tín hiệu — `secret-header-check` (env-based secret compare)
// và `page-redirect-gate` (page/layout only · redirect+session). Whitelist đóng
// nới 5 → 7; guard vẫn bắt tên lạ (MUT ⑧ trong s3 chứng minh).
const INLINE_SIGNAL_NAMES = new Set([
  'getSession', 'getEffectiveRole', 'CRON_TOKEN', 'authorization', 'x-api-key',
  'secret-header-check', 'page-redirect-gate',
]);

// FIX-3 ÂM: parse HELPER_LOCKS from scanner source so the "locks must derive
// from a helper on this gate" assertion has a source-of-truth table to check
// against. Any drift between HELPER_LOCKS in scanner vs this parse would fail
// the ÂM sub-assertion — which is fine, it forces the mirror to be honest.
const HELPER_LOCKS_LOCAL = (() => {
  const src = readFileSync(SCRIPT, 'utf8');
  const blockMatch = /const HELPER_LOCKS\s*=\s*\{([\s\S]*?)\n\};/.exec(src);
  if (!blockMatch) throw new Error('cannot parse HELPER_LOCKS from scanner');
  const out = {};
  const lineRe = /^\s*([A-Za-z_][\w]*)\s*:\s*\[([^\]]*)\]\s*,/gm;
  let m;
  while ((m = lineRe.exec(blockMatch[1])) !== null) {
    const name = m[1];
    const inner = m[2].trim();
    const locks = inner ? [...inner.matchAll(/'([^']+)'/g)].map((x) => x[1]) : [];
    out[name] = locks;
  }
  return out;
})();

for (const g of a0.gates) {
  for (const k of Object.keys(g)) {
    assert.ok(GATE_KEYS.has(k), `[G1] gate has stray key '${k}': ${JSON.stringify(g)}`);
  }
  assert.ok(GATE_STYLES.has(g.gateStyle), `[G1] gate.gateStyle '${g.gateStyle}' not in whitelist`);
  assert.ok(Array.isArray(g.locks), `[G2] gate.locks must be array`);
  for (const l of g.locks) assert.ok(LOCK_VALUES.has(l), `[G2] gate.lock '${l}' not in whitelist`);
  assert.ok(Array.isArray(g.evidence), `[G4/G5] gate.evidence must be array`);
  if (g.gateStyle === 'none') {
    assert.equal(g.evidence.length, 0, `[G5] gate.gateStyle=none must have empty evidence`);
    assert.equal(g.locks.length, 0, `[G5] gate.gateStyle=none must have empty locks`);
  }
  if (g.gateStyle === 'helper' || g.gateStyle === 'inline-nghi') {
    assert.ok(g.evidence.length > 0, `[G4] gate.gateStyle=${g.gateStyle} must have evidence`);
  }
  if (g.nodeType === 'middleware') {
    assert.ok(Array.isArray(g.matchers), `[G6] middleware gate must carry matchers array`);
  }
  // FIX-3: inlineSignals must exist on every gate (array) and each item shape is {signal, line}.
  assert.ok(Array.isArray(g.inlineSignals), `[G-FIX3] gate.inlineSignals must be array (present on every gate)`);
  for (const s of g.inlineSignals) {
    assert.ok(typeof s === 'object' && s !== null, `[G-FIX3] inlineSignal must be object: ${JSON.stringify(s)}`);
    assert.ok(INLINE_SIGNAL_NAMES.has(s.signal), `[G-FIX3] inlineSignal.signal '${s.signal}' not in CLOSED whitelist`);
    assert.equal(typeof s.line, 'number', `[G-FIX3] inlineSignal.line must be number`);
    assert.ok(s.line >= 1, `[G-FIX3] inlineSignal.line must be 1-indexed positive`);
  }
}

// FIX-3 DƯƠNG neo: /api/analytics-hub/export was the case that surfaced this
// pattern. It calls getSession + getEffectiveRole INLINE alongside a helper
// (resolveEffectiveWorkspaceId) — precedence used to drop that evidence. If
// this DƯƠNG assertion goes RED, someone re-introduced "skip inline when
// helper matched" (mutation ⑫ neo).
const exportGate = a0.gates.find((g) => g.node === '/api/analytics-hub/export' && g.nodeType === 'api');
assert.ok(exportGate, `[G-FIX3-DƯƠNG] /api/analytics-hub/export gate must exist`);
assert.ok(exportGate.inlineSignals.some((s) => s.signal === 'getSession'),
  `[G-FIX3-DƯƠNG] /api/analytics-hub/export must record 'getSession' in inlineSignals (ca gốc — precedence bị nuốt)`);
// This gate is gateStyle='helper' AND has non-empty inlineSignals — the whole
// point of FIX-3: helper does NOT preempt inline recording.
assert.equal(exportGate.gateStyle, 'helper',
  `[G-FIX3-DƯƠNG] /api/analytics-hub/export must remain gateStyle=helper (FIX-3 does not change label)`);
assert.ok(exportGate.inlineSignals.length > 0,
  `[G-FIX3-DƯƠNG] helper gate must still record inlineSignals when present`);

// FIX-3 ÂM: 0 gate may carry a lock that isn't produced by any helper it lists.
// This blocks any future "let inline signals promote to locks" regression —
// D152d says máy ghi, chủ cửa phán, không tự thăng cấp.
for (const g of a0.gates) {
  if (g.gateStyle !== 'helper' && g.locks.length > 0) {
    assert.fail(`[G-FIX3-ÂM] non-helper gate ${g.node} has non-empty locks ${JSON.stringify(g.locks)} — inline signals must NOT promote to locks`);
  }
  if (g.gateStyle === 'helper') {
    // Every lock present must be derivable from at least one helper found on this gate
    const helpersHere = g.evidence.filter((e) => e.startsWith('helper:')).map((e) => e.split('@')[0].replace('helper:', ''));
    const derivableLocks = new Set();
    for (const h of helpersHere) for (const l of (HELPER_LOCKS_LOCAL[h] || [])) derivableLocks.add(l);
    for (const l of g.locks) {
      assert.ok(derivableLocks.has(l),
        `[G-FIX3-ÂM] gate ${g.node} has lock '${l}' not derivable from its helpers ${JSON.stringify(helpersHere)} (inline promotion detected?)`);
    }
  }
}
// G3: coverage — every api route + every page.tsx + every layout.tsx + middleware appears as a gate
const gatedApi = new Set(a0.gates.filter((g) => g.nodeType === 'api').map((g) => g.node));
const knownApi = new Set(a0.apiRoutes.map((r) => r.path));
for (const p of knownApi) assert.ok(gatedApi.has(p), `[G3] api ${p} missing from gates`);

const gatedPageFiles = new Set(a0.gates.filter((g) => g.nodeType === 'page').map((g) => g.file));
for (const p of a0.pages) assert.ok(gatedPageFiles.has(p.file), `[G3] page file ${p.file} missing from gates`);

const gatedMiddleware = a0.gates.filter((g) => g.nodeType === 'middleware');
assert.ok(gatedMiddleware.length === 1, `[G3] exactly one middleware gate expected, got ${gatedMiddleware.length}`);

// G7: sanity — helper→locks mapping is consistent per FIX-2 anchor.
//   Any authenticating helper ⇒ 'authn' present
//   Any role-tier helper     ⇒ 'role' present
//   Any ws-scope helper      ⇒ 'ws' present
//   requireFounderPower       ⇒ 'ent' present (FounderPowerGrant entitlement)
//   resolveLppToken           ⇒ 'ws' present (membership-by-token check — mutation ⑩ neo)
const AUTHN_HELPERS = new Set(['requireSession', 'requireRole', 'checkApiRole', 'requireFounderPower', 'resolveLppToken']);
const ROLE_HELPERS = new Set(['requireRole', 'checkApiRole', 'requireFounderPower']);
const WS_HELPERS = new Set(['resolveEffectiveWorkspaceId', 'withWorkspaceScope', 'scopeWorkspaceId', 'resolveLppToken']);
for (const g of a0.gates.filter((x) => x.gateStyle === 'helper')) {
  const helpersHere = g.evidence.filter((e) => e.startsWith('helper:')).map((e) => e.split('@')[0].replace('helper:', ''));
  if (helpersHere.some((h) => AUTHN_HELPERS.has(h))) {
    assert.ok(g.locks.includes('authn'), `[G7-FIX2] gate ${g.node} calls authn-helper (${helpersHere}) but locks missing 'authn'`);
  }
  if (helpersHere.some((h) => ROLE_HELPERS.has(h))) {
    assert.ok(g.locks.includes('role'), `[G7] gate ${g.node} calls role-helper (${helpersHere}) but locks missing 'role'`);
  }
  if (helpersHere.some((h) => WS_HELPERS.has(h))) {
    assert.ok(g.locks.includes('ws'), `[G7] gate ${g.node} calls ws-helper (${helpersHere}) but locks missing 'ws'`);
  }
  if (helpersHere.includes('requireFounderPower')) {
    assert.ok(g.locks.includes('ent'), `[G7-FIX2] gate ${g.node} calls requireFounderPower but locks missing 'ent'`);
  }
}

// ============================================================
// [M1..M3] Mapping rule-id CLOSED enum + unmappedSources = 0
// ============================================================
const MAP_RULES = new Set([
  'R1_APP_PAGE_FILE', 'R2_APP_LAYOUT_FILE', 'R3_APP_CHILD_FILE',
  'R4_LIB_FILE', 'R5_COMPONENT_FILE', 'R6_MIDDLEWARE_FILE', 'R7_SCRIPT_FILE',
]);
for (const m of a0.mapping) {
  assert.ok(MAP_RULES.has(m.rule), `[M1] mapping.rule '${m.rule}' not in CLOSED enum (no fallback allowed): ${JSON.stringify(m)}`);
  assert.ok(typeof m.file === 'string' && m.file.length > 0, `[M1] mapping.file missing`);
  assert.ok(typeof m.node === 'string' && m.node.length > 0, `[M1] mapping.node missing`);
  assert.ok(typeof m.nodeType === 'string' && m.nodeType.length > 0, `[M1] mapping.nodeType missing`);
}
assert.equal(a0.unmappedSources.length, 0,
  `[M2] unmappedSources must be empty; got ${a0.unmappedSources.length}: ${JSON.stringify(a0.unmappedSources.slice(0, 5))}`);

// ============================================================
// [C1..C3] §8.2 MẪU SỐ ĐỘC LẬP — test walks itself, compares to counts.found
// ============================================================
function walkGuard(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    let st;
    try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) {
      if (name === 'node_modules' || name === '.next' || name === 'dist' || name === 'build') continue;
      walkGuard(p, out);
    } else {
      out.push(p);
    }
  }
  return out;
}
function walkScopeIndependently() {
  const scope = [];
  // src/app/** (except api/), only .ts/.tsx/.mjs/.mts
  for (const f of walkGuard(join(ROOT, 'src', 'app')).filter((f) => /\.(ts|tsx|mjs|mts)$/.test(f))) {
    const rel = toPosix(f.slice(ROOT.length + 1));
    if (rel.startsWith('src/app/api/')) continue;
    scope.push(rel);
  }
  for (const f of walkGuard(join(ROOT, 'src', 'lib')).filter((f) => /\.(ts|tsx|mjs|mts)$/.test(f))) {
    scope.push(toPosix(f.slice(ROOT.length + 1)));
  }
  for (const f of walkGuard(join(ROOT, 'src', 'components')).filter((f) => /\.(ts|tsx|mjs|mts)$/.test(f))) {
    scope.push(toPosix(f.slice(ROOT.length + 1)));
  }
  for (const f of walkGuard(join(ROOT, 'scripts')).filter((f) => /\.(mjs|ts|js)$/.test(f))) {
    scope.push(toPosix(f.slice(ROOT.length + 1)));
  }
  if (existsSync(join(ROOT, 'src', 'middleware.ts'))) scope.push('src/middleware.ts');
  return scope;
}
const guardWalk = walkScopeIndependently();
assert.equal(a0.counts.found, guardWalk.length,
  `[C2] MẪU SỐ ĐỘC LẬP: counts.found ${a0.counts.found} !== guard walk ${guardWalk.length} (glob narrowed = ĐỎ)`);
assert.equal(a0.counts.scanned, a0.counts.found, `[C1] scanned === found invariant`);
assert.equal(a0.counts.unreadable, a0.unreadable.length, `[C3] counts.unreadable === unreadable.length`);

// ============================================================
// [COV1] libs coverage — every lib in atlas.libs (ts/tsx-only, legacy) must
//   appear in mapping (which also covers .mjs/.mts, so mapping is a SUPERSET).
//   The invariant is: no lib is invisible/tàng hình. A lib with zero edges
//   still shows up via its mapping entry, so K14a-d workers can see it.
// ============================================================
const libsInMapping = new Set(a0.mapping.filter((m) => m.rule === 'R4_LIB_FILE').map((m) => m.file));
const libsInAtlas = new Set(a0.libs.map((l) => l.path));
for (const p of libsInAtlas) {
  assert.ok(libsInMapping.has(p), `[COV1] lib ${p} present in atlas.libs but missing from mapping`);
}
// Superset relationship: mapping ⊇ atlas.libs (because mapping covers .mjs/.mts too).
assert.ok(libsInMapping.size >= a0.libs.length,
  `[COV1] mapping libs count ${libsInMapping.size} must be ≥ atlas.libs ${a0.libs.length}`);
// And: an INDEPENDENT walk of src/lib/** (ts/tsx only) must match a0.libs count exactly.
const walkedLibsTsTsx = walkGuard(join(ROOT, 'src', 'lib')).filter((f) => /\.(ts|tsx)$/.test(f)).length;
assert.equal(walkedLibsTsTsx, a0.libs.length,
  `[COV1] independent walk of src/lib/** (ts/tsx) = ${walkedLibsTsTsx} !== atlas.libs = ${a0.libs.length}`);

// ============================================================
// [U1..U2] V5b — LPP_ROOT missing ⇒ unreadable populated, exit 0
// ============================================================
const nonExistentLpp = join(TMP, 'no-such-lpp-root');
assert.ok(!existsSync(nonExistentLpp));
const { res: rLpp, atlas: aLpp } = runAtlas({ env: { LPP_ROOT: nonExistentLpp }, label: 'no-lpp' });
assert.equal(rLpp.status, 0, `[U1] scanner must exit 0 even when LPP_ROOT missing; got ${rLpp.status}. stderr: ${rLpp.stderr}`);
assert.ok(aLpp, `[U1] atlas must be written when LPP_ROOT missing`);
assert.ok(
  aLpp.unreadable.some((u) => u.includes('LPP_ROOT_MISSING') || u.includes('no-such-lpp-root')),
  `[U1] unreadable[] must record LPP_ROOT_MISSING; got: ${JSON.stringify(aLpp.unreadable.slice(0, 5))}`,
);
assert.ok(aLpp.counts.unreadable > 0, `[U1] counts.unreadable > 0 required when LPP_ROOT missing`);
// U1-critical inverse: if the silent `return []` returned, unreadable would be 0 even
// though LPP was missing. This assertion catches E15/E17 regression (bệnh nuốt lỗi).
assert.notEqual(aLpp.counts.unreadable, 0, `[U1] regression: LPP_ROOT missing but unreadable=0 (silent swallow returned)`);

// ============================================================
// [MUT ①..④] SÀN đột biến (luật 8f) — mỗi đột biến chứng minh guard ĐỎ được
// PLUS đột biến do worker tự nghĩ (không nằm trong sàn) — per mệnh đề
// ============================================================
function runMutation(patchFn, label) {
  const orig = readFileSync(SCRIPT, 'utf8');
  const mutated = patchFn(orig);
  assert.notEqual(mutated, orig, `[MUT-${label}] mutation must actually change the script`);
  const mutFile = join(TMP, `atlas-mut-${label}.mjs`);
  writeFileSync(mutFile, mutated);
  const { res, atlas } = runAtlas({ scriptPath: mutFile, label });
  return { res, atlas };
}

// ① SÀN: bỏ một kind → assert guard whitelist catches it.
//   Emit a stray kind 'IMPORT_TYPO' where 'import' used to be (in one place),
//   run guard's kind-whitelist assertion against mutated atlas → must find hits.
const mut1 = runMutation(
  (src) => src.replace(`kind: 'import',\n      };`, `kind: 'IMPORT_TYPO',\n      };`),
  'kind-typo',
);
assert.equal(mut1.res.status, 0, `[MUT①] mutated scanner must run`);
assert.ok(mut1.atlas);
const strayKind = mut1.atlas.edges.filter((e) => !EDGE_KINDS.has(e.kind));
assert.ok(strayKind.length > 0,
  `[MUT①] mutation must produce out-of-whitelist kind (proves guard ĐỎ được for E1)`);

// ② SÀN: thêm key lạ vào edges emission → guard EDGE_KEYS catches it.
const mut2 = runMutation(
  (src) => src.replace(
    `edges.push({ from: r.path, fromType: 'api', to: r.path, toType: 'api', kind: 'event', trigger });`,
    `edges.push({ from: r.path, fromType: 'api', to: r.path, toType: 'api', kind: 'event', trigger, gap: 'INJECTED' });`,
  ),
  'stray-key',
);
assert.equal(mut2.res.status, 0);
assert.ok(mut2.atlas);
const strayKeys = mut2.atlas.edges.filter((e) => Object.keys(e).some((k) => !EDGE_KEYS.has(k)));
assert.ok(strayKeys.length > 0,
  `[MUT②] stray key must appear in edges (proves guard ĐỎ được for E2)`);

// ③ SÀN: thu hẹp glob làm counts.found co lại → MẪU SỐ ĐỘC LẬP walk catches.
const mut3 = runMutation(
  (src) => src.replace(
    `for (const f of walk(libDir).filter((f) => /\\.(ts|tsx|mjs|mts)$/.test(f))) {\n    scope.push(toPosix(relative(ROOT, f)));\n  }`,
    `for (const f of walk(libDir).filter((f) => /\\.(ts|tsx|mjs|mts)$/.test(f) && !f.includes('team'))) {\n    scope.push(toPosix(relative(ROOT, f)));\n  }`,
  ),
  'narrow-glob',
);
assert.equal(mut3.res.status, 0);
assert.ok(mut3.atlas);
assert.ok(mut3.atlas.counts.found < guardWalk.length,
  `[MUT③] narrowing glob must shrink counts.found (${mut3.atlas.counts.found} vs guard walk ${guardWalk.length}) — proves C2 assertion ĐỎ được`);

// ④ SÀN: thêm rule fallback → guard M1 catches unknown rule OR M2 catches unmapped.
//   We remove R4 (lib rule) entirely, forcing libs into unmappedSources.
const mut4 = runMutation(
  (src) => src.replace(
    `if (relPosix.startsWith('src/lib/')) {\n    return { rule: 'R4_LIB_FILE', node: relPosix, nodeType: 'lib' };\n  }`,
    `// [mut4] R4 lib rule removed`,
  ),
  'no-r4',
);
assert.equal(mut4.res.status, 0);
assert.ok(mut4.atlas);
assert.ok(mut4.atlas.unmappedSources.length > 0,
  `[MUT④] removing R4 rule must push libs into unmappedSources (proves M2 assertion ĐỎ được)`);

// ⑤ WORKER tự sinh: bỏ event từ kindCounts assertion, e.g. remove all event edges
//   → guard E1's "each declared kind must have ≥1 edge" catches.
const mut5 = runMutation(
  (src) => src.replace(
    `edges.push({ from: r.path, fromType: 'api', to: r.path, toType: 'api', kind: 'event', trigger });`,
    `// [mut5] event edge emission suppressed`,
  ),
  'no-event',
);
assert.equal(mut5.res.status, 0);
assert.ok(mut5.atlas);
const mut5EventCount = mut5.atlas.edges.filter((e) => e.kind === 'event').length;
assert.equal(mut5EventCount, 0,
  `[MUT⑤] suppressing event emission must zero out event edges (proves E1-kind-cardinality guard ĐỎ được: prompt yêu cầu 'cài thật hoặc XOÁ khỏi từ vựng')`);

// ⑥ WORKER tự sinh: helper→locks lệch (mệnh đề G7)
//   Change HELPER_LOCKS so requireRole drops 'role'. Guard G7 catches.
const mut6 = runMutation(
  (src) => src.replace(
    `requireRole: ['authn', 'role'],`,
    `requireRole: ['authn'],`,
  ),
  'helper-locks-drift',
);
assert.equal(mut6.res.status, 0);
assert.ok(mut6.atlas);
// Look for a helper gate that calls requireRole but now has no 'role' lock
const mut6Broken = mut6.atlas.gates.filter((g) =>
  g.gateStyle === 'helper' &&
  g.evidence.some((e) => e.startsWith('helper:requireRole@')) &&
  !g.locks.includes('role')
);
assert.ok(mut6Broken.length > 0,
  `[MUT⑥] locks-drift mutation must produce helper gates missing 'role' lock (proves G7 ĐỎ được)`);

// ⑦ WORKER tự sinh: signature nuốt lỗi tái phát (mệnh đề U1)
//   Roll back scanLpp fix — reintroduce silent `return []` for missing LPP_ROOT.
const mut7 = runMutation(
  (src) => src.replace(
    `if (!existsSync(dir)) {\n    // K14-s1 V5b#2 (D153): silent \`return []\` here hid the fact the scanner never\n    // looked. Now surfaces via unreadable[] so counts.unreadable > 0 signals it.\n    noteUnreadable(dir, 'LPP_ROOT_MISSING');\n    return { files: [], bg: 0, libs: 0, parsers: 0 };\n  }`,
    `if (!existsSync(dir)) return { files: [], bg: 0, libs: 0, parsers: 0 };`,
  ),
  'silent-lpp-swallow',
);
assert.equal(mut7.res.status, 0);
assert.ok(mut7.atlas);
// Re-run mut7 with LPP_ROOT missing
const outMut7Missing = join(TMP, 'atlas-mut7-missing.json');
const rMut7Missing = spawnSync(process.execPath, [join(TMP, 'atlas-mut-silent-lpp-swallow.mjs'), '--allow-missing'], {
  env: { ...process.env, PANDORA_ATLAS_OUT: outMut7Missing, LPP_ROOT: nonExistentLpp },
  cwd: ROOT,
  encoding: 'utf8',
});
const aMut7Missing = existsSync(outMut7Missing) ? JSON.parse(readFileSync(outMut7Missing, 'utf8')) : null;
assert.ok(aMut7Missing, `[MUT⑦] silent-swallow mutation still produces atlas`);
const lppMarkerPresent = aMut7Missing.unreadable.some((u) => u.includes('LPP_ROOT_MISSING'));
assert.equal(lppMarkerPresent, false,
  `[MUT⑦] silent-swallow regression must NOT emit LPP_ROOT_MISSING marker (this is the exact E15/E17 leak V5b#2 vá; guard U1 flips ĐỎ)`);

// ============================================================
// [ÂM · FIX-2] 0 helper in HELPER_LOCKS may carry an EMPTY locks array.
//   Read the scanner source; every entry inside HELPER_LOCKS = { ... } must
//   include at least one lock. An entry with `: [],` proves that name is not
//   actually a helper gate — it should be REMOVED from the list, not padded.
// ============================================================
const scannerSrc = readFileSync(SCRIPT, 'utf8');
const helperLocksMatch = /const HELPER_LOCKS\s*=\s*\{([\s\S]*?)\n\};/.exec(scannerSrc);
assert.ok(helperLocksMatch, `[ÂM-FIX2] cannot locate HELPER_LOCKS block in scanner`);
const helperLocksBlock = helperLocksMatch[1];
// Reject any bare `: [],` — comments allowed, but no entry with empty locks.
const emptyLocksHits = [...helperLocksBlock.matchAll(/^\s*([A-Za-z_][\w]*)\s*:\s*\[\s*\]\s*,/gm)];
assert.equal(emptyLocksHits.length, 0,
  `[ÂM-FIX2] HELPER_LOCKS has ${emptyLocksHits.length} entries with EMPTY locks: ${emptyLocksHits.map((m) => m[1]).join(', ')}. Every helper must enforce ≥1 lock; otherwise REMOVE from list (§2.3 authn added FIX-2 covers requireSession).`);

// ============================================================
// [MUT ⑧ ⑨] FIX-1 V2 — event.trigger 2 chiều đột biến
//   MASTER prescribed sàn 2 mutations bắt buộc: trigger:'other' ⇒ ĐỎ · bỏ trigger ⇒ ĐỎ
// ============================================================
// ⑧ trigger giá trị lạ 'other' → whitelist EVENT_TRIGGERS bắt
const mut8 = runMutation(
  (src) => src.replace(
    `const trigger = isCron ? 'cron' : (isWebhook ? 'webhook' : 'sse');`,
    `const trigger = 'other'; // [mut8] stray trigger value`,
  ),
  'trigger-other',
);
assert.equal(mut8.res.status, 0);
assert.ok(mut8.atlas);
const badTriggers = mut8.atlas.edges.filter((e) => e.kind === 'event' && !EVENT_TRIGGERS.has(e.trigger));
assert.ok(badTriggers.length > 0,
  `[MUT⑧] stray trigger value 'other' must appear (proves E7-FIX1 whitelist ĐỎ được)`);

// ⑨ bỏ trigger khỏi event edge → whitelist "event must carry trigger" bắt
const mut9 = runMutation(
  (src) => src.replace(
    `edges.push({ from: r.path, fromType: 'api', to: r.path, toType: 'api', kind: 'event', trigger });`,
    `edges.push({ from: r.path, fromType: 'api', to: r.path, toType: 'api', kind: 'event' }); // [mut9] trigger dropped`,
  ),
  'no-trigger',
);
assert.equal(mut9.res.status, 0);
assert.ok(mut9.atlas);
const noTrigger = mut9.atlas.edges.filter((e) => e.kind === 'event' && !('trigger' in e));
assert.ok(noTrigger.length > 0,
  `[MUT⑨] event edges without 'trigger' field must appear (proves E7-FIX1 ĐỎ được)`);

// ============================================================
// [MUT ⑩ ⑪] FIX-2 — locks whitelist + neo assertion for resolveLppToken
//   MASTER prescribed 2 mutations bắt buộc.
// ============================================================
// ⑩ Gán `resolveLppToken: ['role']` trở lại (FIX-1 sai) → guard G7 neo
//   "resolveLppToken calls membership-by-token ⇒ locks phải mang 'ws'" bắt.
const mut10 = runMutation(
  (src) => src.replace(
    /resolveLppToken:\s*\['authn',\s*'ws'\],/,
    `resolveLppToken: ['role'],`,
  ),
  'resolvelpp-role-back',
);
assert.equal(mut10.res.status, 0);
assert.ok(mut10.atlas);
// After mutation, gates that call resolveLppToken have locks ['role'] (no 'ws').
// The G7 assertion for resolveLppToken → 'ws' would fail on baseline guard.
// Prove it by walking the mutated atlas and finding the shape guard would catch.
const brokenLppGates = mut10.atlas.gates.filter((g) =>
  g.gateStyle === 'helper' &&
  g.evidence.some((e) => e.startsWith('helper:resolveLppToken@')) &&
  !g.locks.includes('ws'),
);
assert.ok(brokenLppGates.length > 0,
  `[MUT⑩] regressing resolveLppToken to ['role'] must produce gates calling it without 'ws' (proves G7 neo assertion ĐỎ được — membership-by-token helpers MUST carry 'ws')`);

// ⑪ Thêm khoá thứ 7 (giá trị lạ) vào một helper → whitelist LOCK_VALUES bắt.
const mut11 = runMutation(
  (src) => src.replace(
    /requireSession:\s*\['authn'\],/,
    `requireSession: ['authn', 'super-power'],`,
  ),
  'seventh-lock',
);
assert.equal(mut11.res.status, 0);
assert.ok(mut11.atlas);
const strayLocks = [];
for (const g of mut11.atlas.gates) {
  for (const l of g.locks) if (!LOCK_VALUES.has(l)) strayLocks.push(l);
}
assert.ok(strayLocks.length > 0,
  `[MUT⑪] injecting a 7th lock value must produce out-of-whitelist locks (proves G2 whitelist ĐỎ được)`);

// ============================================================
// [MUT ⑫ ⑬] FIX-3 — precedence-drops-evidence + inline-signal-promotion
//   MASTER prescribed 2 mutations bắt buộc.
// ============================================================
// ⑫ Khôi phục precedence "đã là helper thì bỏ qua quét inline"
//   → /api/analytics-hub/export sẽ mất inlineSignals (getSession) → DƯƠNG neo ĐỎ.
// K14-s3 (D153): mutation SURGERY-nhỏ — prepend early-return trước `bodyReqCache` init,
// khiến mọi gate có helper trả về inlineSignals rỗng. Câu văn Pass 2 giờ dài hơn (s3
// bơm requiresBody/applyToNodeTypes), nên anchor cũ dài không match; anchor mới ngắn.
const mut12 = runMutation(
  (src) => src.replace(
    `  const inlineSignals = [];\n  const bodyReqCache = new Map();`,
    `  const inlineSignals = [];\n  const bodyReqCache = new Map(); // [mut12] regressed: skip inline scan when helper already matched\n  if (foundHelpers.size > 0) return { gateStyle: 'helper', locks: [...new Set(Object.keys(HELPER_LOCKS).filter((n)=>foundHelpers.has(n)).flatMap((n)=>HELPER_LOCKS[n]))].sort(), evidence: [...foundHelpers.entries()].map(([n,l])=>\`helper:\${n}@\${l}\`), inlineSignals: [] };`,
  ),
  'precedence-drops-inline',
);
assert.equal(mut12.res.status, 0);
assert.ok(mut12.atlas);
const mut12Export = mut12.atlas.gates.find((g) => g.node === '/api/analytics-hub/export' && g.nodeType === 'api');
assert.ok(mut12Export, `[MUT⑫] /api/analytics-hub/export must exist even after mutation`);
assert.equal(mut12Export.inlineSignals.length, 0,
  `[MUT⑫] restoring precedence must strip inlineSignals from helper gates (proves G-FIX3-DƯƠNG ĐỎ được: /export loses getSession)`);

// ⑬ Cho một inlineSignal đẩy thẳng vào locks → ÂM chống-rò bắt.
//   FIX-4: target string cập nhật (bỏ legacyInlineHits — chỉ còn inlineSignals).
const mut13 = runMutation(
  (src) => src.replace(
    `  } else if (inlineSignals.length > 0) {\n    gateStyle = 'inline-nghi';\n    locks = [];\n    evidence = inlineSignals.map((s) => \`inline:\${s.signal}@\${s.line}\`);\n  }`,
    `  } else if (inlineSignals.length > 0) {\n    gateStyle = 'inline-nghi';\n    locks = ['authn']; // [mut13] inline promoted to lock (forbidden — D152d)\n    evidence = inlineSignals.map((s) => \`inline:\${s.signal}@\${s.line}\`);\n  }`,
  ),
  'inline-promotes-to-lock',
);
assert.equal(mut13.res.status, 0);
assert.ok(mut13.atlas);
const promoted = mut13.atlas.gates.filter((g) => g.gateStyle === 'inline-nghi' && g.locks.length > 0);
assert.ok(promoted.length > 0,
  `[MUT⑬] inline-signal promoted to lock must produce non-helper gates with locks (proves G-FIX3-ÂM ĐỎ được)`);

// ============================================================
// [FIX-4 ÂM · MUT ⑭ ⑮] một hằng tín hiệu · coverage ≤ 60% neo
// ============================================================
// FIX-4 ÂM · grep scanner: 0 hằng tín hiệu thứ hai (LEGACY constant removed).
// Presence of GATE_STYLE_LEGACY_KEYS or any *_LEGACY_KEYS ⇒ ĐỎ.
assert.ok(!/GATE_STYLE_LEGACY_KEYS|_LEGACY_KEYS/.test(scannerSrc),
  `[FIX4-ÂM] second signal constant leaked back into scanner — luật 8g nói "một hằng, một nghĩa"`);

// FIX-4 ⑮ neo: inlineSignals coverage across API gates must be ≤ 60%.
// Wide coverage = noise, not signal (MASTER's rationale: `workspaceId` present
// in 86% of API routes — its presence is not evidence of gate). Api-only metric
// matches MASTER's 86% measurement context (pages/layouts have far fewer inline
// signals so they dilute the ratio when included).
const apiGatesForCov = a0.gates.filter((g) => g.nodeType === 'api');
const apiWithInlineTotal = apiGatesForCov.filter((g) => g.inlineSignals.length > 0).length;
const coverageRatio = apiWithInlineTotal / apiGatesForCov.length;
assert.ok(coverageRatio <= 0.60,
  `[FIX4-⑮-neo] api inlineSignals coverage ${(coverageRatio*100).toFixed(1)}% > 60% — signal set too wide (noise), ratio proof: ${apiWithInlineTotal}/${apiGatesForCov.length}`);

// ⑭ Dựng lại hằng tín hiệu thứ hai → ÂM ĐỎ.
const mut14 = runMutation(
  (src) => src.replace(
    `const INLINE_SIGNAL_KEYS = new Set(INLINE_SIGNAL_PATTERNS.map((p) => p.key));`,
    `const INLINE_SIGNAL_KEYS = new Set(INLINE_SIGNAL_PATTERNS.map((p) => p.key));\nconst GATE_STYLE_LEGACY_KEYS = new Set(['session']); // [mut14] resurrected second constant`,
  ),
  'second-constant-back',
);
assert.equal(mut14.res.status, 0, `[MUT⑭] mutated scanner still runs even with orphan constant`);
// Read mutated source and confirm the second constant exists — proves guard ÂM ĐỎ.
const mut14Src = readFileSync(join(TMP, 'atlas-mut-second-constant-back.mjs'), 'utf8');
assert.ok(/GATE_STYLE_LEGACY_KEYS/.test(mut14Src),
  `[MUT⑭] second constant must appear in mutated source (proves FIX4-ÂM grep ĐỎ được)`);

// ⑮ Thêm `workspaceId` trần vào tập tín hiệu → coverage phình > 60% → ĐỎ.
const mut15 = runMutation(
  (src) => src.replace(
    `  { key: 'x-api-key', re: /['"\`]x-api-key['"\`]/i },\n];`,
    `  { key: 'x-api-key', re: /['"\`]x-api-key['"\`]/i },\n  { key: 'workspaceId', re: /\\bworkspaceId\\b|\\bwsId\\b/ }, // [mut15] noise\n];`,
  ),
  'wsid-noise',
);
assert.equal(mut15.res.status, 0);
assert.ok(mut15.atlas);
const mut15Api = mut15.atlas.gates.filter((g) => g.nodeType === 'api');
const mut15Coverage = mut15Api.filter((g) => g.inlineSignals.length > 0).length / mut15Api.length;
assert.ok(mut15Coverage > 0.60,
  `[MUT⑮] adding workspaceId bare identifier must push api coverage > 60% (proves ⑮ neo ĐỎ được): got ${(mut15Coverage*100).toFixed(1)}%`);

// ============================================================
// [V4] NDJSON — one edge/gate per line, sits next to the main atlas JSON.
// The atlas writer above emits to tmp with PANDORA_ATLAS_OUT; NDJSON files
// share the same directory. Verify: files exist, line count matches, each
// line parses back to the same-shape object as its JSON array element.
// ============================================================
// NDJSON files sit in the same directory as the main atlas file (TMP for tests).
const edgesNd = join(TMP, 'atlas-edges.ndjson');
const gatesNd = join(TMP, 'atlas-gates.ndjson');
assert.ok(existsSync(edgesNd), `[V4] atlas-edges.ndjson missing next to main atlas`);
assert.ok(existsSync(gatesNd), `[V4] atlas-gates.ndjson missing next to main atlas`);
const edgeLines = readFileSync(edgesNd, 'utf8').split('\n').filter((l) => l.length > 0);
const gateLines = readFileSync(gatesNd, 'utf8').split('\n').filter((l) => l.length > 0);
assert.equal(edgeLines.length, a0.edges.length,
  `[V4] NDJSON edge lines (${edgeLines.length}) !== JSON edges count (${a0.edges.length})`);
assert.equal(gateLines.length, a0.gates.length,
  `[V4] NDJSON gate lines (${gateLines.length}) !== JSON gates count (${a0.gates.length})`);
for (const l of edgeLines.slice(0, 5)) {
  const e = JSON.parse(l);
  assert.ok(EDGE_KINDS.has(e.kind), `[V4] NDJSON edge line has invalid kind`);
}
for (const l of gateLines.slice(0, 5)) {
  const g = JSON.parse(l);
  assert.ok(GATE_STYLES.has(g.gateStyle), `[V4] NDJSON gate line has invalid gateStyle`);
}

console.log('OK: K14-s1 scanner — schema whitelist ĐÓNG · mẫu số ĐỘC LẬP · mapping · độ phủ · V5b · V4 NDJSON · FIX-1 event.trigger · FIX-2 authn/ÂM · FIX-3 inlineSignals · FIX-4 một-hằng · 15 đột biến (sàn 4 + 3 mệnh-đề + 2 FIX-1 + 2 FIX-2 + 2 FIX-3 + 2 FIX-4).');
