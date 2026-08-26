// K14c classifier — filter edges by K14c domains (= atlas − K14a − K14b),
// classify to 5 verdicts (§K14-EVIDENCE V3, khuôn k14b-classify.mjs).
// Reads:
//   src/lib/pandora/atlas-edges.ndjson
//   plans/20260814-kien-toan-lkcrm/K14_DOORS_VERDICTS.ndjson
// Writes:
//   plans/20260814-kien-toan-lkcrm/K14_EDGES_c.ndjson
//   plans/20260814-kien-toan-lkcrm/K14_LAU_c.md
// GỐC RỄ 0 delta — chỉ ĐỌC nguồn, GHI 2 file (+ log stats).
// D263 · gate C4_DAT bằng domainFolderHasManyFiles (bê từ k14b).
// D153 · Plan A' · dedupe tất định theo edgeId (bê từ k14a:397-405).

import { readFileSync, writeFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { needleInCode } from './lib/strip-comments.mjs'; // D264

const __file = fileURLToPath(import.meta.url);
const ROOT = resolve(dirname(__file), '..'); // lucky-crm/

// D264 · cache source đã đọc để luật khớp-nguồn không đọc lại file mỗi cạnh.
const _srcCache = new Map();
function readSrc(fileRel) {
  if (_srcCache.has(fileRel)) return _srcCache.get(fileRel);
  let src = '';
  try {
    const abs = join(ROOT, fileRel);
    if (existsSync(abs) && statSync(abs).isFile()) src = readFileSync(abs, 'utf8');
  } catch { src = ''; }
  _srcCache.set(fileRel, src);
  return src;
}

// K14_OUT_DIR env override — guard fresh-test chạy vào tmpdir (khuôn atlas fresh-test).
const OUT_DIR      = process.env.K14_OUT_DIR || join(ROOT, 'plans/20260814-kien-toan-lkcrm');
const EDGES_NDJSON = join(ROOT, 'src/lib/pandora/atlas-edges.ndjson');
const DOORS_NDJSON = join(ROOT, 'plans/20260814-kien-toan-lkcrm/K14_DOORS_VERDICTS.ndjson');
const OUT_EDGES    = join(OUT_DIR, 'K14_EDGES_c.ndjson');
const OUT_LAU      = join(OUT_DIR, 'K14_LAU_c.md');

// ---------------- K14a & K14b domain sets (mirror k14a-classify.mjs:34 · k14b-classify.mjs:23) ----------------
const K14A_DOMAINS = new Set([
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
const K14B_DOMAINS = new Set([
  'scripts',
  'page:employees',
  'page:accounts',
  'page:strategy-matrix',
  'page:commission',
  'page:expenses',
  'page:cid-risk',
  'page:gamification',
  'page:dashboard',
  'page:reports',
  'page:security',
  'page:workspaces',
  'page:attendance',
  'page:kpi',
  'src/lib/offers',
  'src/lib/ai',
  'src/lib/alerts',
  'src/lib/dashboard',
  'src/lib/context-library',
  'src/lib/reports.ts',
  'src/lib/search.ts',
  'src/lib/widget-data.ts',
  'src/lib/rollup.ts',
  'src/lib/access.ts',
  'src/components/shell',
  'src/components/cockpit',
]);

// ---------------- domainOf — mirror scripts/pandora-atlas.mjs:1014-1032 ----------------
function domainOf(id, type) {
  if (type === 'script') {
    return id.startsWith('scripts/') ? 'scripts' : `script:${id}`;
  }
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

function hasDomainEntry(target, targetType) {
  if (targetType !== 'lib' && targetType !== 'component') return true;
  const parts = target.split('/');
  if (parts.length < 3) return true;
  const dir = parts.slice(0, 3).join('/');
  return (
    existsSync(join(ROOT, dir, 'index.ts')) ||
    existsSync(join(ROOT, dir, 'index.tsx')) ||
    existsSync(join(ROOT, dir, 'client.ts')) ||
    existsSync(join(ROOT, dir, 'client.tsx'))
  );
}

// D263 · C4_DAT nêu cái giá "phải biết chi tiết bên trong <miền>" chỉ đúng khi
// miền đích thực sự là THƯ MỤC có NHIỀU HƠN MỘT file. File trần và thư mục
// 1 file KHÔNG có "bên trong" nào để phải biết ⇒ không phải ứng viên C4_DAT.
const _domainFileCountCache = new Map();
function domainFolderHasManyFiles(target, targetType) {
  if (targetType !== 'lib' && targetType !== 'component') return false;
  const parts = target.split('/');
  if (parts.length < 3) return false;
  const dir = parts.slice(0, 3).join('/');
  if (_domainFileCountCache.has(dir)) return _domainFileCountCache.get(dir);
  const abs = join(ROOT, dir);
  let manyFiles = false;
  try {
    if (existsSync(abs) && statSync(abs).isDirectory()) {
      const files = readdirSync(abs).filter((n) => /\.(ts|tsx|js|jsx|mjs)$/.test(n));
      manyFiles = files.length > 1;
    }
  } catch { manyFiles = false; }
  _domainFileCountCache.set(dir, manyFiles);
  return manyFiles;
}

// ---------------- Load nguồn ----------------
function readNdjson(path) {
  return readFileSync(path, 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0)
    .map((l) => JSON.parse(l));
}

const allEdges = readNdjson(EDGES_NDJSON);
const doorsList = readNdjson(DOORS_NDJSON);
const doorsByNode = new Map();
for (const d of doorsList) doorsByNode.set(d.node, d);

// ---------------- Filter K14c — complement of (K14a ∪ K14b) ----------------
// Cách complement: nếu tương lai atlas thêm miền mới, rổ C tự bắt — sẽ không
// bỏ sót. Ngược lại, thêm miền vào A hoặc B là quyết định kiến trúc riêng.
const k14cEdges = [];
const k14cDomains = new Set();
for (const e of allEdges) {
  if (e.kind === 'boundary') continue; // MASTER phán · N2
  const d = domainOf(e.from, e.fromType);
  if (K14A_DOMAINS.has(d)) continue;
  if (K14B_DOMAINS.has(d)) continue;
  k14cDomains.add(d);
  k14cEdges.push(e);
}

// ---------------- Classify ----------------
function fileLine(file, line) { return `${file}:${line}`; }

function apiRouteFile(apiId) {
  const parts = apiId.replace(/^\//, '').split('/');
  const dir = join('src', 'app', ...parts);
  const candidates = ['route.ts', 'route.tsx'];
  for (const c of candidates) {
    const p = join(ROOT, dir, c);
    if (existsSync(p)) return `${dir}/${c}`.replace(/\\/g, '/');
  }
  return null;
}

function pageFileFromId(pageId) {
  const clean = pageId.replace(/^\//, '');
  const guesses = [
    `src/app/(dash)/${clean}/page.tsx`,
    `src/app/(root)/${clean}/page.tsx`,
    `src/app/${clean}/page.tsx`,
    `src/app/(auth)/${clean}/page.tsx`,
    `src/app/(top)/${clean}/page.tsx`,
  ];
  for (const g of guesses) {
    if (existsSync(join(ROOT, g))) return g;
  }
  return null;
}

// ---------------- Rule packs ----------------
const TRAI_LUAT_RULES = {
  LIB_KNOWS_SLUG:   'R-lib-no-slug@2026-08-19',
  ROUTE_IMPORT_CROSS_COMPONENTS: 'R-route-no-cross-components@2026-08-19',
  LIB_HARDCODES_ENDPOINT:        'R-lib-no-hardcoded-endpoint@2026-08-19',
  LIB_IMPORTS_ROUTE_LAYER:       'R-lib-no-import-from-app@2026-08-19',
};

function isLibFromRoute(fromPath) { return fromPath.startsWith('src/lib/'); }
function isRouteFile(p) { return p.startsWith('src/app/'); }
function routeGroupSegAfterApp(p) {
  const parts = p.split('/');
  if (parts[0] !== 'src' || parts[1] !== 'app') return null;
  return parts.slice(2);
}

function classify(edge, evidenceCache) {
  const { from, fromType, to, toType, kind } = edge;
  const edgeId = `${from}|${kind}|${to}`;

  // ---- (2) TRÁI LUẬT ----
  if (kind === 'import') {
    if (fromType === 'lib' && isRouteFile(to)) {
      const ln = evidenceCache.line(from, to);
      return {
        edgeId, from, fromType, to, toType, kind,
        verdict: 'trai-luat',
        reason: 'lib import từ tầng route (src/app/**) — §6.1 CẤM lib biết slug trang',
        evidence: [fileLine(from, ln)],
        ruleRef: TRAI_LUAT_RULES.LIB_IMPORTS_ROUTE_LAYER,
      };
    }
    if (isRouteFile(from) && isRouteFile(to)) {
      const fromSegs = routeGroupSegAfterApp(from);
      const toSegs = routeGroupSegAfterApp(to);
      if (fromSegs && toSegs && toSegs.some((s) => s === '_components')) {
        const fRoute = fromSegs.filter((s) => !/^\(.+\)$/.test(s))[0];
        const tRoute = toSegs.filter((s) => !/^\(.+\)$/.test(s))[0];
        if (fRoute && tRoute && fRoute !== tRoute) {
          const ln = evidenceCache.line(from, to);
          return {
            edgeId, from, fromType, to, toType, kind,
            verdict: 'trai-luat',
            reason: `route ${fRoute} import chéo _components/ của route ${tRoute} — §6.1 CẤM`,
            evidence: [fileLine(from, ln)],
            ruleRef: TRAI_LUAT_RULES.ROUTE_IMPORT_CROSS_COMPONENTS,
          };
        }
      }
    }
  }

  if (kind === 'http' && isLibFromRoute(from)) {
    // D264 · verify URL xuất hiện trong MÃ THẬT (không phải comment) trước
    // khi bắn trai-luat. Bằng chứng lịch sử: job-registry.ts:5,46,60,67,69,78
    // sáu comment nhắc /api/cron/tick khiến atlas sinh edge http; luật cũ
    // bắn trai-luat oan (26/08 · phán MASTER).
    if (needleInCode(readSrc(from), to)) {
      const ln = evidenceCache.line(from, to);
      return {
        edgeId, from, fromType, to, toType, kind,
        verdict: 'trai-luat',
        reason: 'lib gõ endpoint /api/... trong logic — §5/§6 endpoint phải khai TẠI MIỀN, không rải trong lib',
        evidence: [fileLine(from, ln)],
        ruleRef: TRAI_LUAT_RULES.LIB_HARDCODES_ENDPOINT,
      };
    }
    // URL chỉ trong comment ⇒ không phải trai-luat, chạy tiếp tới default.
  }

  // ---- (1) LẬU ứng viên — HTTP tới cửa helper-under-labeled ----
  let candidateLau = false;
  if (kind === 'http' && toType === 'api') {
    const door = doorsByNode.get(to);
    if (door && door.verdict === 'helper-under-labeled') {
      candidateLau = true;
    }
  }

  // ---- (4) ĐẮT · D263 gate ----
  if (kind === 'import' && fromType !== toType && (toType === 'lib' || toType === 'component')) {
    const fromDom = domainOf(from, fromType);
    const toDom = domainOf(to, toType);
    if (fromDom !== toDom && domainFolderHasManyFiles(to, toType) && !hasDomainEntry(to, toType)) {
      const ln = evidenceCache.line(from, to);
      return {
        edgeId, from, fromType, to, toType, kind,
        verdict: 'dat',
        reason: `import chéo miền ${fromDom} → ${toDom} vào file KHÔNG có cửa vào (index.ts/client.ts) — giá: biết chi tiết bên trong ${toDom}`,
        evidence: [fileLine(from, ln)],
      };
    }
  }
  if (kind === 'import' && fromType === 'lib' && toType === 'lib') {
    const fromDom = domainOf(from, fromType);
    const toDom = domainOf(to, toType);
    if (fromDom !== toDom && domainFolderHasManyFiles(to, toType) && !hasDomainEntry(to, toType)) {
      const ln = evidenceCache.line(from, to);
      return {
        edgeId, from, fromType, to, toType, kind,
        verdict: 'dat',
        reason: `lib chéo miền ${fromDom} → ${toDom} vào file KHÔNG có cửa vào — chép chi tiết bên trong ${toDom}`,
        evidence: [fileLine(from, ln)],
      };
    }
  }

  // ---- (5) HỢP LỆ / candidate LẬU ghi 'dat' nếu có ----
  if (candidateLau) {
    const ln = evidenceCache.line(from, to);
    return {
      edgeId, from, fromType, to, toType, kind,
      verdict: 'dat',
      reason: `HTTP tới cửa ${to} verdict K14-doors=helper-under-labeled (ứng viên LẬU — MASTER triage §3.2)`,
      evidence: [fileLine(from, ln)],
    };
  }

  const ln = evidenceCache.line(from, to);
  return {
    edgeId, from, fromType, to, toType, kind,
    verdict: 'hop-le',
    reason: `${kind} same-flow — mặc định lành (không match mẫu §5/§6/§3.2)`,
    evidence: [fileLine(from, ln)],
  };
}

// ---------------- Evidence line resolver ----------------
class EvidenceCache {
  constructor() { this.pageFileMap = new Map(); this.apiFileMap = new Map(); }
  fromFile(fromId, fromType) {
    if (fromType === 'lib' || fromType === 'component' || fromType === 'script') return fromId;
    if (fromType === 'page') {
      if (this.pageFileMap.has(fromId)) return this.pageFileMap.get(fromId);
      const f = pageFileFromId(fromId);
      this.pageFileMap.set(fromId, f || fromId);
      return f || fromId;
    }
    if (fromType === 'api') {
      if (this.apiFileMap.has(fromId)) return this.apiFileMap.get(fromId);
      const f = apiRouteFile(fromId);
      this.apiFileMap.set(fromId, f || fromId);
      return f || fromId;
    }
    return fromId;
  }
  tokenFor(to, toType) {
    if (toType === 'model') return to;
    if (toType === 'api') {
      const parts = to.split('/').filter(Boolean);
      return parts[parts.length - 1] || to;
    }
    const parts = to.split('/');
    const last = parts[parts.length - 1] || to;
    return last.replace(/\.(tsx?|mjs|mts|jsx?)$/, '');
  }
  line() { return 1; }
}

function listCoLocated(dirRel, maxFiles = 40) {
  const abs = join(ROOT, dirRel);
  if (!existsSync(abs)) return [];
  const out = [];
  const seen = new Set();
  function walk(cur) {
    if (out.length >= maxFiles) return;
    let items;
    try { items = readdirSync(cur); } catch { return; }
    for (const it of items) {
      const p = join(cur, it);
      let s; try { s = statSync(p); } catch { continue; }
      if (s.isDirectory()) {
        if (/^\(.+\)$/.test(it)) continue;
        walk(p);
      } else if (/\.(tsx?|mjs|mts|jsx?)$/.test(it)) {
        const rel = p.replace(ROOT, '').replace(/\\/g, '/').replace(/^\//, '');
        if (!seen.has(rel)) { seen.add(rel); out.push(rel); }
      }
    }
  }
  walk(abs);
  return out;
}

function resolveEvidence(edge, cache) {
  const file = cache.fromFile(edge.from, edge.fromType);
  const token = cache.tokenFor(edge.to, edge.toType);
  const abs = join(ROOT, file);
  if (!existsSync(abs)) return `${file}:1`;
  const tries = [token, edge.to];
  if (edge.toType === 'model') {
    tries.push(token.charAt(0).toLowerCase() + token.slice(1));
  }
  if (edge.kind === 'http') {
    tries.push(edge.to.replace(/^\/api\//, ''));
  }
  const _find = (src, t) => {
    let idx = src.findIndex((l) => l.includes(t));
    if (idx >= 0) return idx;
    const tl = t.toLowerCase();
    idx = src.findIndex((l) => l.toLowerCase().includes(tl));
    return idx;
  };
  try {
    const src = readFileSync(abs, 'utf8').split(/\r?\n/);
    for (const t of tries) {
      const idx = _find(src, t);
      if (idx >= 0) return `${file}:${idx + 1}`;
    }
  } catch { /* fallthrough */ }
  if (edge.fromType === 'page') {
    const dir = file.replace(/\/page\.tsx$/, '');
    for (const rel of listCoLocated(dir)) {
      try {
        const src = readFileSync(join(ROOT, rel), 'utf8').split(/\r?\n/);
        for (const t of tries) {
          const idx = _find(src, t);
          if (idx >= 0) return `${rel}:${idx + 1}`;
        }
      } catch { /* skip */ }
    }
  }
  if (edge.fromType === 'api') {
    const dir = file.replace(/\/route\.(ts|tsx)$/, '');
    for (const rel of listCoLocated(dir)) {
      try {
        const src = readFileSync(join(ROOT, rel), 'utf8').split(/\r?\n/);
        for (const t of tries) {
          const idx = _find(src, t);
          if (idx >= 0) return `${rel}:${idx + 1}`;
        }
      } catch { /* skip */ }
    }
  }
  return `${file}:1`;
}

// ---------------- Run ----------------
const t0 = Date.now();
const cache = new EvidenceCache();
const results = [];
const pilotTimes = [];

for (let i = 0; i < k14cEdges.length; i++) {
  const e = k14cEdges[i];
  const tStart = Date.now();
  const evCache = { line: () => 1 };
  const rec = classify(e, evCache);
  rec.evidence = [resolveEvidence(e, cache)];
  results.push(rec);
  if (i < 50) pilotTimes.push(Date.now() - tStart);
}

// ---------------- Write NDJSON ----------------
// D153 · Plan A' · dedupe tất định theo edgeId (bê từ k14a-classify.mjs:397-405).
const _seenEdgeIds = new Set();
const dedupedResults = [];
for (const r of results) {
  if (_seenEdgeIds.has(r.edgeId)) continue;
  _seenEdgeIds.add(r.edgeId);
  dedupedResults.push(r);
}
const _dupeCount = results.length - dedupedResults.length;
if (_dupeCount > 0) console.log(`  Dedupe: ${results.length} → ${dedupedResults.length} (loại ${_dupeCount} trùng edgeId)`);

const lines = dedupedResults.map((r) => {
  const base = {
    edgeId: r.edgeId,
    from: r.from,
    fromType: r.fromType,
    to: r.to,
    toType: r.toType,
    kind: r.kind,
    verdict: r.verdict,
    reason: r.reason,
    evidence: r.evidence,
  };
  if (r.verdict === 'trai-luat') base.ruleRef = r.ruleRef;
  return JSON.stringify(base);
});
writeFileSync(OUT_EDGES, lines.join('\n') + '\n', 'utf8');

// ---------------- Write LAU markdown ----------------
const lauCandidates = results.filter((r) => {
  if (r.kind !== 'http' || r.toType !== 'api') return false;
  const d = doorsByNode.get(r.to);
  return d && d.verdict === 'helper-under-labeled';
});

const dedupedByTo = new Map();
for (const r of lauCandidates) {
  if (!dedupedByTo.has(r.to)) dedupedByTo.set(r.to, []);
  dedupedByTo.get(r.to).push(r);
}

const lauMd = [];
lauMd.push(`# K14_LAU_c — ỨNG VIÊN LẬU rổ c · sinh lại tại HEAD hiện tại`);
lauMd.push('');
lauMd.push(`- Rổ K14c · complement(K14a ∪ K14b) · ${k14cDomains.size} miền · ${k14cEdges.length} cạnh scan (kind ≠ boundary)`);
lauMd.push(`- Ứng viên LẬU máy-flag: **${lauCandidates.length}** cạnh (unique target: ${dedupedByTo.size})`);
lauMd.push('');
lauMd.push('> **Giao thức §3.2:** đầu ra của phép trừ máy là ỨNG VIÊN LẬU, KHÔNG phải LẬU. Chủ cửa mở cửa thật đọc rồi mới xác nhận. Đối chiếu memory `project_kt_k14_doors_shipped` (N3): 70/76 `helper-under-labeled` là scanner-nợ (K14z bump `HELPER_LOCKS`), 6 là lỗ THẬT. Danh sách 6 lỗ nằm ở `K14_LAU_doors.md` workspace-root (ngoài worktree cook) — MASTER triage.');
lauMd.push('');
if (lauCandidates.length === 0) {
  lauMd.push('_0 ứng viên LẬU máy-flag; K14-audit hợp nhất cần chủ cửa đọc thật (§3.2)._');
} else {
  lauMd.push('## Ứng viên (nhóm theo cửa đích)');
  lauMd.push('');
  let i = 0;
  for (const [to, entries] of dedupedByTo) {
    i++;
    const door = doorsByNode.get(to);
    lauMd.push(`### ${i}. \`${to}\``);
    lauMd.push('');
    lauMd.push(`- **Doors verdict:** \`${door.verdict}\``);
    lauMd.push(`- **expectedLocks:** \`${JSON.stringify(door.expectedLocks || [])}\``);
    lauMd.push(`- **currentLocks:** \`${JSON.stringify(door.currentLocks || [])}\``);
    lauMd.push(`- **Doors reason:** ${door.reason || '(không có)'}`);
    lauMd.push(`- **Số cạnh chỉ vào cửa này (rổ K14c):** ${entries.length}`);
    lauMd.push(`- **Nguồn (mẫu):**`);
    for (const r of entries.slice(0, 5)) lauMd.push(`  - \`${r.from}\` (${r.fromType}) → \`${to}\` — ${r.evidence[0]}`);
    if (entries.length > 5) lauMd.push(`  - _… + ${entries.length - 5} cạnh nữa_`);
    lauMd.push('');
    lauMd.push('- **Hậu quả cụ thể nếu bị khai thác (§3.2):**');
    lauMd.push(`  - Nếu cửa \`${to}\` là 1 trong 6 lỗ THẬT (K14-doors) mà không gác đủ ${JSON.stringify(door.expectedLocks || [])} ⇒ caller trong rổ c (page/lib/component) có thể gọi thẳng, bỏ qua kiểm role/ws đáng lẽ. Trường hợp xấu nhất: rò rỉ dữ liệu workspace khác, hoặc leo thang từ STAFF sang FOUNDER/SYSTEM.`);
    lauMd.push(`  - Nếu cửa là scanner-nợ (70/76) ⇒ 0 ảnh hưởng runtime; K14z bump \`HELPER_LOCKS\` là đủ.`);
    lauMd.push('');
    lauMd.push('- **Cần MASTER triage — ba lối ra §3.2:**');
    lauMd.push('  - (a) mở hotfix K14-hf-<x>: bổ sung helper cưỡng chế cho cửa');
    lauMd.push('  - (b) ghi vào sổ miễn trừ §2.4 (kèm D-number)');
    lauMd.push('  - (c) hạ cấp: cập nhật `HELPER_LOCKS` scanner (K14z)');
    lauMd.push('');
  }
}

writeFileSync(OUT_LAU, lauMd.join('\n'), 'utf8');

// ---------------- Stats ----------------
const dist = {};
for (const r of dedupedResults) dist[r.verdict] = (dist[r.verdict] || 0) + 1;
const elapsedMs = Date.now() - t0;
const pilotAvgSec = pilotTimes.length ? (pilotTimes.reduce((a, b) => a + b, 0) / pilotTimes.length / 1000).toFixed(4) : 0;

console.log(`K14c classify — complement(K14a ∪ K14b)`);
console.log(`  Total atlas edges: ${allEdges.length}`);
console.log(`  K14c edges (non-boundary): ${k14cEdges.length}   miền: ${k14cDomains.size}`);
console.log(`  After dedupe:      ${dedupedResults.length}`);
console.log(`  Distribution:`);
for (const k of ['lau', 'trai-luat', 'ngo-cut', 'dat', 'hop-le']) {
  console.log(`    ${k.padEnd(12)}: ${dist[k] || 0}`);
}
console.log(`  Lau candidates (in K14_LAU_c.md, NDJSON verdict='dat'): ${lauCandidates.length}`);
console.log(`  Pilot 50 first edges: avg ${pilotAvgSec}s/edge`);
console.log(`  Elapsed total: ${(elapsedMs / 1000).toFixed(2)}s`);
console.log(`  Wrote: ${OUT_EDGES}`);
console.log(`  Wrote: ${OUT_LAU}`);
