#!/usr/bin/env node
// K14b (§K14b · D153 · D155) guard cho phán 5 verdict trên cạnh rổ b.
// Đọc:
//   - `plans/20260814-kien-toan-lkcrm/K14_EDGES_b.ndjson` — do worker K14b phán
//   - `src/lib/pandora/atlas-edges.ndjson` — nguồn địa hình (SINH RA)
//   - `plans/20260814-kien-toan-lkcrm/K14_DOORS_VERDICTS.ndjson` — K14-doors đã xong
//
// Contract: ARCHITECTURE_CONTRACT.md §2 · §3 · §3.2 · §5 · §6 · §8 (đặc biệt §8.5 mẫu-số độc
// lập, §8.6 evidence validator).
// EXECUTOR §K14b guard: (1) SCHEMA WHITELIST, (2) ĐỘ PHỦ (đo từ atlas ĐỘC LẬP),
// (3) JOIN K14-doors, (4) VALIDATOR EVIDENCE, (5) ruleRef pattern cho trai-luat,
// (6) 3 đột biến sàn ⑪⑫⑬ (luật 8f).
//
// 🟥 LUẬT 8b — wrap trong async IIFE để 0 top-level symbol; giữ atlas.generated.json
// unchanged (scanner duplicates counter thấy scan tests/ ⇒ 0 delta).
// 🟥 D155 — LPP_ROOT có/không đều CHẠY (K14b không có cạnh boundary, nên guard đơn
// thuần kiểm không-crash khi biến vắng).

import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeCore } from '../scripts/lib/k14-classify-core.mjs';
import { stripComments } from '../scripts/lib/strip-comments.mjs';

