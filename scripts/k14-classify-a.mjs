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

const __file = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(__file), '..'); // lucky-crm/  (khuôn k14b · V1 hạ khỏi process.cwd())
// K14_OUT_DIR env override — guard fresh-test chạy vào tmpdir để KHÔNG ghi đè
// bản committed khi test chạy (khuôn `PANDORA_ATLAS_OUT` của atlas fresh-test).
const OUT_DIR = process.env.K14_OUT_DIR || path.join(ROOT, 'plans/20260814-kien-toan-lkcrm');
const ATLAS_EDGES = path.join(ROOT, 'src/lib/pandora/atlas-edges.ndjson');
const DOORS_VERDICTS = path.join(ROOT, 'plans/20260814-kien-toan-lkcrm/K14_DOORS_VERDICTS.ndjson');
const OUT_NDJSON = path.join(OUT_DIR, 'K14_EDGES_a.ndjson');

const RULE_DATE = '2026-08-19';

// khớp scripts/pandora-atlas.mjs:1014-1032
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
  (e) => K14A.has(domainOf(e.from, e.fromType)) && e.kind !== 'boundary'
);

// hasDomainEntry v2: single-file lib is its own entry
function hasDomainEntry(target, targetType) {
  if (targetType !== 'lib' && targetType !== 'component') return true;
  const parts = target.split('/');
  if (parts.length < 3) return true;
  // Single-file lib (parts.length === 3) IS its own entry (đích trực tiếp là file)
  if (parts.length === 3) return true;
  const dir = parts.slice(0, 3).join('/');
  const bases = ['index.ts', 'index.tsx', 'client.ts', 'client.tsx'];
  return bases.some((b) => fs.existsSync(path.join(ROOT, dir, b)));
}

// Evidence extractor — trả file:line cho `from` grep token cuối của `to`
const fileCache = new Map();
function readFile(p) {
  if (fileCache.has(p)) return fileCache.get(p);
  try {
    const t = fs.readFileSync(path.join(ROOT, p), 'utf8');
    fileCache.set(p, t);
    return t;
  } catch {
    fileCache.set(p, null);
    return null;
  }
}

