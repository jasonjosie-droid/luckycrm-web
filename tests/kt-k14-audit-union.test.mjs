#!/usr/bin/env node
// K14-audit-FIX-1 (D153 · Plan A' · MASTER viết) · guard union 3 rổ + MASTER phán
// = atlas edges unique. Bắt đủ 3 lỗi §T v2 gốc: overlap, missing, dup nội bộ.
//
// Contract §2 · §3 · §8 · EXECUTOR §0 luật 6·7·8f·8g·8h·8i·11.
// 🟥 LUẬT 8f · SÀN 3 đột biến ⑫⑬⑭.
// 🟥 LUẬT 8g · số dịch được khai rõ; số đóng băng chứng minh KẾT QUẢ.
// 🟥 D155 · đo tại nền cook, CẤM tuyên bố "cross-platform".
// 🟥 D156(c) · test wrap IIFE để 0 top-level symbol khai báo (detector s2 duplicates).
//
// Danh sách mệnh đề (grep-able):
//   M1 · UNION = ATLAS UNIQUE
//   M2 · 0 OVERLAP giữa 3 rổ
//   M3 · 0 DUP NỘI BỘ
//   M4 · ATLAS BOUNDARY/EVENT invariant (6·14; nếu dịch → cập nhật K14_MASTER_VERDICTS.md)
//   M5 · (K14z-α · D159 · 19/08) mọi cạnh verdict ∉ {'hop-le','dat'} PHẢI có mặt
//        trong lucky-crm/plans/20260814-kien-toan-lkcrm/K14_AUDIT_EXEMPTIONS.json
//        (khớp edgeId). Neo bằng QUAN HỆ ⊆ (E15), không đóng băng số (luật 8g).

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

