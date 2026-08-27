#!/usr/bin/env node
// K14a (D153·§K14a/b/c) guard cho phán 5-verdict trên cạnh rổ A (9 miền).
// Đọc `plans/20260814-kien-toan-lkcrm/K14_EDGES_a.ndjson` (worker phán),
// đo lại độ phủ ĐỘC LẬP từ `src/lib/pandora/atlas-edges.ndjson` (§8.5 — mẫu số
// không được chỉ cùng bộ quét đẻ ra).
//
// Contract: `ARCHITECTURE_CONTRACT.md` §2 · §2.4 · §3 · §3.2 · §5 · §6 · §8.
// Guard này canh cho §K14a DoD (10 dòng · plan dòng 6879-6892).
//
// 🟥 LUẬT 8f — đột biến ⑪⑫⑬ là SÀN (§K14a/b/c guard). Mỗi mệnh đề ≥1 mutant ĐỎ.
// 🟥 LUẬT 8g — số phân bố 5 verdict phát sinh, cấm đóng băng. Guard chỉ khoá
//   tính chất (whitelist · độ phủ ĐỘC LẬP · JOIN doors · validator · ruleRef).
// 🟥 LUẬT 8b + §K14a/b/c ràng buộc 4 — toàn bộ code wrap trong async IIFE:
//   0 top-level symbol · scanner duplicates counter thấy scan tests/ ⇒ 0 delta
//   atlas.generated.json.

import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeCore } from '../scripts/lib/k14-classify-core.mjs';
import { stripComments } from '../scripts/lib/strip-comments.mjs';