// Cho page id `/foo/bar`, tìm file trang thật (page.tsx / layout.tsx)
function resolvePageFile(pageId) {
  const seg = pageId === '/' ? '' : pageId.replace(/^\//, '');
  const base = path.join('src', 'app', '(dash)', seg);
  const cands = ['page.tsx', 'page.ts', 'layout.tsx', 'layout.ts'];
  for (const c of cands) {
    const p = path.join(base, c);
    if (fs.existsSync(path.join(ROOT, p))) return p.replace(/\\/g, '/');
  }
  // fallback không route-group
  const base2 = path.join('src', 'app', seg);
  for (const c of cands) {
    const p = path.join(base2, c);
    if (fs.existsSync(path.join(ROOT, p))) return p.replace(/\\/g, '/');
  }
  return null;
}

// Walk a directory returning all .ts/.tsx files (excluding node_modules)
function walkTs(dir) {
  const out = [];
  const abs = path.join(ROOT, dir);
  if (!fs.existsSync(abs)) return out;
  const stack = [abs];
  while (stack.length) {
    const cur = stack.pop();
    let ents;
    try { ents = fs.readdirSync(cur, { withFileTypes: true }); } catch { continue; }
    for (const ent of ents) {
      if (ent.name === 'node_modules' || ent.name === '.next') continue;
      const p = path.join(cur, ent.name);
      if (ent.isDirectory()) stack.push(p);
      else if (/\.(ts|tsx|mjs|mts)$/.test(ent.name)) {
        out.push(path.relative(ROOT, p).replace(/\\/g, '/'));
      }
    }
  }
  return out;
}

// Cho page id `/foo/bar`, tìm TẤT CẢ file thuộc page node (page.tsx + layout +
// _components/**) — R3 mapping maps mọi child file dưới dir về cùng page node.
function resolvePageFiles(pageId) {
  const seg = pageId === '/' ? '' : pageId.replace(/^\//, '');
  const cands = [
    path.join('src', 'app', '(dash)', seg),
    path.join('src', 'app', seg),
  ];
  const out = [];
  for (const base of cands) {
    if (fs.existsSync(path.join(ROOT, base))) {
      out.push(...walkTs(base));
    }
  }
  return out;
}

function findEvidenceForEdge(e) {
  // Xác định danh sách file candidate cho `from`
  let candidateFiles = [];
  if (e.fromType === 'page') candidateFiles = resolvePageFiles(e.from);
  else if (fs.existsSync(path.join(ROOT, e.from))) candidateFiles = [e.from];

  if (candidateFiles.length === 0) return [`${e.from}:1`];

  // Token grep phụ thuộc kind
  let tokens = [];
  if (e.kind === 'import') {
    if (e.toType === 'lib' || e.toType === 'component') {
      const base = path.basename(e.to, path.extname(e.to));
      const parts = e.to.split('/');
      tokens.push(base);
      if (parts.length >= 2) tokens.push(parts.slice(-2).join('/'));
      // Alias '@/lib/...' hoặc '@/components/...'
      if (e.to.startsWith('src/lib/')) {
        const stripped = e.to.slice('src/lib/'.length).replace(/\.(ts|tsx|mjs|mts)$/, '');
        tokens.push(`@/lib/${stripped}`);
        if (stripped.endsWith('/index')) tokens.push(`@/lib/${stripped.slice(0, -'/index'.length)}`);
      }
      if (e.to.startsWith('src/components/')) {
        const stripped = e.to.slice('src/components/'.length).replace(/\.(ts|tsx|mjs|mts)$/, '');
        tokens.push(`@/components/${stripped}`);
        if (stripped.endsWith('/index')) tokens.push(`@/components/${stripped.slice(0, -'/index'.length)}`);
      }
      // Relative form: từ dir của từng candidateFile → target
      //  (VD './discovery' cho `src/lib/crawlers/rewardful.ts` → `src/lib/crawlers/discovery/index.ts`)
      //  Token này ĐI KÈM candidateFile — sẽ tính lại trong vòng lặp bên dưới.
      // Nếu target là <dir>/index.ts ⇒ thêm basename của dir như token
      if (base === 'index' && parts.length >= 2) tokens.push(parts[parts.length - 2]);
    } else if (e.toType === 'page') {
      // Page self-loop hoặc page-cross-page: bằng chứng ở line có `import` với path
      //  relative hoặc alias. Không có mapping ngược từ page slug về file, vậy dùng
      //  cờ SELF_LOOP để cho phép guard nhận `import ` + `from '` như neo.
      tokens.push('__PAGE_IMPORT_SELF_LOOP__');
    } else {
      tokens.push(e.to);
    }
  } else if (e.kind === 'db') {
    const camel = e.to.charAt(0).toLowerCase() + e.to.slice(1);
    tokens.push(`prisma.${camel}`, `db.${camel}`, `.${camel}.`, `.${camel}(`, e.to);
  } else if (e.kind === 'http') {
    tokens.push(e.to);
    const seg = e.to.split('/').filter(Boolean).pop();
    if (seg) tokens.push(seg);
  } else {
    tokens.push(e.to);
  }

  // Ưu tiên file gần nhất (page.tsx trước, rồi layout, rồi _components)
  candidateFiles.sort((a, b) => {
    const rank = (f) => {
      if (f.endsWith('/page.tsx') || f.endsWith('/page.ts')) return 0;
      if (f.endsWith('/layout.tsx') || f.endsWith('/layout.ts')) return 1;
      return 2;
    };
    return rank(a) - rank(b);
  });

  const isPageSelfLoop = tokens.includes('__PAGE_IMPORT_SELF_LOOP__');
  const importLineRe = /^\s*import\b[^;]*from\s+['"]/;

  // Tính relative form cho mỗi candidateFile → target (import edges)
  function relativeTokens(f) {
    if (e.kind !== 'import') return [];
    if (e.toType !== 'lib' && e.toType !== 'component') return [];
    const rel = path.relative(path.dirname(f), e.to).replace(/\\/g, '/');
    let noExt = rel.replace(/\.(ts|tsx|mjs|mts)$/, '');
    const out = [];
    if (!noExt.startsWith('.')) noExt = './' + noExt;
    // CẤM emit token quá generic ('.', './') — line 1 comment thường có nhiều dấu
    if (noExt.length > 3) out.push(noExt);
    if (noExt.endsWith('/index')) {
      const shorter = noExt.slice(0, -'/index'.length);
      if (shorter.length > 3) out.push(shorter);
    }
    return out;
  }

  for (const f of candidateFiles) {
    const txt = readFile(f);
    if (!txt) continue;
    const lines = txt.split(/\r?\n/);
    const relTokens = relativeTokens(f);
    for (let i = 0; i < lines.length; i++) {
      // Page self-loop / page-to-page import: khớp mọi dòng import
      if (isPageSelfLoop && importLineRe.test(lines[i])) return [`${f}:${i + 1}`];
      for (const t of [...tokens, ...relTokens]) {
        if (t === '__PAGE_IMPORT_SELF_LOOP__') continue;
        if (t && lines[i].includes(t)) return [`${f}:${i + 1}`];
      }
    }
  }
  // Không thấy — trả file đầu tiên line 1 (guard sẽ xử lý nếu file thật)
  return [`${candidateFiles[0]}:1`];
}

// CLASSIFY — thứ tự §3 (LẬU → TRÁI LUẬT → NGÕ CỤT → ĐẮT → HỢP LỆ)
function classify(e) {
  const fromDom = domainOf(e.from, e.fromType);
  const toDom = domainOf(e.to, e.toType);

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
    !hasDomainEntry(e.to, e.toType) &&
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
  else if (hasDomainEntry(e.to, e.toType)) reason = `cross-domain import qua cửa vào miền \`${toDom}\``;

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
  const evidence = findEvidenceForEdge(e);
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
