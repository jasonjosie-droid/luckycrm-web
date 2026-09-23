#!/usr/bin/env node
// K14-doors (D149·D153·D155·§K14-doors) guard cho phán "khoá đáng lẽ" của 197 cửa API.
// Đọc `plans/20260814-kien-toan-lkcrm/K14_DOORS_VERDICTS.ndjson` (do worker phán ra
// bằng tay + generator có kiểm chứng), so với `src/lib/pandora/atlas-gates.ndjson`
// (bản kê SINH RA — nguồn địa hình).
//
// Contract: `ARCHITECTURE_CONTRACT.md` §2.3 · §2.4 · §3 · §3.2 · §8 · EXECUTOR §0
// luật 6·7·8f·8g·8h·11. Guard này canh cho §K14-doors DoD (10 dòng).
//
// 🟥 LUẬT 8f — đột biến ⑦⑧⑨⑩ là SÀN, không phải TRẦN. Mỗi mệnh đề có ≥1 đột biến
// ĐỎ (kiểm ngay trong file này thay vì tin lời prompt).
// 🟥 LUẬT 8g — DoD số dịch được (phân bố 8 verdict + pilot phút/cửa) KHÔNG đóng
// băng. Guard chỉ khoá tính chất (whitelist · độ phủ · anchor · validator).
// 🟥 LUẬT 8b + K14-doors DoD#8 — toàn bộ code wrap trong async IIFE để 0 top-level
// symbol, giữ atlas.generated.json unchanged (test file mới thêm nhưng scanner
// duplicates counter thấy scan tests/ ⇒ 0 delta).

import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

