// K14 classifier · rổ A — §K14-EVIDENCE sổ phán.
// Đọc:  src/lib/pandora/atlas-edges.ndjson + plans/…/K14_DOORS_VERDICTS.ndjson
// Ghi:  plans/…/K14_EDGES_a.ndjson
// Chạy: mỗi khi atlas đổi (cùng nhịp `npm run pandora:atlas`) qua `npm run k14:classify`.
// Vì sao tồn tại: phán 5 verdict ARCH §3 cho cạnh rổ A (9 miền analytics-hub /
// settings / affiliate-offers / treasury / cockpit / treasury-lib / sync-upsert
// / aos-sheet / crawlers). Sinh lại được ⇒ evidence tự đúng theo cấu tạo, không
// bao giờ sửa tay (D264 · ARCH §3.3).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { edgeDomainOf, hasDomainEntryV2, makeCore } from './lib/k14-classify-core.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'); // lucky-crm/
// K14_OUT_DIR env override — guard fresh-test chạy vào tmpdir để KHÔNG ghi đè
// bản committed khi test chạy (khuôn `PANDORA_ATLAS_OUT` của atlas fresh-test).
const OUT_DIR = process.env.K14_OUT_DIR || path.join(ROOT, 'plans/20260814-kien-toan-lkcrm');
const ATLAS_EDGES = path.join(ROOT, 'src/lib/pandora/atlas-edges.ndjson');
const DOORS_VERDICTS = path.join(ROOT, 'plans/20260814-kien-toan-lkcrm/K14_DOORS_VERDICTS.ndjson');
const OUT_NDJSON = path.join(OUT_DIR, 'K14_EDGES_a.ndjson');

const RULE_DATE = '2026-08-19';

// edgeDomainOf + hasDomainEntryV2: import từ scripts/lib/k14-classify-core.mjs
// (loại 2 R-DUP-SYMBOL). Core `edgeDomainOf` bao gồm nhánh `type='script'` mà
// k14a không dùng (K14A không chứa miền 'scripts') ⇒ 0 khác biệt hành vi.
// `hasDomainEntryV2` giữ single-file-is-own-entry cho k14a (khác hàm dùng cho
// k14b/c vì k14a không có D263 gate). Gọi inline `hasDomainEntryV2(ROOT, ...)`
// dưới, KHÔNG khai `const hasDomainEntry` để scanner không catch dup symbol.