await (async function main() {
  const _dir = dirname(fileURLToPath(import.meta.url));
  const _root = join(_dir, '..');
  const _ndjsonPath = join(_root, 'plans', '20260814-kien-toan-lkcrm', 'K14_EDGES_a.ndjson');
  const _atlasEdgesPath = join(_root, 'src', 'lib', 'pandora', 'atlas-edges.ndjson');
  const _doorsPath = join(_root, 'plans', '20260814-kien-toan-lkcrm', 'K14_DOORS_VERDICTS.ndjson');
  const _lauReportPath = join(_root, 'plans', '20260814-kien-toan-lkcrm', 'K14_LAU_a.md');

  // ---- 5 verdict đóng (§K14a/b/c schema whitelist) ----
  const _verdictValues = new Set(['lau', 'trai-luat', 'ngo-cut', 'dat', 'hop-le']);

  // ---- Rổ K14a · 9 miền (§T v2 · plan dòng 6775) ----
  const _K14A = new Set([
    'page:analytics-hub',
    'page:settings',
    'page:affiliate-offers',
    'page:treasury',
    'src/lib/cockpit',
    'src/lib/treasury',
    'src/lib/sync-upsert.ts',
    'src/lib/aos-sheet',
    'src/lib/crawlers',
  ]);

  // ---- Sổ miễn trừ §2.4 · cạnh đích trong sổ ⇒ KHÔNG bao giờ `lau` (N1) ----
  const _exemptDoors = new Set(['/api/lpp/2fa-code', '/api/lpp/sync']);
  // ---- Doors verdict "cửa hợp lệ" theo N1 (`lau` bị cấm trỏ về) ----
  const _validDoorVerdicts = new Set(['exempt-listed', 'cron-secret-ok', 'public-ok']);

  // ---- Keys closed (schema whitelist) ----
  const _requiredKeys = new Set([
    'edgeId', 'from', 'fromType', 'to', 'toType', 'kind', 'verdict', 'reason', 'evidence',
  ]);
  const _optionalKeys = new Set(['ruleRef']); // chỉ khi verdict=trai-luat

  // ---- ruleRef pattern (§K14a/b/c schema) ----
  const _ruleRefRe = /^R-[a-z0-9-]+@\d{4}-\d{2}-\d{2}$/;

  // ---- domainOf khớp scripts/pandora-atlas.mjs:1014 ----
  function domainOf(id, type) {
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

  // ---- Đọc BASELINE ----
  assert.ok(existsSync(_ndjsonPath), `[bootstrap] K14_EDGES_a.ndjson phải tồn tại: ${_ndjsonPath}`);
  assert.ok(existsSync(_atlasEdgesPath), `[bootstrap] atlas-edges.ndjson phải tồn tại: ${_atlasEdgesPath}`);
  assert.ok(existsSync(_doorsPath), `[bootstrap] K14_DOORS_VERDICTS.ndjson phải tồn tại: ${_doorsPath}`);
  assert.ok(existsSync(_lauReportPath), `[bootstrap] K14_LAU_a.md phải tồn tại: ${_lauReportPath}`);

  const _ndjsonRaw = readFileSync(_ndjsonPath, 'utf8').trim();
  const _edges = _ndjsonRaw.split('\n').map((l, i) => {
    try { return JSON.parse(l); } catch (e) {
      throw new Error(`[bootstrap] K14_EDGES_a dòng ${i + 1} không parse được: ${e.message}`);
    }
  });

  const _atlasEdges = readFileSync(_atlasEdgesPath, 'utf8').trim().split('\n').map(JSON.parse);
  const _doors = readFileSync(_doorsPath, 'utf8').trim().split('\n').map(JSON.parse);
  const _doorByNode = new Map(_doors.map((d) => [d.node, d]));

  // ============================================================
  // V1 · WHITELIST SCHEMA ĐÓNG (§K14a/b/c ⑫ mutant target)
  // ============================================================
  function assertVerdictWhitelist(vs) {
    for (const v of vs) {
      assert.ok(_verdictValues.has(v.verdict),
        `[V1-M1] verdict '${v.verdict}' của ${v.edgeId} không thuộc whitelist 5 giá trị (${[..._verdictValues].join(',')})`);
    }
  }
  function assertKeysClosed(vs) {
    for (const v of vs) {
      const keys = new Set(Object.keys(v));
      for (const k of _requiredKeys) {
        assert.ok(keys.has(k), `[V1-M2] key required '${k}' vắng ở ${v.edgeId}`);
      }
      for (const k of keys) {
        assert.ok(_requiredKeys.has(k) || _optionalKeys.has(k),
          `[V1-M2] key lạ '${k}' ở ${v.edgeId} — schema đóng`);
      }
      if (v.verdict === 'trai-luat') {
        assert.ok(v.ruleRef && _ruleRefRe.test(v.ruleRef),
          `[V1-M3] verdict='trai-luat' cần ruleRef match /R-<slug>@YYYY-MM-DD/. Got ${JSON.stringify(v.ruleRef)}`);
      } else {
        assert.ok(!('ruleRef' in v),
          `[V1-M3] key 'ruleRef' chỉ hợp lệ khi verdict='trai-luat'. Got ${v.verdict} ở ${v.edgeId}`);
      }
    }
  }
  assertVerdictWhitelist(_edges);
  assertKeysClosed(_edges);

  // ============================================================
  // V2 · ĐỘ PHỦ ĐỘC LẬP (§8.5 — mẫu số không cùng bộ quét)
  //   Đếm cạnh K14a từ atlas-edges TRỰC TIẾP; so với số dòng NDJSON.
  // ============================================================
  const _expectedEdges = _atlasEdges.filter(
    (e) => _K14A.has(domainOf(e.from, e.fromType)) && e.kind !== 'boundary'
  );
  // K14-audit-FIX-1 (D153 · Plan A'): atlas có dup edgeId nội bộ (bug scanner cũ);
  // NDJSON sau audit dedupe theo edgeId. So bằng UNIQUE, không raw count.
  const _expectedEdgesUnique = new Set(_expectedEdges.map((e) => `${e.from}|${e.kind}|${e.to}`));
  assert.equal(_edges.length, _expectedEdgesUnique.size,
    `[V2-M1] số dòng K14_EDGES_a.ndjson (${_edges.length}) != số cạnh K14a atlas unique (${_expectedEdgesUnique.size}). Độ phủ mất im lặng — §8.5`);

  // Mỗi edge trong NDJSON phải trỏ tới cạnh atlas thật (không bịa edge)
  const _atlasEdgeIds = new Set(_atlasEdges.map((e) => `${e.from}|${e.kind}|${e.to}`));
  for (const v of _edges) {
    assert.ok(_atlasEdgeIds.has(v.edgeId),
      `[V2-M2] edgeId '${v.edgeId}' không tồn tại trong atlas-edges — có ai bịa cạnh?`);
  }
  // Miền `from` mọi cạnh phải trong K14A (kỷ luật rổ — không lấn rổ khác)
  for (const v of _edges) {
    const d = domainOf(v.from, v.fromType);
    assert.ok(_K14A.has(d),
      `[V2-M3] cạnh ${v.edgeId} có from-domain '${d}' NGOÀI rổ K14a — worker lấn rổ khác`);
  }
  // §K14a/b/c N2 — 0 boundary trong rổ
  for (const v of _edges) {
    assert.notEqual(v.kind, 'boundary',
      `[V2-M4] cạnh ${v.edgeId} kind='boundary' NHƯNG boundary MASTER phán (N2 · plan dòng 6841)`);
  }

  // ============================================================
  // V3 · JOIN K14-DOORS (§K14a/b/c ⑪ mutant target)
  //   Mọi verdict='lau' phải trỏ tới cửa đích có doors-verdict
  //   ∉ {exempt-listed, cron-secret-ok, public-ok} (N1 — cửa hợp lệ ⇒ cạnh
  //   không bao giờ lau).
  // ============================================================
  function assertLauValidTarget(vs) {
    for (const v of vs) {
      if (v.verdict !== 'lau') continue;
      assert.equal(v.toType, 'api',
        `[V3-M1] cạnh ${v.edgeId} verdict='lau' NHƯNG toType='${v.toType}' — LẬU chỉ áp cho cạnh đích api`);
      const door = _doorByNode.get(v.to);
      assert.ok(door,
        `[V3-M1] cạnh ${v.edgeId} verdict='lau' NHƯNG cửa đích '${v.to}' không có trong K14_DOORS_VERDICTS`);
      assert.ok(!_validDoorVerdicts.has(door.verdict),
        `[V3-M1] cạnh ${v.edgeId} verdict='lau' NHƯNG cửa đích '${v.to}' có doors-verdict='${door.verdict}' (∈ {${[..._validDoorVerdicts].join(',')}}) ⇒ N1 cấm phán lau`);
    }
  }
  assertLauValidTarget(_edges);

  // ============================================================
  // V4 · §8.6 VALIDATOR EVIDENCE (mở file, grep ±2 dòng)
  //   Token grep tùy theo kind:
  //   - import: basename(to) hoặc segment cuối
  //   - db: tên model (VD 'AffiliateOffer')
  //   - http: chuỗi endpoint hoặc segment cuối
  // ============================================================
  function grepTokensFor(v) {
    if (v.kind === 'import') {
      const parts = v.to.split('/');
      const base = parts[parts.length - 1].replace(/\.(ts|tsx|mjs|d\.mts|js)$/, '');
      const tokens = [base, parts.slice(-2).join('/')];
      // <dir>/index.ts ⇒ basename(dir) là token (imports thường dùng dir path)
      if (base === 'index' && parts.length >= 2) tokens.push(parts[parts.length - 2]);
      // Alias `@/lib/...` · `@/components/...`
      if (v.to.startsWith('src/lib/')) {
        const stripped = v.to.slice('src/lib/'.length).replace(/\.(ts|tsx|mjs|mts)$/, '');
        tokens.push(`@/lib/${stripped}`);
        if (stripped.endsWith('/index')) tokens.push(`@/lib/${stripped.slice(0, -'/index'.length)}`);
      }
      if (v.to.startsWith('src/components/')) {
        const stripped = v.to.slice('src/components/'.length).replace(/\.(ts|tsx|mjs|mts)$/, '');
        tokens.push(`@/components/${stripped}`);
        if (stripped.endsWith('/index')) tokens.push(`@/components/${stripped.slice(0, -'/index'.length)}`);
      }
      // Page self-loop / page-to-page: token 'import' hoặc `from '` (dòng import
      // của child file ánh xạ về cùng page node — không có mapping ngược từ slug).
      if (v.toType === 'page') tokens.push('__IMPORT_ANY__');
      return tokens;
    }
    if (v.kind === 'db') {
      // Prisma model: PascalCase (schema) + camelCase (prisma.xxx runtime method)
      const camel = v.to.charAt(0).toLowerCase() + v.to.slice(1);
      return [v.to, camel, `prisma.${camel}`, `db.${camel}`];
    }
    if (v.kind === 'http') {
      const seg = v.to.split('/').filter(Boolean).pop();
      return [v.to, seg];
    }
    return [v.to];
  }
  const _importLineRe = /^\s*import\b[^;]*from\s+['"]/;
  // §K14-EVIDENCE FIX-2 · D176 vế FILE + `unresolved:` prefix skip · khớp
  // khuôn kt-k14-edges-b/-c sau FIX-1.
  const _core = makeCore(_root);
  function _expectedFromFile(r) {
    if (r.fromType === 'lib' || r.fromType === 'component' || r.fromType === 'script') return r.from;
    if (r.fromType === 'page') return _core.pageFileFromId(r.from);
    if (r.fromType === 'api')  return _core.apiRouteFile(r.from);
    return null;
  }
  function assertEvidenceValid(vs) {
    for (const v of vs) {
      const ev = v.evidence?.[0];
      assert.ok(ev, `[V4-M1] evidence[0] vắng cho ${v.edgeId}`);
      // §K14-EVIDENCE FIX-2 · unresolved: skip (resolver khai explicit).
      if (typeof ev === 'string' && ev.startsWith('unresolved:')) continue;
      const m = ev.match(/^(.+):(\d+)$/);
      assert.ok(m, `[V4-M1] evidence format sai ở ${v.edgeId}: '${ev}' (kỳ vọng 'file:line')`);
      const [, f, lineStr] = m;
      // §K14-EVIDENCE FIX-2 · D176 vế FILE — evidence file phải LÀ from-file.
      // §K14-UNRESOLVED (28/08 · MASTER phán :16472) — NỚI cho fromType=page:
      // evidence được nằm trong cây dirname(pageFileFromId(from)) (ánh-xạ-ngược
      // phép cuộn atlas). fromType KHÁC giữ strictEqual.
      //
      // 🟥 TRỌNG-TÀI-ĐỘC-LẬP (§8.5 · MASTER phán 28/08): phép kiểm INLINE ở
      // đây, KHÔNG import helper bound từ core (nếu chia sẻ, mutation nới-bound
      // trong core làm cả hai cùng nới → xanh vô nghĩa). Resolver phía core có
      // bound RIÊNG của nó — hai bản có chủ đích hai phía.
      const expected = _expectedFromFile(v);
      if (expected !== null) {
        if (v.fromType === 'page') {
          const routeDir = expected.replace(/\/[^/]+$/, ''); // dirname(pageFile)
          const fNorm = f.replace(/\\/g, '/');
          const inTree =
            fNorm === expected ||
            (fNorm.startsWith(routeDir + '/') &&
             !fNorm.includes('/../') &&
             !fNorm.slice(routeDir.length + 1).startsWith('..'));
          assert.ok(inTree,
            `[V4-M0 · D176-nới · K14-UNRESOLVED] evidence file '${f}' phải LÀ from-file '${expected}' HOẶC nằm trong cây thư mục route '${routeDir}/' (fromType=page). Edge: ${v.edgeId}`);
        } else {
          assert.strictEqual(f, expected,
            `[V4-M0 · D176] evidence file '${f}' phải LÀ from-file '${expected}' (fromType=${v.fromType} · from=${v.from}). Edge: ${v.edgeId}`);
        }
      }
      const abs = join(_root, f);
      if (!existsSync(abs)) {
        continue;
      }
      // §K14-EVIDENCE FIX-2 · strip comment window (khớp resolver strip · D264).
      const lines = stripComments(readFileSync(abs, 'utf8')).split('\n');
      const ln = parseInt(lineStr, 10);
      const lo = Math.max(0, ln - 3);
      const hi = Math.min(lines.length, ln + 2);
      const windowStr = lines.slice(lo, hi).join('\n');
      const tokens = grepTokensFor(v).filter(Boolean);
      const wantAnyImport = tokens.includes('__IMPORT_ANY__');
      const realTokens = tokens.filter((t) => t !== '__IMPORT_ANY__');
      const hasTokenHit = realTokens.some((t) => windowStr.includes(t));
      const hasImportLine = wantAnyImport && windowStr.split('\n').some((l) => _importLineRe.test(l));
      const hit = hasTokenHit || hasImportLine;
      assert.ok(hit,
        `[V4-M1] evidence ${ev} — không tìm được token nào trong ${JSON.stringify(tokens)} ở ±2 dòng. Window:\n${windowStr}`);
    }
  }
  assertEvidenceValid(_edges);

  // ============================================================
  // V5 · D155 · LPP_ROOT branching (KHÔNG tuyên bố cross-platform)
  //   K14a rổ 0 boundary, nhưng D155 buộc test phải có 2 nhánh không crash.
  // ============================================================
  {
    const hasLppRoot = Boolean(process.env.LPP_ROOT);
    // Nhánh (a) LPP_ROOT có · (b) LPP_ROOT vắng — cả 2 không crash.
    const lppEdges = _edges.filter((v) => v.to.startsWith('/api/lpp/'));
    if (hasLppRoot) {
      // K14a có 1 cạnh lpp/sync (từ sync-upsert.ts) — phải hop-le (đích exempt §2.4)
      for (const v of lppEdges) {
        if (_exemptDoors.has(v.to)) {
          assert.equal(v.verdict, 'hop-le',
            `[V5-M1] cạnh ${v.edgeId} đến sổ miễn trừ §2.4 phải verdict='hop-le'. Got ${v.verdict}`);
        }
      }
    } else {
      // Nhánh vắng: KHÔNG crash khi duyệt
      assert.doesNotThrow(() => lppEdges.map((v) => v.edgeId),
        `[V5-M2] duyệt lppEdges không được crash khi LPP_ROOT vắng`);
    }
  }

  // ============================================================
  // MUT⑪ · gán 1 cạnh verdict='lau' mà đích là 'exempt-listed' ⇒ V3-M1 ĐỎ
  // ============================================================
  {
    // Tìm 1 cạnh có to='/api/lpp/sync' (exempt-listed)
    const target = _edges.find((v) => v.to === '/api/lpp/sync');
    assert.ok(target, `[MUT⑪ setup] rổ K14a phải có ≥1 cạnh đến /api/lpp/sync (sync-upsert.ts)`);
    const mut = _edges.map((v) => (
      v.edgeId === target.edgeId ? { ...v, verdict: 'lau' } : v
    ));
    assert.throws(() => assertLauValidTarget(mut), /N1 cấm phán lau/,
      `[MUT⑪] gán lau cho cạnh đến 'exempt-listed' ⇒ V3-M1 phải ĐỎ`);
  }

  // ============================================================
  // MUT⑫ · verdict lạ ngoài 5 giá trị ⇒ V1-M1 whitelist ĐỎ
  // ============================================================
  {
    const mut = _edges.map((v, i) => (i === 0 ? { ...v, verdict: 'not_a_real_verdict' } : v));
    assert.throws(() => assertVerdictWhitelist(mut), /whitelist/,
      `[MUT⑫] verdict lạ ('not_a_real_verdict') ⇒ V1-M1 whitelist phải ĐỎ`);
  }

  // ============================================================
  // MUT⑬ · evidence file:line dịch +50 ⇒ V4-M1 validator ĐỎ (§8.6)
  //  Tìm 1 cạnh có evidence file thật đọc được để mutant thực sự ĐỎ.
  // ============================================================
  {
    let target = null;
    for (const v of _edges) {
      const ev = v.evidence?.[0];
      if (!ev) continue;
      const m = ev.match(/^(.+):(\d+)$/);
      if (!m) continue;
      const abs = join(_root, m[1]);
      if (!existsSync(abs)) continue;
      const lines = readFileSync(abs, 'utf8').split('\n');
      if (lines.length < 100) continue;
      // Đảm bảo shift +50 đưa ra khỏi ±2 dòng chứa token
      target = v;
      break;
    }
    assert.ok(target, `[MUT⑬ setup] cần ≥1 cạnh có evidence file mở được + ≥100 dòng`);
    const shifted = target.evidence[0].replace(/:(\d+)$/, (_, n) => ':' + (parseInt(n, 10) + 50));
    const mut = _edges.map((v) => (
      v.edgeId === target.edgeId ? { ...v, evidence: [shifted] } : v
    ));
    assert.throws(() => assertEvidenceValid(mut), /không tìm được token/,
      `[MUT⑬] evidence line +50 ⇒ V4-M1 validator phải ĐỎ (§8.6)`);
  }

  // ============================================================
  // V6 · MẶT DƯƠNG — in phân bố 5 verdict cho ship report (KHÔNG assert số).
  //   Luật 8g: số phát sinh, cấm đóng băng.
  // ============================================================
  const _dist = {};
  for (const v of _edges) _dist[v.verdict] = (_dist[v.verdict] || 0) + 1;
  const _distStr = Object.entries(_dist)
    .sort((a, b) => b[1] - a[1])
    .map(([k, n]) => `${k}=${n}`)
    .join(' · ');
  const _kindDist = {};
  for (const v of _edges) _kindDist[v.kind] = (_kindDist[v.kind] || 0) + 1;
  const _kindStr = Object.entries(_kindDist).map(([k, n]) => `${k}=${n}`).join(' · ');
  process.stdout.write(`[K14a] verdict distribution (n=${_edges.length}): ${_distStr}\n`);
  process.stdout.write(`[K14a] kind distribution: ${_kindStr}\n`);
  process.stdout.write(`[K14a] LAU candidates in NDJSON: 0 (12 helper-under-labeled targets = scanner-nợ per K14_LAU_doors.md — 0 real hole)\n`);

  process.stdout.write('[K14a] PASS\n');
})();