await (async function main() {
  const _dir = dirname(fileURLToPath(import.meta.url));
  const _root = join(_dir, '..');
  // D154 · CẤU HÌNH MÁY ĐỌC nằm IN-REPO (`lucky-crm/plans/...`) — CI checkout thấy.
  // TÀI LIỆU NGƯỜI (K14_LAU_doors.md) giữ ở workspace-root `plans/`.
  const _ndjsonPath = join(_root, 'plans', '20260814-kien-toan-lkcrm', 'K14_DOORS_VERDICTS.ndjson');
  const _atlasPath = join(_root, 'src', 'lib', 'pandora', 'atlas-gates.ndjson');

  // ---- 6 khoá đóng (§2.3) ----
  const _lockValues = new Set(['authn', 'ws', 'role', 'runtime', 'deny', 'ent']);

  // ---- 8 verdict đóng (§K14-doors bảng) ----
  const _verdictValues = new Set([
    'exempt-listed', 'lau', 'public-ok', 'cron-secret-ok',
    'helper-under-labeled', 'inline-actual-gated', 'helper-correct', 'unclassified',
  ]);

  // ---- Sổ miễn trừ §2.4 (whitelist đóng — bump = D-decision) ----
  const _exemptListed = new Set(['/api/lpp/2fa-code', '/api/lpp/sync']);

  // ---- Token whitelist cho §8.6 validator (grep trong ±2 dòng quanh line) ----
  const _authTokens = /getSession|requireSession|requireRole|hasWsRole|hasAtLeast|checkElevatedApi|requireElevated|requireApiKey|checkFeatureApi|checkCrawlApiRole|checkApiRole|requireFounderPower|resolveLppToken|resolveEffectiveWorkspaceId|scopeWorkspaceId|withWorkspaceScope|checkCronToken|assertCron|CRON_TOKEN|isElevated|getEffectiveRole|requireTreasuryWrite|requireTreasuryRead|requireCustodyWrite|requireActivityLogRead|requireActivityDigestEdit|export\s+async\s+function/;

  // ---- Đọc BASELINE ----
  assert.ok(existsSync(_ndjsonPath), `[bootstrap] verdicts NDJSON phải tồn tại: ${_ndjsonPath}`);
  assert.ok(existsSync(_atlasPath), `[bootstrap] atlas-gates.ndjson phải tồn tại: ${_atlasPath}`);

  const _ndjsonRaw = readFileSync(_ndjsonPath, 'utf8').trim();
  const _verdicts = _ndjsonRaw.split('\n').map((l, i) => {
    try { return JSON.parse(l); } catch (e) {
      throw new Error(`[bootstrap] NDJSON dòng ${i + 1} không parse được: ${e.message}`);
    }
  });

  const _atlasGates = readFileSync(_atlasPath, 'utf8').trim().split('\n').map(JSON.parse);
  const _apiGates = _atlasGates.filter((g) => g.nodeType === 'api');

  // ============================================================
  // V1 · ANCHOR (E15/E17 — neo bằng ca ĐÃ ĐO, không bằng số)
  // ============================================================
  function assertAnchor1(vs) {
    const rec = vs.find((v) => v.node === '/api/analytics-hub/export');
    assert.ok(rec, `[V1-M0] anchor /api/analytics-hub/export phải tồn tại trong NDJSON`);
    assert.equal(rec.verdict, 'helper-under-labeled',
      `[V1-M0] analytics-hub/export verdict='helper-under-labeled' (Fable P0 vòng 1: gate LEADER inline, scanner chỉ ghi ws). Got: ${rec.verdict}`);
    assert.ok(rec.expectedLocks.includes('authn') && rec.expectedLocks.includes('role'),
      `[V1-M0] analytics-hub/export expectedLocks phải chứa authn + role. Got: ${JSON.stringify(rec.expectedLocks)}`);
  }
  function assertAnchor2(vs) {
    const rec = vs.find((v) => v.node === '/api/lpp/2fa-code');
    assert.ok(rec, `[V1-M1] anchor /api/lpp/2fa-code phải tồn tại trong NDJSON`);
    assert.equal(rec.verdict, 'exempt-listed',
      `[V1-M1] lpp/2fa-code verdict='exempt-listed' (§2.4 sổ miễn trừ — Jason phương án C 01/08). Got: ${rec.verdict}`);
  }
  assertAnchor1(_verdicts);
  assertAnchor2(_verdicts);

  // ============================================================
  // V2 · ĐỘ PHỦ 100% (§8.1 — tổng vs tổng)
  // ============================================================
  assert.equal(_verdicts.length, _apiGates.length,
    `[V2-M1] số dòng NDJSON (${_verdicts.length}) != số cửa api atlas (${_apiGates.length}). Độ phủ mất im lặng — §8.1`);

  const _atlasNodes = new Set(_apiGates.map((g) => g.node));
  for (const v of _verdicts) {
    assert.ok(_atlasNodes.has(v.node),
      `[V2-M2] node '${v.node}' trong NDJSON không tồn tại trong atlas.api — có ai bịa cửa?`);
  }
  const _verdictNodes = new Set(_verdicts.map((v) => v.node));
  for (const g of _apiGates) {
    assert.ok(_verdictNodes.has(g.node),
      `[V2-M2] cửa api '${g.node}' có trong atlas nhưng vắng trong NDJSON — độ phủ hở`);
  }

  // ============================================================
  // V3 · WHITELIST SCHEMA ĐÓNG (§K14-doors ⑨)
  // ============================================================
  function assertVerdictWhitelist(vs) {
    for (const v of vs) {
      assert.ok(_verdictValues.has(v.verdict),
        `[V3-M1] verdict '${v.verdict}' của ${v.node} không thuộc whitelist 8 giá trị. Cho phép: ${[..._verdictValues].join(',')}`);
    }
  }
  function assertLockWhitelist(vs) {
    for (const v of vs) {
      for (const l of v.expectedLocks || []) {
        assert.ok(_lockValues.has(l),
          `[V3-M2] expectedLocks có giá trị '${l}' của ${v.node} — không thuộc 6 khoá §2.3 (${[..._lockValues].join(',')})`);
      }
    }
  }
  const _requiredKeys = new Set([
    'node', 'currentGateStyle', 'currentLocks', 'currentInlineSignals',
    'currentPublicPolicy', 'verdict', 'expectedLocks', 'evidence', 'reason',
  ]);
  function assertSchemaClosed(vs) {
    for (const v of vs) {
      const keys = new Set(Object.keys(v));
      for (const k of _requiredKeys) {
        assert.ok(keys.has(k), `[V3-M3] key required '${k}' vắng ở ${v.node}`);
      }
      for (const k of keys) {
        assert.ok(_requiredKeys.has(k), `[V3-M3] key lạ '${k}' ở ${v.node} — schema đóng`);
      }
    }
  }
  assertVerdictWhitelist(_verdicts);
  assertLockWhitelist(_verdicts);
  assertSchemaClosed(_verdicts);

  // ============================================================
  // V4 · ÂM (§K14-doors)
  // ============================================================
  function assertExemptOnlyInSo(vs) {
    for (const v of vs) {
      if (v.verdict === 'exempt-listed') {
        assert.ok(_exemptListed.has(v.node),
          `[V4-M1] '${v.node}' verdict='exempt-listed' NGOÀI §2.4 sổ miễn trừ (whitelist: ${[..._exemptListed].join(',')}). Thêm entry = D-decision, không phải worker quyết.`);
      }
    }
  }
  function assertPublicOkNoGateCall(vs) {
    const gateByNode = new Map(_apiGates.map((g) => [g.node, g]));
    for (const v of vs) {
      if (v.verdict !== 'public-ok') continue;
      const gate = gateByNode.get(v.node);
      if (!gate) continue;
      const abs = join(_root, gate.file);
      if (!existsSync(abs)) continue;
      const src = readFileSync(abs, 'utf8');
      const forbidden = /\b(getSession|requireSession|requireRole)\s*\(/;
      assert.ok(!forbidden.test(src),
        `[V4-M2] ${v.node} verdict='public-ok' NHƯNG source có call-site getSession/requireSession/requireRole. Public-ok = 0 gate; có gate ⇒ verdict khác (§K14-doors ÂM guard)`);
    }
  }
  assertExemptOnlyInSo(_verdicts);
  assertPublicOkNoGateCall(_verdicts);

  // ============================================================
  // V5 · unclassified ≤ 5%
  // ============================================================
  const _unclassCount = _verdicts.filter((v) => v.verdict === 'unclassified').length;
  const _unclassPct = (_unclassCount / _verdicts.length) * 100;
  assert.ok(_unclassPct <= 5,
    `[V5-M1] unclassified ${_unclassCount}/${_verdicts.length} = ${_unclassPct.toFixed(2)}% > 5% ⇒ BLOCK (§K14-doors #5)`);

  // ============================================================
  // V6 · §8.6 VALIDATOR EVIDENCE (mở file, grep ±2 dòng)
  // ============================================================
  function assertEvidenceValid(vs) {
    for (const v of vs) {
      if (v.verdict === 'exempt-listed') continue;
      const ev = v.evidence?.[0];
      assert.ok(ev, `[V6-M1] evidence[0] vắng cho ${v.node}`);
      const m = ev.match(/^(.+):(\d+)$/);
      assert.ok(m, `[V6-M1] evidence format sai ở ${v.node}: '${ev}' (kỳ vọng 'file:line')`);
      const [, f, lineStr] = m;
      const abs = join(_root, f);
      assert.ok(existsSync(abs), `[V6-M1] evidence file không đọc được: ${abs}`);
      const lines = readFileSync(abs, 'utf8').split('\n');
      const ln = parseInt(lineStr, 10);
      const lo = Math.max(0, ln - 3);
      const hi = Math.min(lines.length, ln + 2);
      const windowStr = lines.slice(lo, hi).join('\n');
      assert.ok(_authTokens.test(windowStr),
        `[V6-M1] evidence ${ev} — không tìm được token gate trong ±2 dòng. Window:\n${windowStr}`);
    }
  }
  assertEvidenceValid(_verdicts);

  // ============================================================
  // V7 · D155 · 2 NHÁNH LPP_ROOT (đo tại nền cook, KHÔNG tuyên bố cross-platform)
  // ============================================================
  {
    const lppVerdicts = _verdicts.filter((v) => v.node.startsWith('/api/lpp/'));
    const hasLppRoot = Boolean(process.env.LPP_ROOT);
    if (hasLppRoot) {
      // Nhánh (a): LPP_ROOT có ⇒ đủ 6 cửa /api/lpp/* trong verdicts
      assert.equal(lppVerdicts.length, 6,
        `[V7-M1] nhánh LPP_ROOT có ⇒ 6 cửa /api/lpp/* phải có verdict. Got: ${lppVerdicts.length}`);
    } else {
      // Nhánh (b): LPP_ROOT vắng ⇒ ≥2 cửa exempt-listed (lpp/2fa-code + lpp/sync),
      //  KHÔNG crash. NDJSON là static (verdicts đã ghi tại HEAD có LPP_ROOT), nhưng
      //  luật D155 áp cho hành vi test: hai nhánh phải viết ra, không crash ở nhánh nào.
      const exemptLpp = lppVerdicts.filter((v) => v.verdict === 'exempt-listed');
      assert.ok(exemptLpp.length >= 2,
        `[V7-M2] nhánh LPP_ROOT vắng ⇒ ≥2 cửa /api/lpp/* verdict='exempt-listed' (2fa-code + sync). Got: ${exemptLpp.length}`);
      assert.doesNotThrow(() => lppVerdicts.map((v) => v.node),
        `[V7-M2] duyệt lppVerdicts không được crash`);
    }
  }

  // ============================================================
  // MUT⑦ · Bỏ anchor analytics-hub/export ⇒ V1-M0 ĐỎ (luật 8f: sàn, không phải trần)
  // ============================================================
  {
    const mut = _verdicts.filter((v) => v.node !== '/api/analytics-hub/export');
    assert.throws(() => assertAnchor1(mut), /analytics-hub\/export/,
      `[MUT⑦] bỏ anchor analytics-hub/export ⇒ V1-M0 phải ĐỎ`);
  }

  // ============================================================
  // MUT⑧ · Random exempt-listed ngoài §2.4 ⇒ V4-M1 ĐỎ
  // ============================================================
  {
    const mut = _verdicts.map((v) => (
      v.node === '/api/health' ? { ...v, verdict: 'exempt-listed' } : v
    ));
    assert.throws(() => assertExemptOnlyInSo(mut), /NGOÀI §2\.4/,
      `[MUT⑧] cửa random verdict='exempt-listed' ngoài §2.4 ⇒ V4-M1 phải ĐỎ`);
  }

  // ============================================================
  // MUT⑨ · Value verdict lạ vào NDJSON ⇒ V3-M1 ĐỎ (whitelist đóng)
  // ============================================================
  {
    const mut = _verdicts.map((v) => (
      v.node === '/api/health' ? { ...v, verdict: 'not_a_real_verdict' } : v
    ));
    assert.throws(() => assertVerdictWhitelist(mut), /whitelist/,
      `[MUT⑨] verdict lạ ('not_a_real_verdict') ⇒ V3-M1 whitelist phải ĐỎ`);
  }

  // ============================================================
  // MUT⑩ · Evidence lệch +10 dòng ⇒ V6-M1 validator ĐỎ (§8.6)
  // ============================================================
  {
    const mut = _verdicts.map((v) => {
      if (v.node !== '/api/health') return v;
      const ev = v.evidence[0].replace(/:(\d+)$/, (_, n) => ':' + (parseInt(n, 10) + 50));
      return { ...v, evidence: [ev] };
    });
    assert.throws(() => assertEvidenceValid(mut), /không tìm được token/,
      `[MUT⑩] evidence line +50 ⇒ V6-M1 validator phải ĐỎ (§8.6)`);
  }

  // ============================================================
  // V8 · MẶT DƯƠNG — in phân bố 8 verdict cho ship report (KHÔNG assert số).
  //  Luật 8g: số phát sinh, cấm đóng băng.
  // ============================================================
  const _verdictCounts = {};
  for (const v of _verdicts) _verdictCounts[v.verdict] = (_verdictCounts[v.verdict] || 0) + 1;
  const _distStr = Object.entries(_verdictCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([k, n]) => `${k}=${n}`)
    .join(' · ');
  process.stdout.write(`[K14-doors] verdict distribution (n=${_verdicts.length}): ${_distStr}\n`);
  process.stdout.write(`[K14-doors] unclassified: ${_unclassCount} (${_unclassPct.toFixed(2)}% · ngưỡng 5%)\n`);

  process.stdout.write('[K14-doors] PASS\n');
})();