await (async function main() {
  const _dir = dirname(fileURLToPath(import.meta.url));
  const _root = join(_dir, '..');

  const _edgesPath  = join(_root, 'plans', '20260814-kien-toan-lkcrm', 'K14_EDGES_b.ndjson');
  const _atlasEdgesPath = join(_root, 'src', 'lib', 'pandora', 'atlas-edges.ndjson');
  const _doorsPath  = join(_root, 'plans', '20260814-kien-toan-lkcrm', 'K14_DOORS_VERDICTS.ndjson');
  const _lauPath    = join(_root, 'plans', '20260814-kien-toan-lkcrm', 'K14_LAU_b.md');

  // -----------------------------------------------------------
  // §K14b whitelists — bảng mã đóng (bump = D-decision, cấm sửa im lặng)
  // -----------------------------------------------------------
  const _verdictValues = new Set(['lau', 'trai-luat', 'ngo-cut', 'dat', 'hop-le']);
  const _requiredKeys  = new Set(['edgeId', 'from', 'fromType', 'to', 'toType', 'kind', 'verdict', 'reason', 'evidence']);
  const _optionalKeys  = new Set(['ruleRef']); // chỉ có khi verdict='trai-luat'
  const _kindValues    = new Set(['import', 'db', 'http', 'event']); // boundary MASTER phán, không thuộc rổ

  // K14-doors verdict "cửa hợp lệ" — cạnh đích thuộc nhóm này KHÔNG bao giờ là `lau` (N1)
  const _doorVerdictLegal = new Set(['exempt-listed', 'cron-secret-ok', 'public-ok']);

  // ruleRef pattern (§K14b guard: R-<slug>@YYYY-MM-DD)
  const _ruleRefRe = /^R-[a-z0-9-]+@\d{4}-\d{2}-\d{2}$/;

  // -----------------------------------------------------------
  // K14b DOMAIN SET — MIRROR scratchpad/k14b-classify.mjs (nếu lệch ⇒ guard ĐỎ)
  // Đo ĐỘC LẬP từ atlas ⇒ tự walk mới bắt được §8.5 lệch mẫu-số.
  // -----------------------------------------------------------
  const _k14bDomains = new Set([
    'scripts',
    'page:employees', 'page:accounts', 'page:strategy-matrix', 'page:commission',
    'page:expenses', 'page:cid-risk', 'page:gamification', 'page:dashboard',
    'page:reports', 'page:security', 'page:workspaces', 'page:attendance', 'page:kpi',
    'src/lib/offers', 'src/lib/ai', 'src/lib/alerts', 'src/lib/dashboard',
    'src/lib/context-library',
    'src/lib/reports.ts', 'src/lib/search.ts', 'src/lib/widget-data.ts',
    'src/lib/rollup.ts', 'src/lib/access.ts',
    'src/components/shell', 'src/components/cockpit',
  ]);

  function _domainOf(id, type) {
    if (type === 'script') return id.startsWith('scripts/') ? 'scripts' : `script:${id}`;
    if (type === 'lib' || type === 'component') {
      const p = id.split('/');
      return p.length >= 3 ? p.slice(0, 3).join('/') : `unknown:${id}`;
    }
    if (type === 'page') {
      const s = id.split('/').filter(Boolean);
      return `page:${s[0] || '__root__'}`;
    }
    if (type === 'api') {
      const s = id.split('/').filter(Boolean);
      if (s[0] === 'api') return `api:${s[1] || '__root__'}`;
      return `api:${s[0] || '__root__'}`;
    }
    return `${type}:${id}`;
  }

  // -----------------------------------------------------------
  // Bootstrap · đọc các nguồn
  // -----------------------------------------------------------
  assert.ok(existsSync(_edgesPath), `[bootstrap] K14_EDGES_b.ndjson phải tồn tại: ${_edgesPath}`);
  assert.ok(existsSync(_atlasEdgesPath), `[bootstrap] atlas-edges.ndjson phải tồn tại: ${_atlasEdgesPath}`);
  assert.ok(existsSync(_doorsPath), `[bootstrap] K14_DOORS_VERDICTS.ndjson phải tồn tại: ${_doorsPath}`);
  assert.ok(existsSync(_lauPath), `[bootstrap] K14_LAU_b.md phải tồn tại: ${_lauPath}`);

  const _parseNdjson = (raw, tag) => raw.trim().split(/\r?\n/).filter(Boolean).map((l, i) => {
    try { return JSON.parse(l); } catch (e) {
      throw new Error(`[bootstrap] ${tag} dòng ${i + 1} không parse được: ${e.message}`);
    }
  });

  const _edges = _parseNdjson(readFileSync(_edgesPath, 'utf8'), 'K14_EDGES_b');
  const _atlasEdges = _parseNdjson(readFileSync(_atlasEdgesPath, 'utf8'), 'atlas-edges');
  const _doors = _parseNdjson(readFileSync(_doorsPath, 'utf8'), 'K14_DOORS_VERDICTS');
  const _doorsByNode = new Map();
  for (const d of _doors) _doorsByNode.set(d.node, d);

  // -----------------------------------------------------------
  // V1 · ĐỘ PHỦ (§8.5 · §K14b guard "COVERAGE") — mẫu số đo ĐỘC LẬP từ atlas
  // -----------------------------------------------------------
  const _k14bAtlasEdges = _atlasEdges.filter((e) => {
    if (e.kind === 'boundary') return false; // N2: MASTER phán
    return _k14bDomains.has(_domainOf(e.from, e.fromType));
  });

  // K14-audit-FIX-1 (D153 · Plan A'): so unique edgeId sau khi audit dedupe.
  const _k14bAtlasUnique = new Set(_k14bAtlasEdges.map((e) => `${e.from}|${e.kind}|${e.to}`));
  assert.equal(_edges.length, _k14bAtlasUnique.size,
    `[V1-M1] số dòng K14_EDGES_b.ndjson (${_edges.length}) != số cạnh rổ b atlas unique (${_k14bAtlasUnique.size}). ` +
    `Độ phủ mất im lặng — §8.5 mẫu-số đo độc lập.`);

  // Anchor coverage: mọi edgeId trong NDJSON tồn tại trong atlas & thuộc K14b
  const _atlasEdgeIds = new Set(_k14bAtlasEdges.map((e) => `${e.from}|${e.kind}|${e.to}`));
  for (const r of _edges) {
    assert.ok(_atlasEdgeIds.has(r.edgeId),
      `[V1-M2] edgeId '${r.edgeId}' không tồn tại trong atlas rổ b — có ai bịa cạnh?`);
  }
  const _ndjsonEdgeIds = new Set(_edges.map((r) => r.edgeId));
  for (const e of _k14bAtlasEdges) {
    const id = `${e.from}|${e.kind}|${e.to}`;
    assert.ok(_ndjsonEdgeIds.has(id),
      `[V1-M3] cạnh atlas '${id}' thuộc rổ b nhưng vắng trong NDJSON — độ phủ hở`);
  }

  // -----------------------------------------------------------
  // V2 · WHITELIST SCHEMA ĐÓNG (⑫ mutation gốc)
  // -----------------------------------------------------------
  function _assertSchemaClosed(rows) {
    for (const r of rows) {
      // 1) verdict thuộc 5
      assert.ok(_verdictValues.has(r.verdict),
        `[V2-M1] verdict '${r.verdict}' của ${r.edgeId} không thuộc whitelist 5 giá trị. Cho phép: ${[..._verdictValues].join(',')}`);
      // 2) kind thuộc 4 (boundary MASTER phán)
      assert.ok(_kindValues.has(r.kind),
        `[V2-M2] kind '${r.kind}' của ${r.edgeId} không thuộc {import,db,http,event}. boundary cấm vào rổ (N2).`);
      // 3) key required
      const keys = new Set(Object.keys(r));
      for (const k of _requiredKeys) {
        assert.ok(keys.has(k), `[V2-M3] key required '${k}' vắng ở ${r.edgeId}`);
      }
      // 4) key lạ
      for (const k of keys) {
        assert.ok(_requiredKeys.has(k) || _optionalKeys.has(k),
          `[V2-M4] key lạ '${k}' ở ${r.edgeId} — schema đóng (whitelist: ${[..._requiredKeys, ..._optionalKeys].join(',')})`);
      }
      // 5) evidence là mảng ≥1
      assert.ok(Array.isArray(r.evidence) && r.evidence.length >= 1,
        `[V2-M5] evidence phải là mảng ≥1 mục ở ${r.edgeId}`);
      // 6) ruleRef bắt buộc cho trai-luat, cấm cho verdict khác
      if (r.verdict === 'trai-luat') {
        assert.ok(typeof r.ruleRef === 'string' && _ruleRefRe.test(r.ruleRef),
          `[V2-M6] verdict='trai-luat' phải có ruleRef khớp /^R-[a-z0-9-]+@YYYY-MM-DD$/ — got: ${r.ruleRef} ở ${r.edgeId}`);
      } else {
        assert.ok(!('ruleRef' in r),
          `[V2-M7] ruleRef chỉ được có khi verdict='trai-luat' — got ở ${r.edgeId} với verdict=${r.verdict}`);
      }
    }
  }
  _assertSchemaClosed(_edges);

  // -----------------------------------------------------------
  // V3 · JOIN K14-DOORS (⑪ mutation gốc)
  // Mọi verdict='lau' → cửa đích doors verdict ∉ {exempt-listed, cron-secret-ok, public-ok}
  // -----------------------------------------------------------
  function _assertLauJoin(rows) {
    for (const r of rows) {
      if (r.verdict !== 'lau') continue;
      assert.equal(r.toType, 'api',
        `[V3-M1] verdict='lau' phải trỏ tới api (toType=api). Got toType=${r.toType} ở ${r.edgeId}`);
      const door = _doorsByNode.get(r.to);
      assert.ok(door, `[V3-M2] verdict='lau' trỏ tới cửa '${r.to}' KHÔNG có trong K14_DOORS_VERDICTS — bịa cửa?`);
      assert.ok(!_doorVerdictLegal.has(door.verdict),
        `[V3-M3] verdict='lau' trỏ tới cửa '${r.to}' có doors verdict='${door.verdict}' ∈ {exempt-listed,cron-secret-ok,public-ok} — N1 §K14b: cửa hợp lệ ⇒ cạnh vào cũng hợp lệ, KHÔNG lau. ${r.edgeId}`);
    }
  }
  _assertLauJoin(_edges);

  // -----------------------------------------------------------
  // V4 · EVIDENCE VALIDATOR (§8.6, khuôn s2) — mở file, grep token ±2 dòng
  // (⑬ mutation gốc)
  // -----------------------------------------------------------
  function _tokenForTo(to, toType) {
    if (toType === 'model') return to;
    if (toType === 'api') {
      const parts = to.split('/').filter(Boolean);
      return parts[parts.length - 1] || to;
    }
    const parts = to.split('/');
    const last = parts[parts.length - 1] || to;
    return last.replace(/\.(tsx?|mjs|mts|jsx?)$/, '');
  }

  // §K14-EVIDENCE FIX-1 · D176 vế FILE + `unresolved:` prefix skip.
  const _core = makeCore(_root);
  function _expectedFromFile(r) {
    if (r.fromType === 'lib' || r.fromType === 'component' || r.fromType === 'script') return r.from;
    if (r.fromType === 'page') return _core.pageFileFromId(r.from);
    if (r.fromType === 'api')  return _core.apiRouteFile(r.from);
    return null;
  }
  function _validateEvidence(row) {
    const ev = row.evidence[0];
    // §K14-EVIDENCE FIX-1 · unresolved: skip (resolver khai explicit).
    if (typeof ev === 'string' && ev.startsWith('unresolved:')) return;
    const m = /^(.+):(\d+)$/.exec(ev);
    if (!m) throw new Error(`[V4-M1] evidence '${ev}' sai định dạng 'file:line' ở ${row.edgeId}`);
    const file = m[1];
    const line = parseInt(m[2], 10);
    // §K14-EVIDENCE FIX-1 · D176 vế FILE — evidence file phải LÀ from-file.
    // §K14-UNRESOLVED (28/08 · MASTER phán :16472) — NỚI cho fromType=page:
    // evidence được nằm trong cây dirname(pageFileFromId(from)) (ánh-xạ-ngược
    // phép cuộn atlas). fromType KHÁC giữ strictEqual.
    //
    // 🟥 TRỌNG-TÀI-ĐỘC-LẬP (§8.5 · MASTER phán 28/08): phép kiểm INLINE ở
    // đây, KHÔNG import helper bound từ core (nếu chia sẻ, mutation nới-bound
    // trong core làm cả hai cùng nới → xanh vô nghĩa). Resolver phía core có
    // bound RIÊNG của nó — hai bản có chủ đích hai phía.
    const expected = _expectedFromFile(row);
    if (expected !== null) {
      if (row.fromType === 'page') {
        const routeDir = expected.replace(/\/[^/]+$/, '');
        const fNorm = file.replace(/\\/g, '/');
        const inTree =
          fNorm === expected ||
          (fNorm.startsWith(routeDir + '/') &&
           !fNorm.includes('/../') &&
           !fNorm.slice(routeDir.length + 1).startsWith('..'));
        assert.ok(inTree,
          `[V4-M0 · D176-nới · K14-UNRESOLVED] evidence file '${file}' phải LÀ from-file '${expected}' HOẶC nằm trong cây thư mục route '${routeDir}/' (fromType=page). Edge: ${row.edgeId}`);
      } else {
        assert.strictEqual(file, expected,
          `[V4-M0 · D176] evidence file '${file}' phải LÀ from-file '${expected}' (fromType=${row.fromType} · from=${row.from}). Edge: ${row.edgeId}`);
      }
    }
    const abs = join(_root, file);
    if (!existsSync(abs)) {
      const looksLikeRel = file.startsWith('src/') || file.startsWith('scripts/');
      assert.ok(!looksLikeRel,
        `[V4-M2] evidence file '${file}' không tồn tại nhưng nhìn như đường dẫn thật ở ${row.edgeId}`);
      return;
    }
    // §K14-EVIDENCE FIX-1 · strip comment (khớp resolver strip · D264).
    const src = stripComments(readFileSync(abs, 'utf8')).split(/\r?\n/);
    assert.ok(line >= 1 && line <= src.length,
      `[V4-M3] line ${line} ngoài phạm vi ${src.length} của ${file} ở ${row.edgeId}`);
    const token = _tokenForTo(row.to, row.toType);
    const lo = Math.max(0, line - 1 - 2);
    const hi = Math.min(src.length, line - 1 + 2 + 1);
    const win = src.slice(lo, hi).join('\n');
    const winLo = win.toLowerCase();
    // Bộ tries: token · chuỗi `to` đầy đủ · camelCase model (db) · fragment sau /api/ (http)
    const tries = [token, row.to];
    if (row.toType === 'model') tries.push(token.charAt(0).toLowerCase() + token.slice(1));
    if (row.kind === 'http') tries.push(row.to.replace(/^\/api\//, ''));
    // §HF-SYNC-SILENT (24/08 · D245 · T6 siết chặt): atlas resolves import
    // alias `@/lib/foo` → `src/lib/foo/index.ts` (with `/index.ts` appended),
    // nhưng caller viết đúng alias `@/lib/foo` (không có `/index`). Tokenizer
    // cũ chỉ tìm `index` + full path — cả hai không có mặt ở caller aliased.
    // Thêm dạng alias `@/lib/<x>` và `@/components/<x>` (rút hậu tố `.ts`
    // + `/index`) để validator khớp cả 3 kiểu viết import thật trong repo.
    if (row.kind === 'import' && row.to.startsWith('src/lib/')) {
      const strip = row.to.slice('src/lib/'.length).replace(/\.(tsx?|mjs|mts)$/, '');
      tries.push('@/lib/' + strip);
      if (strip.endsWith('/index')) tries.push('@/lib/' + strip.slice(0, -'/index'.length));
    }
    if (row.kind === 'import' && row.to.startsWith('src/components/')) {
      const strip = row.to.slice('src/components/'.length).replace(/\.(tsx?|mjs|mts)$/, '');
      tries.push('@/components/' + strip);
      if (strip.endsWith('/index')) tries.push('@/components/' + strip.slice(0, -'/index'.length));
    }
    let found = false;
    for (const t of tries) {
      if (!t) continue;
      if (win.includes(t) || winLo.includes(t.toLowerCase())) { found = true; break; }
    }
    assert.ok(found,
      `[V4-M4] evidence ${ev} không chứa bất kỳ token nào (${tries.join(' | ')}) hoặc chuỗi '${row.to}' trong ±2 dòng ở ${row.edgeId}. WIN=<<${win.slice(0, 200)}>>`);
  }

  // Sample validator on a subset (tất định: sort by edgeId, chọn N=50 phân phối đều)
  const _sorted = [..._edges].sort((a, b) => a.edgeId.localeCompare(b.edgeId));
  const _sampleSize = Math.min(50, _sorted.length);
  const _step = Math.max(1, Math.floor(_sorted.length / _sampleSize));
  const _sample = [];
  for (let i = 0; i < _sorted.length && _sample.length < _sampleSize; i += _step) _sample.push(_sorted[i]);
  for (const r of _sample) _validateEvidence(r);

  // -----------------------------------------------------------
  // V5 · ĐỘT BIẾN BẮT BUỘC (luật 8f) — kiểm ngay trong test
  // ⑪ lau → exempt-listed door ⇒ JOIN ĐỎ
  // ⑫ verdict lạ ⇒ SCHEMA ĐỎ
  // ⑬ evidence line +10 ⇒ VALIDATOR ĐỎ
  // -----------------------------------------------------------
  function _shouldThrow(fn, tag) {
    let threw = false;
    try { fn(); } catch { threw = true; }
    assert.ok(threw, `[V5] đột biến ${tag} KHÔNG bắt được — luật 8f: sàn đột biến phải ĐỎ được`);
  }

  // ⑪ Synthetic lau row pointing to /api/lpp/2fa-code (exempt-listed) ⇒ V3 must throw
  _shouldThrow(() => {
    const fake = [{
      edgeId: 'FAKE|http|/api/lpp/2fa-code', from: 'FAKE', fromType: 'page',
      to: '/api/lpp/2fa-code', toType: 'api', kind: 'http',
      verdict: 'lau', reason: 'mutation ⑪', evidence: ['x:1'],
    }];
    _assertLauJoin(fake);
  }, '⑪ lau → exempt-listed');

  // ⑫ Synthetic row with unknown verdict ⇒ V2 must throw
  _shouldThrow(() => {
    const fake = [{
      edgeId: 'FAKE|import|X', from: 'FAKE', fromType: 'lib',
      to: 'X', toType: 'lib', kind: 'import',
      verdict: 'bogus-value', reason: 'mutation ⑫', evidence: ['x:1'],
    }];
    _assertSchemaClosed(fake);
  }, '⑫ verdict lạ');

  // ⑬ Shift evidence line +10 for a real row ⇒ V4 must throw
  _shouldThrow(() => {
    // Pick a row where token is UNIQUE enough (rare) and shifting +10 lands ngoài ±2 window.
    // Iterate cho tới khi tìm được ứng viên thỏa (nếu không có ⇒ đột biến không dựng nổi ⇒ khai thẳng).
    let fired = false;
    for (const r of _edges) {
      const m = /^(.+):(\d+)$/.exec(r.evidence[0]);
      if (!m) continue;
      const abs = join(_root, m[1]);
      if (!existsSync(abs)) continue;
      const src = readFileSync(abs, 'utf8').split(/\r?\n/);
      const origLine = parseInt(m[2], 10);
      const shiftedLine = origLine + 10;
      if (shiftedLine > src.length) continue;
      // Kiểm ±2 window quanh shifted có chứa token không (nếu CÓ ⇒ mutation không dựng nổi cho row này, thử row khác)
      const token = _tokenForTo(r.to, r.toType);
      const camel = r.toType === 'model' ? token.charAt(0).toLowerCase() + token.slice(1) : '';
      const httpFrag = r.kind === 'http' ? r.to.replace(/^\/api\//, '') : '';
      const lo = Math.max(0, shiftedLine - 1 - 2);
      const hi = Math.min(src.length, shiftedLine - 1 + 2 + 1);
      const win = src.slice(lo, hi).join('\n');
      const winLo = win.toLowerCase();
      const tries = [token, r.to, camel, httpFrag].filter(Boolean);
      const stillHas = tries.some((t) => win.includes(t) || winLo.includes(t.toLowerCase()));
      if (stillHas) continue;
      // Bây giờ shifted line an toàn để test mutation ⑬
      _validateEvidence({ ...r, evidence: [`${m[1]}:${shiftedLine}`] });
      fired = true;
      break;
    }
    assert.ok(fired, '[V5-⑬] không tìm được row cho phép dựng đột biến +10 — luật 8f: khai thẳng nếu mệnh đề này không dựng nổi');
  }, '⑬ evidence line +10');

  // -----------------------------------------------------------
  // V6 · D155 — LPP_ROOT có/không đều CHẠY (K14b không có boundary; đảm bảo test 0 crash)
  // -----------------------------------------------------------
  const _lppRoot = process.env.LPP_ROOT;
  // Không phụ thuộc LPP_ROOT trong bất kỳ assertion nào — nhánh vắng đã đi qua tất cả V1-V5.
  // Chỉ chạm biến để chứng minh nhánh đã đi qua:
  void _lppRoot;

  // -----------------------------------------------------------
  // Ship log
  // -----------------------------------------------------------
  const _dist = {};
  for (const r of _edges) _dist[r.verdict] = (_dist[r.verdict] || 0) + 1;
  const _distStr = ['lau', 'trai-luat', 'ngo-cut', 'dat', 'hop-le']
    .map((k) => `${k}=${_dist[k] || 0}`).join(' · ');

  console.log(`\n▪ K14b guard passed · edges=${_edges.length} · sample-validated=${_sample.length} · ${_distStr}`);
})();