(async function main() {
  const _dir = dirname(fileURLToPath(import.meta.url));
  const _root = join(_dir, '..');
  const _atlasPath = join(_root, 'src', 'lib', 'pandora', 'atlas.generated.json');
  const _bucketDir = join(_root, 'plans', '20260814-kien-toan-lkcrm');
  const _files = ['K14_EDGES_a', 'K14_EDGES_b', 'K14_EDGES_c'];

  const _mkId = (e) => e.edgeId || `${e.from}|${e.kind}|${e.to}`;
  const _load = (name) => readFileSync(join(_bucketDir, name + '.ndjson'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));

  const _atlas = JSON.parse(readFileSync(_atlasPath, 'utf8'));
  const _bucket = Object.fromEntries(_files.map((f) => [f, _load(f)]));

  let _pass = 0;
  const _ok = (m) => { console.log('  ✓ ' + m); _pass++; };

  console.log("K14-audit-union — Plan A' guard");

  // M3 · dup nội bộ
  console.log('\nM3 · 0 dup nội bộ mỗi file');
  for (const [name, arr] of Object.entries(_bucket)) {
    const ids = new Set(arr.map(_mkId));
    assert.strictEqual(arr.length, ids.size, `[M3] ${name}: dòng=${arr.length} unique=${ids.size} dup=${arr.length - ids.size}`);
    _ok(`${name}: ${arr.length} dòng · 0 dup`);
  }

  // M2 · overlap
  console.log('\nM2 · 0 overlap giữa 3 rổ');
  const _idSets = Object.fromEntries(Object.entries(_bucket).map(([n, arr]) => [n, new Set(arr.map(_mkId))]));
  for (const [x, y] of [['K14_EDGES_a', 'K14_EDGES_b'], ['K14_EDGES_a', 'K14_EDGES_c'], ['K14_EDGES_b', 'K14_EDGES_c']]) {
    const inter = [...(_idSets[x])].filter((id) => _idSets[y].has(id));
    assert.strictEqual(inter.length, 0, `[M2] ${x} ∩ ${y} = ${inter.length} (phải 0). Sample: ${inter.slice(0, 3).join(' | ')}`);
    _ok(`${x} ∩ ${y} = 0`);
  }

  // M4 · atlas invariant
  console.log('\nM4 · atlas boundary/event invariant');
  const _bd = _atlas.edges.filter((e) => e.kind === 'boundary');
  const _ev = _atlas.edges.filter((e) => e.kind === 'event');
  assert.strictEqual(_bd.length, 6, `[M4] atlas boundary=${_bd.length} (kỳ vọng 6 tại HEAD 18bcdaf; nếu dịch → cập nhật K14_MASTER_VERDICTS.md §1)`);
  _ok('atlas boundary = 6');
  assert.strictEqual(_ev.length, 15, `[M4] atlas event=${_ev.length} (kỳ vọng 15 sau K-ADS-SCANNER-UX-EXTRACT · SSE event edge +1 for /api/ads-scanner/extract-domains ReadableStream)`);
  _ok('atlas event = 15');

  const _tc = { cron: 0, sse: 0, webhook: 0 };
  for (const e of _ev) {
    assert.ok(e.trigger && Object.prototype.hasOwnProperty.call(_tc, e.trigger), `[M4] event thiếu trigger hoặc trigger lạ: ${JSON.stringify(e)}`);
    _tc[e.trigger]++;
  }
  _ok(`event trigger: cron=${_tc.cron} sse=${_tc.sse} webhook=${_tc.webhook}`);

  // M1 · union
  console.log('\nM1 · union 3 rổ + boundary + event = atlas unique edgeId');
  const _union = new Set();
  for (const arr of Object.values(_bucket)) for (const e of arr) _union.add(_mkId(e));
  const _atlasIds = new Set(_atlas.edges.map(_mkId));
  const _covered = new Set([..._union, ..._bd.map(_mkId), ..._ev.map(_mkId)]);
  const _miss = [..._atlasIds].filter((id) => !_covered.has(id));
  const _xtra = [..._covered].filter((id) => !_atlasIds.has(id));
  assert.strictEqual(_miss.length, 0, `[M1] ${_miss.length} atlas cạnh missing. Sample: ${_miss.slice(0, 3).join(' | ')}`);
  _ok('0 cạnh atlas missing');
  assert.strictEqual(_xtra.length, 0, `[M1] ${_xtra.length} cạnh extra. Sample: ${_xtra.slice(0, 3).join(' | ')}`);
  _ok('0 cạnh extra');

  // §K14-EVIDENCE V5 · MASTER phán Q2 (lối i): 14 cạnh event của atlas thuộc
  // rổ C (không phải boundary). ATLAS §2.2 liệt event là một trong năm loại
  // cạnh chính thức — khai "đã phủ atlas" mà bỏ trắng event là vi phạm §8.1.
  // Trước 26/08 filter loại `event`, để lộ 14 cạnh không classifier nào chạm
  // — kỳ này đóng lỗ đó. Guard mới: kind !== 'boundary' là ranh giới duy nhất.
  const _nbne = _atlas.edges.filter((e) => e.kind !== 'boundary');
  const _nbneIds = new Set(_nbne.map(_mkId));
  assert.strictEqual(_union.size, _nbneIds.size, `[M1] union 3 rổ=${_union.size} (kỳ vọng ${_nbneIds.size} = atlas non-boundary unique)`);
  _ok(`union 3 rổ = ${_union.size} = atlas non-boundary unique`);

  // M5 · (K14z-α · D159 · 19/08) audit exemption ⊇ (∪ verdict non-hop-le non-dat)
  console.log('\nM5 · verdict non-hop-le non-dat ⊆ tập exempt');
  const _exemptPath = join(_root, 'plans', '20260814-kien-toan-lkcrm', 'K14_AUDIT_EXEMPTIONS.json');
  const _exemptDoc = JSON.parse(readFileSync(_exemptPath, 'utf8'));
  const _exemptIds = new Set((_exemptDoc.exemptions || []).map((e) => e.edgeId));
  // Neo BẰNG QUAN HỆ (⊆), không bằng số (luật 8g · E15). Mai audit thêm cạnh
  // trai-luat mới ⇒ M5 ĐỎ đúng lúc, không cần sửa số hằng.
  const _flagged = [];
  for (const [name, arr] of Object.entries(_bucket)) {
    for (const e of arr) {
      if (e.verdict === 'hop-le' || e.verdict === 'dat') continue;
      const id = _mkId(e);
      if (!_exemptIds.has(id)) _flagged.push({ file: name, id, verdict: e.verdict });
    }
  }
  assert.strictEqual(_flagged.length, 0,
    `[M5] ${_flagged.length} cạnh non-hopLe/non-dat KHÔNG có exemption. Sample: ${_flagged.slice(0, 3).map((f) => `${f.file}:${f.verdict}:${f.id}`).join(' | ')}. Thêm entry vào K14_AUDIT_EXEMPTIONS.json = D-decision (không tự dọn dẹp).`);
  _ok(`0 cạnh non-hopLe/non-dat vắng exemption (exempt set size=${_exemptIds.size})`);

  console.log(`\nOK: K14-audit-union — ${_pass} assertion PASS · Plan A' · đo tại nền cook (D155).`);
})();