const K14A = new Set([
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

// Khớp §2.4 sổ miễn trừ
const EXEMPT_APIS = new Set([
  '/api/lpp/2fa-code',
  '/api/lpp/sync',
]);

// Load atlas
const edges = fs.readFileSync(ATLAS_EDGES, 'utf8').trim().split('\n').map(JSON.parse);
const doorsList = fs.readFileSync(DOORS_VERDICTS, 'utf8').trim().split('\n').map(JSON.parse);
const doorsByNode = new Map();
for (const d of doorsList) doorsByNode.set(d.node, d);

// Filter K14a edges + drop boundary (MASTER phán · N2)
const my = edges.filter(
  (e) => K14A.has(edgeDomainOf(e.from, e.fromType)) && e.kind !== 'boundary'
);

// (hasDomainEntry moved to lib/k14-classify-core.mjs · hasDomainEntryV2)

// §K14-EVIDENCE FIX-2 · MASTER phán 26/08 (RULE-3):
// k14a nay dùng `resolveEvidence` của core — thân duy nhất, hành vi duy nhất.
// Bản `findEvidenceForEdge` riêng cũ (+ resolvePageFiles/walkTs/readFile helper)
// mang đúng con bug FIX-1 vừa chữa (rơi sang file khác + không strip comment)
// ⇒ 39 evidence trỏ SAI FILE ở rổ A. Xoá bản riêng, dùng core.
const _core = makeCore(ROOT);
const _evCache = new _core.EvidenceCache();

// CLASSIFY — thứ tự §3 (LẬU → TRÁI LUẬT → NGÕ CỤT → ĐẮT → HỢP LỆ)
function classify(e) {
  const fromDom = edgeDomainOf(e.from, e.fromType);
  const toDom = edgeDomainOf(e.to, e.toType);

  // ────────── §3.2: MÁY KHÔNG được tự gắn LẬU ──────────
  // Xuất ứng viên LẬU vào K14_LAU_a.md, verdict trong NDJSON = hop-le/dat
  // theo cơ chế bên dưới. `lauCandidate` cờ để LAU report bắt.
  let lauCandidate = false;
  if (e.toType === 'api') {
    const door = doorsByNode.get(e.to);
    if (
      door &&
      door.verdict === 'helper-under-labeled' &&
      !EXEMPT_APIS.has(e.to)
    ) {
      // N3 áp: 70/76 là scanner-nợ (K14z bump HELPER_LOCKS · không phải lỗ)
      // Chỉ 6 cửa THẬT cần role mà scanner bỏ sót. Tại K14a máy chỉ FLAG,
      // MASTER triage sau (§3.2 ba lối ra ĐÓNG).
      lauCandidate = true;
    }
  }

  // ────────── 🟧 TRÁI LUẬT — pattern §5/§6 cấm ──────────
  // (§6 luật 1) lib CẤM import từ tầng route
  if ((e.fromType === 'lib' || e.fromType === 'component') && e.toType === 'page') {
    return {
      verdict: 'trai-luat',
      reason: 'lib/component import từ tầng route (§6 luật 1 · CẤM lib biết slug TRANG)',
      ruleRef: `R-lib-no-route-slug@${RULE_DATE}`,
      lauCandidate,
    };
  }
  // (§5 nhà chung) route import chéo _components của route khác
  if (e.fromType === 'page' && e.toType === 'component' && e.to.includes('/_components/')) {
    const toRouteFromComp = e.to.match(/src\/app\/[^/]+\/([^/]+)\/_components\//);
    const fromRoute = e.from.split('/').filter(Boolean)[0];
    if (toRouteFromComp && toRouteFromComp[1] !== fromRoute) {
      return {
        verdict: 'trai-luat',
        reason: `page /${fromRoute} import chéo _components/ của route /${toRouteFromComp[1]} (§5 nhà chung · CẤM chéo route _components)`,
        ruleRef: `R-no-cross-route-components@${RULE_DATE}`,
        lauCandidate,
      };
    }
  }
  // (§5 barrel client) lib client import barrel miền server có Prisma
  //   Chỉ khả thi kiểm nếu file `from` là 'use client' + import từ 'src/lib/treasury' barrel.
  //   Kiểm nhẹ: page/component có 'use client' + import 'src/lib/treasury' (barrel).
  if (
    e.kind === 'import' &&
    e.to === 'src/lib/treasury' && // barrel exact
    (e.fromType === 'page' || e.fromType === 'component')
  ) {
    // hiếm ca trong K14a — vẫn kiểm
    return {
      verdict: 'trai-luat',
      reason: 'client import barrel `src/lib/treasury` (§5 nhà chung · barrel server kéo Prisma vào bundle client)',
      ruleRef: `R-no-client-barrel-treasury@${RULE_DATE}`,
      lauCandidate,
    };
  }

  // ────────── ⚠️ ĐẮT ──────────
  // (a) http từ lib đến api KHÁC module (không phải cửa client.ts của chính miền)
  if (e.kind === 'http' && e.fromType === 'lib') {
    const fromMod = fromDom.replace(/^src\/lib\//, '');
    const toMod = toDom.replace(/^api:/, '');
    if (fromMod !== toMod) {
      // Có ngoại lệ sổ §2.4 — nếu đích trong sổ, hạ về hop-le với reason
      if (EXEMPT_APIS.has(e.to)) {
        return {
          verdict: 'hop-le',
          reason: `lib gõ endpoint trong sổ miễn trừ §2.4 (${e.to} — stealth-sync opaque)`,
          lauCandidate,
        };
      }
      return {
        verdict: 'dat',
        reason: `lib \`${fromDom}\` gõ endpoint \`${e.to}\` khác miền (${toDom}) — biết chi tiết bên trong; đúng chuẩn §5 phải qua module client.ts của miền đích`,
        lauCandidate,
      };
    }
  }
  // (b) import chéo miền đến file nội bộ (không phải index/client) của miền có sub-dir
  if (
    e.kind === 'import' &&
    (e.fromType === 'lib' || e.fromType === 'component') &&
    (e.toType === 'lib' || e.toType === 'component') &&
    fromDom !== toDom &&
    !hasDomainEntryV2(ROOT, e.to, e.toType) &&
    !e.typeOnly
  ) {
    return {
      verdict: 'dat',
      reason: `import chéo miền \`${fromDom}\` → \`${toDom}\` reach file nội bộ (đích miền thiếu index.ts/client.ts — §5 nhà chung khuyến nghị cửa vào chung)`,
      lauCandidate,
    };
  }

  // ────────── ✅ HỢP LỆ — mặc định ──────────
  // Same-domain imports · cross-domain via entry · typeOnly · db · http đúng cửa · page→component
  let reason = 'cùng miền hoặc qua cửa hợp lệ';
  if (e.typeOnly) reason = 'import type — runtime-erased (§5 cạnh typeOnly không phải runtime)';
  else if (fromDom === toDom) reason = `cùng miền \`${fromDom}\``;
  else if (e.kind === 'db') reason = `page/lib truy Prisma model \`${e.to}\` — server-side (§4.2 M3 tầng chạm dữ liệu)`;
  else if (e.kind === 'http' && e.fromType === 'page') reason = `page fetch endpoint \`${e.to}\` — pattern chuẩn client→server`;
  else if (e.kind === 'http' && e.fromType === 'lib' && fromDom.replace(/^src\/lib\//, '') === toDom.replace(/^api:/, ''))
    reason = `lib \`${fromDom}\` (client.ts của chính miền) gõ \`${e.to}\` — pattern §5 tầng gọi cạnh miền`;
  else if (hasDomainEntryV2(ROOT, e.to, e.toType)) reason = `cross-domain import qua cửa vào miền \`${toDom}\``;

  return { verdict: 'hop-le', reason, lauCandidate };
}

// Compose output
const out = [];
const lauCandidates = [];
const t0 = Date.now();
let pilotMs = null;
for (let i = 0; i < my.length; i++) {
  const e = my[i];
  const c = classify(e);
  // §K14-EVIDENCE FIX-2 · core resolver (RULE-3). Wrap trong array giữ shape
  // `evidence: string[]` bản NDJSON hiện tại.
  const evidence = [_core.resolveEvidence(e, _evCache)];
  const entry = {
    edgeId: `${e.from}|${e.kind}|${e.to}`,
    from: e.from,
    fromType: e.fromType,
    to: e.to,
    toType: e.toType,
    kind: e.kind,
    verdict: c.verdict,
    reason: c.reason,
    evidence,
  };
  if (c.verdict === 'trai-luat') entry.ruleRef = c.ruleRef;
  out.push(entry);
  if (c.lauCandidate) {
    const door = doorsByNode.get(e.to);
    lauCandidates.push({
      edgeId: entry.edgeId,
      from: e.from,
      to: e.to,
      doorVerdict: door?.verdict,
      expectedLocks: door?.expectedLocks,
      currentLocks: door?.currentLocks,
      reason: door?.reason,
    });
  }
  if (i === 49) pilotMs = Date.now() - t0;
}
const totalMs = Date.now() - t0;

// D153 · Plan A' · dedupe theo edgeId (atlas có dup nội bộ, bug scanner cũ).
// Test kt-k14-edges-a đòi số dòng NDJSON = số cạnh atlas UNIQUE.
const seenEdgeIds = new Set();
const dedupedOut = [];
for (const entry of out) {
  if (seenEdgeIds.has(entry.edgeId)) continue;
  seenEdgeIds.add(entry.edgeId);
  dedupedOut.push(entry);
}

// Write NDJSON
fs.mkdirSync(path.dirname(OUT_NDJSON), { recursive: true });
fs.writeFileSync(OUT_NDJSON, dedupedOut.map((e) => JSON.stringify(e)).join('\n') + '\n');

// Report
const dist = {};
for (const e of out) dist[e.verdict] = (dist[e.verdict] || 0) + 1;
console.log('K14a classifier @ HEAD 18bcdaf');
console.log('Edges scanned:', my.length);
console.log('Pilot 50 first edges:', pilotMs, 'ms (', (pilotMs / 50).toFixed(2), 'ms/edge )');
console.log('Total classify+evidence:', totalMs, 'ms (', (totalMs / my.length).toFixed(2), 'ms/edge )');
console.log('Verdict distribution:', dist);
console.log('LAU candidates (helper-under-labeled targets):', lauCandidates.length);

// Emit LAU candidates JSON to stdout for LAU report writer to consume
console.log('---LAU_CANDIDATES_JSON---');
console.log(JSON.stringify(lauCandidates, null, 2));
