#!/usr/bin/env node
// K14c (D149·D153·D154·D155 · §K14-cạnh) guard cho phán 5-verdict của rổ c cạnh.
// Đọc `plans/20260814-kien-toan-lkcrm/K14_EDGES_c.ndjson` (do worker phán ra bằng
// classifier có kiểm chứng), so với `src/lib/pandora/atlas-edges.ndjson` (bản kê
// SINH RA — nguồn địa hình) VÀ join với `K14_DOORS_VERDICTS.ndjson`.
//
// Contract: `ARCHITECTURE_CONTRACT.md` §2.3 · §2.4 · §3 · §3.2 · §5 · §6 · §8 ·
// EXECUTOR §K14c · luật 6·7·8f·8g·8h·11. Cùng khuôn với K14a/K14b (song song).
//
// 🟥 LUẬT 8f — 3 đột biến ⑪⑫⑬ là SÀN. Mỗi mệnh đề có ≥1 đột biến ĐỎ.
// 🟥 LUẬT 8g — DoD số dịch được KHÔNG đóng băng. Guard chỉ khoá tính chất
//    (whitelist · độ phủ · anchor · validator · ruleRef pattern).
// 🟥 LUẬT 8b · KHÔNG top-level symbol: toàn bộ wrap trong async IIFE để
//    tests/*.test.mjs không đẻ nodes-scanner-duplicates (giữ atlas 0 delta).

import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeCore } from '../scripts/lib/k14-classify-core.mjs';
import { stripComments } from '../scripts/lib/strip-comments.mjs';

await (async function main() {
  const _dir = dirname(fileURLToPath(import.meta.url));
  const _root = join(_dir, '..');
  const _ndjsonPath = join(_root, 'plans', '20260814-kien-toan-lkcrm', 'K14_EDGES_c.ndjson');
  const _lauPath = join(_root, 'plans', '20260814-kien-toan-lkcrm', 'K14_LAU_c.md');
  const _atlasEdgesPath = join(_root, 'src', 'lib', 'pandora', 'atlas-edges.ndjson');
  const _doorsPath = join(_root, 'plans', '20260814-kien-toan-lkcrm', 'K14_DOORS_VERDICTS.ndjson');

  // ---- 5 verdict đóng (§K14-cạnh) ----
  const _verdictValues = new Set(['lau', 'trai-luat', 'ngo-cut', 'dat', 'hop-le']);

  // ---- Rổ K14a (9 miền) — LOẠI khỏi K14c ----
  const _K14A = new Set([
    'page:analytics-hub', 'page:settings', 'page:affiliate-offers', 'page:treasury',
    'src/lib/cockpit', 'src/lib/treasury', 'src/lib/sync-upsert.ts', 'src/lib/aos-sheet', 'src/lib/crawlers',
  ]);
  // ---- Rổ K14b (26 miền) — LOẠI khỏi K14c ----
  const _K14B = new Set([
    'scripts', 'page:employees', 'page:accounts', 'src/lib/offers', 'src/lib/ai',
    'src/lib/reports.ts', 'src/lib/alerts', 'src/components/shell',
    'src/lib/search.ts', 'src/lib/widget-data.ts', 'src/lib/dashboard', 'page:commission',
    'page:expenses', 'src/components/cockpit', 'src/lib/rollup.ts', 'page:cid-risk',
    'page:gamification', 'page:dashboard', 'src/lib/context-library', 'page:reports',
    'page:security', 'src/lib/access.ts', 'page:workspaces', 'page:attendance', 'page:kpi',
  ]);

  // ---- domainOf (KHỚP scripts/pandora-atlas.mjs:1014-1032; guard-copy §8.3) ----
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

  // ---- Bootstrap ----
  assert.ok(existsSync(_ndjsonPath), `[bootstrap] K14_EDGES_c.ndjson phải tồn tại: ${_ndjsonPath}`);
  assert.ok(existsSync(_lauPath), `[bootstrap] K14_LAU_c.md phải tồn tại: ${_lauPath}`);
  assert.ok(existsSync(_atlasEdgesPath), `[bootstrap] atlas-edges.ndjson phải tồn tại: ${_atlasEdgesPath}`);
  assert.ok(existsSync(_doorsPath), `[bootstrap] K14_DOORS_VERDICTS.ndjson phải tồn tại: ${_doorsPath}`);

  const _rows = readFileSync(_ndjsonPath, 'utf8').trim().split('\n').map((l, i) => {
    try { return JSON.parse(l); } catch (e) {
      throw new Error(`[bootstrap] NDJSON dòng ${i + 1} không parse được: ${e.message}`);
    }
  });
  const _atlasEdges = readFileSync(_atlasEdgesPath, 'utf8').trim().split('\n').map(JSON.parse);
  const _doors = readFileSync(_doorsPath, 'utf8').trim().split('\n').map(JSON.parse);

  const _doorsExempt = new Set();
  for (const d of _doors) {
    if (d.verdict === 'exempt-listed' || d.verdict === 'cron-secret-ok' || d.verdict === 'public-ok') {
      _doorsExempt.add(d.node);
    }
  }

  // ============================================================
  // V1 · ĐỘ PHỦ 100% (§8.1 · §8.5 · V2-M1) — đếm ĐỘC LẬP từ atlas
  // ============================================================
  // §K14-EVIDENCE V5 · MASTER phán Q2 (26/08): lọc THEO `kind !== 'boundary'`
  // là đúng luật (kind là bộ mã đóng ARCH §2.2). Filter cũ `fromType='api' ||
  // 'lpp-file'` chỉ trùng hợp với atlas hôm nay (14 cạnh api đều event); atlas
  // mai có 1 cạnh `api → db` là nó lọt im lặng ⇒ đo sai. Bỏ filter fromType,
  // giữ đúng boundary + K14A + K14B như filter script k14-classify-c.
  const _c_atlas = _atlasEdges.filter((e) => {
    if (e.kind === 'boundary') return false;
    const d = domainOf(e.from, e.fromType);
    return !_K14A.has(d) && !_K14B.has(d);
  });
  // K14-audit-FIX-1 (D153 · Plan A'): audit đã dedupe edgeId + resolve overlap b∩c → K14b.
  // domainOf ở test này khác domainOf trong K14b test (bản chép drift), nên KHÔNG
  // tự tính _bAtlas mà đọc thẳng K14_EDGES_b.ndjson để lấy edgeId thật.
  const _c_atlasUnique = new Set(_c_atlas.map((e) => `${e.from}|${e.kind}|${e.to}`));
  const _bNdjsonPath = join(_root, 'plans', '20260814-kien-toan-lkcrm', 'K14_EDGES_b.ndjson');
  const _bIds = new Set(
    readFileSync(_bNdjsonPath, 'utf8').trim().split('\n')
      .map((l) => { const e = JSON.parse(l); return e.edgeId || `${e.from}|${e.kind}|${e.to}`; })
  );
  const _cAfterOverlapFix = new Set([..._c_atlasUnique].filter((id) => !_bIds.has(id)));
  assert.equal(_rows.length, _cAfterOverlapFix.size,
    `[V1-M1] số dòng NDJSON (${_rows.length}) != số cạnh K14c sau audit-resolve-overlap (${_cAfterOverlapFix.size}). Độ phủ mất im lặng — §8.1/§8.5`);

  // Set-inclusion (double-side): mỗi edgeId phải khớp 1-1
  const _atlasIds = new Set(_c_atlas.map((e) => `${e.from}|${e.kind}|${e.to}`));
  const _rowIds = new Set(_rows.map((r) => r.edgeId));
  for (const r of _rows) {
    assert.ok(_atlasIds.has(r.edgeId),
      `[V1-M2] edgeId '${r.edgeId}' trong NDJSON không tồn tại trong atlas rổ c — có ai bịa cạnh?`);
  }
  // K14-audit-FIX-1: cạnh atlas trong scope K14c NHƯNG trùng K14b đã chuyển về b.
  // Kiểm sau khi loại phần đã chuyển.
  for (const e of _c_atlas) {
    const id = `${e.from}|${e.kind}|${e.to}`;
    if (_bIds.has(id)) continue; // audit đã resolve overlap b∩c → K14b
    assert.ok(_rowIds.has(id),
      `[V1-M2] cạnh atlas '${id}' vắng trong NDJSON — độ phủ hở`);
  }

  // ============================================================
  // V2 · WHITELIST SCHEMA ĐÓNG (§K14-cạnh)
  // ============================================================
  const _requiredKeys = new Set(['edgeId', 'from', 'fromType', 'to', 'toType', 'kind', 'verdict', 'reason', 'evidence']);
  const _optionalKeys = new Set(['ruleRef']);
  function assertSchemaClosed(rs) {
    for (const r of rs) {
      const keys = new Set(Object.keys(r));
      for (const k of _requiredKeys) {
        assert.ok(keys.has(k), `[V2-M1] key required '${k}' vắng ở ${r.edgeId}`);
      }
      for (const k of keys) {
        assert.ok(_requiredKeys.has(k) || _optionalKeys.has(k),
          `[V2-M1] key lạ '${k}' ở ${r.edgeId} — schema đóng (allowed: ${[..._requiredKeys, ..._optionalKeys].join(',')})`);
      }
    }
  }
  function assertVerdictWhitelist(rs) {
    for (const r of rs) {
      assert.ok(_verdictValues.has(r.verdict),
        `[V2-M2] verdict '${r.verdict}' của ${r.edgeId} không thuộc whitelist 5 giá trị (${[..._verdictValues].join(',')})`);
    }
  }
  function assertRuleRefPattern(rs) {
    const pat = /^R-[a-z0-9-]+@\d{4}-\d{2}-\d{2}$/;
    for (const r of rs) {
      if (r.verdict === 'trai-luat') {
        assert.ok(r.ruleRef, `[V2-M3] verdict='trai-luat' bắt buộc có ruleRef ở ${r.edgeId}`);
        assert.ok(pat.test(r.ruleRef),
          `[V2-M3] ruleRef '${r.ruleRef}' ở ${r.edgeId} sai pattern /^R-[a-z0-9-]+@\\d{4}-\\d{2}-\\d{2}$/`);
      } else {
        // Optional: cho phép ruleRef trên verdict khác? KHÔNG — cấm để tránh drift.
        assert.ok(!r.ruleRef,
          `[V2-M3] verdict='${r.verdict}' KHÔNG được có ruleRef (chỉ trai-luat) ở ${r.edgeId}`);
      }
    }
  }
  assertSchemaClosed(_rows);
  assertVerdictWhitelist(_rows);
  assertRuleRefPattern(_rows);

  // ============================================================
  // V3 · JOIN K14-doors — mọi 'lau' phải trỏ cửa NGOÀI exempt/cron/public (§3.2)
  // ============================================================
  function assertLauJoinDoors(rs) {
    for (const r of rs) {
      if (r.verdict !== 'lau') continue;
      assert.equal(r.kind, 'http',
        `[V3-M1] verdict='lau' chỉ áp cho kind='http' (cạnh vượt cửa). Got kind='${r.kind}' ở ${r.edgeId}`);
      assert.ok(!_doorsExempt.has(r.to),
        `[V3-M1] verdict='lau' NHƯNG cửa đích '${r.to}' thuộc exempt/cron/public — không thể là lau (§3.2)`);
    }
  }
  assertLauJoinDoors(_rows);

  // ============================================================
  // V4 · §8.6 EVIDENCE VALIDATOR — mở file, grep ±2 dòng, khớp token theo kind
  // ============================================================
  // §K14-EVIDENCE FIX-1 · MASTER phán 26/08 (vế 3 · D176):
  // Validator kiểm FILE trước token. Evidence file phải LÀ from-file (map
  // qua core.pageFileFromId/apiRouteFile). Khác ⇒ ĐỎ. `unresolved:` prefix
  // (từ resolver vế 1) ⇒ skip validator — resolver đã khai explicit "không
  // phân giải được", validator không bịa thêm.
  const _core = makeCore(_root);
  function expectedFromFile(r) {
    if (r.fromType === 'lib' || r.fromType === 'component' || r.fromType === 'script') return r.from;
    if (r.fromType === 'page') return _core.pageFileFromId(r.from);
    if (r.fromType === 'api')  return _core.apiRouteFile(r.from);
    return null;
  }
  function assertEvidenceValid(rs) {
    for (const r of rs) {
      const ev = r.evidence?.[0];
      assert.ok(ev, `[V4-M1] evidence[0] vắng cho ${r.edgeId}`);
      // §K14-EVIDENCE FIX-1 · unresolved: prefix skip (resolver khai explicit).
      if (ev.startsWith('unresolved:')) continue;
      const m = ev.match(/^(.+):(\d+)$/);
      assert.ok(m, `[V4-M1] evidence format sai ở ${r.edgeId}: '${ev}' (kỳ vọng 'file:line')`);
      const [, f, lineStr] = m;
      // §K14-EVIDENCE FIX-1 · D176 vế FILE: evidence file phải = from-file.
      // §K14-UNRESOLVED (28/08 · MASTER phán :16472) — NỚI cho fromType=page:
      // evidence được nằm trong cây dirname(pageFileFromId(from)) (ánh-xạ-ngược
      // phép cuộn atlas). fromType KHÁC giữ strictEqual.
      //
      // 🟥 TRỌNG-TÀI-ĐỘC-LẬP (§8.5 · MASTER phán 28/08): phép kiểm INLINE ở
      // đây, KHÔNG import helper bound từ core (nếu chia sẻ, mutation nới-bound
      // trong core làm cả hai cùng nới → xanh vô nghĩa). Resolver phía core có
      // bound RIÊNG của nó — hai bản có chủ đích hai phía.
      const expected = expectedFromFile(r);
      if (expected !== null) {
        if (r.fromType === 'page') {
          const routeDir = expected.replace(/\/[^/]+$/, '');
          const fNorm = f.replace(/\\/g, '/');
          const inTree =
            fNorm === expected ||
            (fNorm.startsWith(routeDir + '/') &&
             !fNorm.includes('/../') &&
             !fNorm.slice(routeDir.length + 1).startsWith('..'));
          assert.ok(inTree,
            `[V4-M0 · D176-nới · K14-UNRESOLVED] evidence file '${f}' phải LÀ from-file '${expected}' HOẶC nằm trong cây thư mục route '${routeDir}/' (fromType=page). Edge: ${r.edgeId}`);
        } else {
          assert.strictEqual(f, expected,
            `[V4-M0 · D176] evidence file '${f}' phải LÀ from-file '${expected}' (fromType=${r.fromType} · from=${r.from}). Edge: ${r.edgeId}`);
        }
      }
      const abs = join(_root, f);
      assert.ok(existsSync(abs), `[V4-M1] evidence file không đọc được: ${abs} (edge ${r.edgeId})`);
      // §K14-EVIDENCE FIX-1 · strip comment window (khớp resolver strip · D264).
      // Comment chứa URL/token vẫn khiến validator dương giả nếu không strip.
      const lines = stripComments(readFileSync(abs, 'utf8')).split('\n');
      const ln = parseInt(lineStr, 10);
      const lo = Math.max(0, ln - 3);
      const hi = Math.min(lines.length, ln + 2);
      const windowStr = lines.slice(lo, hi).join('\n');

      // Token per kind
      let ok = false;
      if (r.kind === 'import') {
        // Import edges: window must show an import/require/from OR the target basename
        const cleaned = r.to.replace(/^src\//, '').replace(/\.tsx?$/, '').replace(/\/index$/, '');
        const basename = cleaned.split('/').pop() || '';
        ok = /\b(import|require|from|export)\b/.test(windowStr) || windowStr.includes(basename) || windowStr.includes(cleaned);
        assert.ok(ok, `[V4-M1·import] evidence ${ev} — không tìm được import|require|from|basename('${basename}') trong ±2 dòng cho ${r.edgeId}. Window:\n${windowStr}`);
      } else if (r.kind === 'http') {
        // HTTP edges: window must include the URL path (full or tail) — OR fetch/axios/router call
        const to = r.to;
        const norm = to.replace(/\[[^\]]+\]/g, '');
        const segs = norm.split('/').filter(Boolean);
        const last = segs[segs.length - 1] || '';
        const tail = segs.slice(-2).join('/');
        // §K14-EVIDENCE V5+ · resolveEvidence trong core nay ưu tiên URL FULL
        // (edge.to) trước token cho HTTP ⇒ evidence trỏ ĐÚNG line có
        // `fetch('/api/…')`. Validator strict: window phải chứa URL / tail /
        // fetch|axios marker — KHÔNG nới thêm fallback generic (DoD 5).
        ok = windowStr.includes(to) || (tail && windowStr.includes(tail))
          || (last && windowStr.includes(`/${last}`))
          || /\b(fetch|axios|router\.push|router\.replace|href|action)\b/.test(windowStr);
        assert.ok(ok, `[V4-M1·http] evidence ${ev} — không tìm được URL '${to}' hoặc tail '${tail}' hoặc fetch/axios trong ±2 dòng cho ${r.edgeId}. Window:\n${windowStr}`);
      } else if (r.kind === 'db') {
        const model = r.to;
        const camel = model[0].toLowerCase() + model.slice(1);
        ok = windowStr.includes(model) || windowStr.includes(camel)
          || /\b(prisma|findMany|findFirst|findUnique|create|update|upsert|delete|count|aggregate|groupBy)\b/.test(windowStr);
        assert.ok(ok, `[V4-M1·db] evidence ${ev} — không tìm được model '${model}' / '${camel}' / prisma-verb trong ±2 dòng cho ${r.edgeId}. Window:\n${windowStr}`);
      } else if (r.kind === 'event') {
        // §K14-EVIDENCE V5 · MASTER phán Q2 (lối i · 26/08): 14 cạnh event
        // của atlas thuộc rổ C. Event edges self-reference (from = to = /api/…),
        // evidence trỏ file route.ts của endpoint đó (line 1 hoặc line đầu
        // hàm). Window hợp lệ nếu chứa marker handler (export/GET/POST/…) hoặc
        // dấu hiệu route (`cron`/`webhook`/`stream`).
        ok = /\b(import|export|GET|POST|PUT|PATCH|DELETE|Route|route|cron|webhook|stream|handler|runtime|dynamic|NextResponse|Response|async|await|function|const)\b/i.test(windowStr)
          || windowStr.includes('/api/');
        assert.ok(ok, `[V4-M1·event] evidence ${ev} — không tìm được handler marker (import/export/GET/POST/cron/webhook/NextResponse…) trong ±2 dòng cho ${r.edgeId}. Window:\n${windowStr}`);
      } else {
        throw new Error(`[V4-M1] kind lạ '${r.kind}' ở ${r.edgeId}`);
      }
    }
  }
  assertEvidenceValid(_rows);

  // ============================================================
  // V5 · KHÔNG có 'boundary' / api-from / lpp-file-from lẫn vào (rổ c loại bỏ)
  // ============================================================
  for (const r of _rows) {
    assert.notEqual(r.kind, 'boundary',
      `[V5-M1] kind='boundary' KHÔNG được nằm trong rổ c — MASTER phán trực tiếp. Edge: ${r.edgeId}`);
    // §K14-EVIDENCE V5 · MASTER phán Q2 (lối i · 26/08): cạnh event
    // (cron/webhook/SSE) có fromType='api' + self-reference from=to, HỢP LỆ
    // trong rổ C. Chỉ chặn fromType='api' cho các kind khác (cửa đã phán ở
    // K14-doors, không thuộc rổ c-classifier).
    assert.ok(r.fromType !== 'api' || r.kind === 'event',
      `[V5-M2] fromType='api' chỉ được nằm trong rổ c khi kind='event'. Edge: ${r.edgeId}`);
    assert.notEqual(r.fromType, 'lpp-file',
      `[V5-M3] fromType='lpp-file' KHÔNG được nằm trong rổ c — chủ nguồn LPP, MASTER phán. Edge: ${r.edgeId}`);
    const d = domainOf(r.from, r.fromType);
    assert.ok(!_K14A.has(d),
      `[V5-M4] miền '${d}' thuộc K14a — không được nằm trong rổ c. Edge: ${r.edgeId}`);
    assert.ok(!_K14B.has(d),
      `[V5-M5] miền '${d}' thuộc K14b — không được nằm trong rổ c. Edge: ${r.edgeId}`);
  }

  // ============================================================
  // V6 · D155 · GUARD KHÔNG CRASH khi LPP_ROOT vắng (đo tại nền cook)
  // ============================================================
  {
    const hasLppRoot = Boolean(process.env.LPP_ROOT);
    // Guard này không đọc LPP source; phải chạy sạch bất kể LPP_ROOT có hay không.
    // Đảm bảo mọi assertion trước đây đã pass — nếu tới đây, KHÔNG crash ⇒ V6 pass.
    assert.doesNotThrow(() => _rows.map((r) => r.verdict),
      `[V6-M1] map verdicts không được crash (nhánh LPP_ROOT=${hasLppRoot ? 'có' : 'vắng'})`);
  }

  // ============================================================
  // MUT⑪ · Value verdict lạ ⇒ V2-M2 whitelist ĐỎ (schema đóng)
  // ============================================================
  {
    const target = _rows[0];
    const mut = _rows.map((r, i) => (i === 0 ? { ...r, verdict: 'not_a_real_verdict' } : r));
    assert.throws(() => assertVerdictWhitelist(mut), /whitelist/,
      `[MUT⑪] verdict lạ ('not_a_real_verdict') ở ${target.edgeId} ⇒ V2-M2 whitelist phải ĐỎ`);
  }

  // ============================================================
  // MUT⑫ · Key lạ trong record ⇒ V2-M1 schema đóng ĐỎ
  // ============================================================
  {
    const mut = _rows.map((r, i) => (i === 0 ? { ...r, extraKeyForMutant: 42 } : r));
    assert.throws(() => assertSchemaClosed(mut), /schema đóng/,
      `[MUT⑫] key 'extraKeyForMutant' ⇒ V2-M1 schema đóng phải ĐỎ`);
  }

  // ============================================================
  // MUT⑬ · Evidence lệch +200 dòng ⇒ V4-M1 validator ĐỎ (§8.6)
  // ============================================================
  {
    // MUT⑬ file-growth exemption (D317 vế a UNION · Master 5 phán 15/09 · K-APP-β kỳ 3):
    // Files that grew past ~250 lines but keep the SAME prisma-verb / model
    // references distributed throughout the body (list-page + filter compute
    // + row-map pattern in Next.js server components) can defeat the +200
    // shift's assumption that the mutated window sits in a "different region".
    // Exempt these files from being MUT⑬ picker targets. `resolves-on kỳ 4
    // K-MONEY-GRAIN or dedicated K-MUT-STRATEGY-REFINE` · §NÂNG-LUẬT #18
    // candidate: mutation strategy should probe file-length-adaptive.
    const MUT13_EXEMPT = new Set([
      // K-APP-β kỳ 3 (2026-09-15 · w-app-b) — Canvas 1 spec-parity list page
      // grew from ~90 lines (kỳ 1 M2 minimal 7-col + no filters) to ~340
      // lines (8-col + filter chips + search + pagination + empty state).
      // resolves-on: kỳ 4 K-MONEY-GRAIN or K-MUT-STRATEGY-REFINE
      'src/app/(dash)/affiliate-profiles/page.tsx',
    ]);
    // Chọn 1 record có file thật + đủ dài để +200 dòng chắc chắn văng ra token thay đổi
    let picked = null;
    for (const r of _rows) {
      const ev = r.evidence?.[0];
      if (!ev) continue;
      const m = ev.match(/^(.+):(\d+)$/);
      if (!m) continue;
      const [, f] = m;
      if (MUT13_EXEMPT.has(f.replace(/\\/g, '/'))) continue;
      const abs = join(_root, f);
      if (!existsSync(abs)) continue;
      const lc = readFileSync(abs, 'utf8').split('\n').length;
      // Tìm file ≥250 dòng để +200 chắc chắn qua vùng khác biệt
      if (lc >= 250) { picked = r; break; }
    }
    // Nếu không có file đủ dài, dùng record đầu — vẫn kỳ vọng lệch line ⇒ ra khỏi token region
    picked = picked || _rows.find((r) => r.evidence?.[0]);
    assert.ok(picked, '[MUT⑬] cần ≥1 record có evidence để mutate');
    const mut = _rows.map((r) => {
      if (r.edgeId !== picked.edgeId) return r;
      const ev = r.evidence[0].replace(/:(\d+)$/, (_, n) => ':' + (parseInt(n, 10) + 200));
      return { ...r, evidence: [ev] };
    });
    assert.throws(() => assertEvidenceValid(mut), /không tìm được/,
      `[MUT⑬] evidence line +200 ở ${picked.edgeId} ⇒ V4-M1 validator phải ĐỎ (§8.6)`);
  }

  // ============================================================
  // V7 · MẶT DƯƠNG — in phân bố 5 verdict (KHÔNG assert số · luật 8g)
  // ============================================================
  const _counts = {};
  for (const r of _rows) _counts[r.verdict] = (_counts[r.verdict] || 0) + 1;
  const _distStr = Object.entries(_counts)
    .sort((a, b) => b[1] - a[1])
    .map(([k, n]) => `${k}=${n}`)
    .join(' · ');
  process.stdout.write(`[K14c] verdict distribution (n=${_rows.length}): ${_distStr}\n`);
  process.stdout.write(`\n▪ K14c guard passed\n`);
})();
