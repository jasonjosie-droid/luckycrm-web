// K14 classifier · core dùng chung cho k14-classify-{b,c} (và ai kế thừa).
// §K14-EVIDENCE V5-refactor · MASTER phán Q1(a): "cùng hình dạng, KHÔNG chép
// thân". Ba script chỉ giữ danh sách miền + filter + main; classify, resolve,
// evidence resolver, LAU writer, dedupe, stats — nằm ở đây.
//
// 🟥 Sinh lại phải Y HỆT bit-for-bit bản trước refactor. Khác một dòng = đổi
// hành vi, worker DỪNG.
//
// D263: gate C4_DAT bằng domainFolderHasManyFiles (file trần / dir 1-file
// không phải ứng viên).
// D264: verify NGUỒN THẬT (strip comment qua needleInCode) trước khi bắn
// trai-luat.
// D153 · Plan A': dedupe tất định theo edgeId trước khi ghi.
//
// Ghi chú về k14a (từ khối ⑤ §K14-A-MERGE · 2026-08-27): a nay ĐI QUA core
// như b/c, khác biệt hành vi được khai bằng RULE PACK dữ liệu sống TRONG
// k14-classify-a.mjs (MASTER duyệt Q2 · D267 GIỮ HÀNH VI A, không "sửa cho
// đúng hơn"). Nghiệm thu 0-delta bit-for-bit trên 3 NDJSON + 3 LAU committed
// đóng vòng.

import { readFileSync, writeFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { needleInCode, stripComments } from './strip-comments.mjs';

// ---------------- edgeDomainOf — mirror scripts/pandora-atlas.mjs:1014-1032 ----------------
// Tên riêng `edgeDomainOf` để KHÔNG dup với `function domainOf` trong
// scripts/pandora-atlas.mjs:1086 (atlas khai top-level cùng logic; muốn hợp
// nhất phải extract từ atlas — vượt scope §K14-EVIDENCE).
export function edgeDomainOf(id, type) {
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

// ---------------- hasDomainEntryV2 — dùng cho k14a ----------------
// k14a coi single-file target là own entry (parts.length === 3 → return true);
// k14b/c dùng bản không có clause đó (single-file target ⇒ không phải cửa vào
// vì D263 gate `domainFolderHasManyFiles`). Hai bản KHÁC ngữ nghĩa, không hợp
// nhất được vì k14a không có D263 gate — hợp nhất sẽ đổi phán K14_EDGES_a.
export function hasDomainEntryV2(ROOT, target, targetType) {
  if (targetType !== 'lib' && targetType !== 'component') return true;
  const parts = target.split('/');
  if (parts.length < 3) return true;
  if (parts.length === 3) return true; // single-file lib IS its own entry
  const dir = parts.slice(0, 3).join('/');
  const bases = ['index.ts', 'index.tsx', 'client.ts', 'client.tsx'];
  return bases.some((b) => existsSync(join(ROOT, dir, b)));
}

// ---------------- Rule packs ----------------
export const TRAI_LUAT_RULES = {
  LIB_KNOWS_SLUG:   'R-lib-no-slug@2026-08-19',
  ROUTE_IMPORT_CROSS_COMPONENTS: 'R-route-no-cross-components@2026-08-19',
  LIB_HARDCODES_ENDPOINT:        'R-lib-no-hardcoded-endpoint@2026-08-19',
  LIB_IMPORTS_ROUTE_LAYER:       'R-lib-no-import-from-app@2026-08-19',
};

// ---------------- Path predicates ----------------
export function isLibFromRoute(fromPath) { return fromPath.startsWith('src/lib/'); }
export function isRouteFile(p) { return p.startsWith('src/app/'); }
export function routeGroupSegAfterApp(p) {
  const parts = p.split('/');
  if (parts[0] !== 'src' || parts[1] !== 'app') return null;
  return parts.slice(2);
}

// ---------------- fileLine ----------------
export function fileLine(file, line) { return `${file}:${line}`; }

// ---------------- readNdjson util ----------------
export function readNdjson(path) {
  return readFileSync(path, 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0)
    .map((l) => JSON.parse(l));
}

// ---------------- Core factory: dựng bộ helper phụ thuộc ROOT ----------------
// ROOT phải là absolute đường dẫn lucky-crm/.
export function makeCore(ROOT) {
  // ---- domainFolderHasManyFiles (D263) ----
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
        // .sort() — deterministic cross-platform (Windows readdir ≠ Linux).
        // Lần thứ hai của bệnh này (EXECUTOR_PROMPTS.md:6416 K14-s1 hotfix).
        const files = readdirSync(abs).sort().filter((n) => /\.(ts|tsx|js|jsx|mjs)$/.test(n));
        manyFiles = files.length > 1;
      }
    } catch { manyFiles = false; }
    _domainFileCountCache.set(dir, manyFiles);
    return manyFiles;
  }

  // ---- hasDomainEntry ----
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

  // ---- readSrc + cache (D264) ----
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

  // ---- Resolver: api-id → route.ts file ----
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

  // ---- Resolver: page-id → page.tsx file ----
  function pageFileFromId(pageId) {
    // §K14-EVIDENCE V5+ · atlas dùng `/page.tsx` làm pageId cho page ROOT
    // (`src/app/page.tsx`), không phải subdir. Handle case này trước để
    // evidence không rơi vào `/page.tsx:1` fallback (file không tồn tại).
    if (pageId === '/page.tsx' || pageId === 'page.tsx') {
      const root = 'src/app/page.tsx';
      if (existsSync(join(ROOT, root))) return root;
    }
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

  // ---- Walk co-located files ----
  function listCoLocated(dirRel, maxFiles = 40) {
    const abs = join(ROOT, dirRel);
    if (!existsSync(abs)) return [];
    const out = [];
    const seen = new Set();
    function walk(cur) {
      if (out.length >= maxFiles) return;
      let items;
      // .sort() — deterministic cross-platform (Windows readdir ≠ Linux).
      try { items = readdirSync(cur).sort(); } catch { return; }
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

  // ---- routeFileSet — §K14-UNRESOLVED (28/08) ----
  // ÁNH-XẠ-NGƯỢC PHÉP CUỘN CỦA CHÍNH ATLAS: atlas cuộn mọi file co-located của
  // route thành node ảo `page` (đo 28/08: atlas-edges.ndjson 0 cạnh `_components`
  // trong `to`; pages[] chỉ page.tsx). MASTER phán 28/08 (EXECUTOR_PROMPTS.md:16458):
  // gốc = dirname(pageFileFromId(pageId)) đọc từ atlas; đệ quy CHỈ trong thư mục
  // đó; bộ đuôi khớp scanner (.tsx/.ts/.mjs); sort tất định (Windows readdir ≠
  // Linux ⇒ .sort() bắt buộc). Đây KHÔNG phải walk-đoán mà vế ① phán 26/08 cấm
  // (vế ① cấm evidence rơi sang file TÌNH CỜ không ranh giới; đây là ranh giới
  // atlas-khai).
  const _routeFileSetCache = new Map();
  function routeFileSet(pageId) {
    if (_routeFileSetCache.has(pageId)) return _routeFileSetCache.get(pageId);
    const pf = pageFileFromId(pageId);
    if (!pf) { _routeFileSetCache.set(pageId, { rootFile: null, files: [] }); return _routeFileSetCache.get(pageId); }
    const parts = pf.split('/');
    parts.pop(); // bỏ page.tsx
    const dirRel = parts.join('/');
    // §K14-UNRESOLVED (28/08) · SAFEGUARD ranh giới: root page (dirRel='src/app')
    // sẽ walk hàng nghìn file khác route ⇒ trở thành "walk-đoán" vế ① cấm. Skip:
    // root page (`src/app/page.tsx`) thân CHỈ là nó, không có route tree con.
    // 2 ca `/page.tsx → *` (đo 28/08 tại f19e245) chấp nhận `unresolved:` phí §8.7.
    if (dirRel === 'src/app') {
      const out = { rootFile: pf, files: [] };
      _routeFileSetCache.set(pageId, out);
      return out;
    }
    const files = listCoLocated(dirRel, 128);
    // sort path tất định (defense-in-depth — listCoLocated đã .sort() nhưng
    // depth-first hợp thành có thể phá tất định).
    files.sort();
    const rootFile = pf;
    const out = { rootFile, files };
    _routeFileSetCache.set(pageId, out);
    return out;
  }

  // ---- EvidenceCache ----
  class EvidenceCache {
    constructor() {
      this.pageFileMap = new Map();
      this.apiFileMap = new Map();
      // §K14-UNRESOLVED (28/08) · multi-match log — accumulator cho ship report.
      // Push {edgeId, matches:[{file,line},...], chosen:{file,line}} khi resolver
      // bounded walk route tree tìm được ≥2 file match. Runner in ra STDOUT +
      // ghi list vào ship report. KHÔNG thêm field vào ndjson (schema đóng · phán
      // MASTER 28/08).
      this.multiMatchLog = [];
      // §K14-UNRESOLVED (28/08) · resolvedByTree — đếm ca bounded walk giải được
      // (multi=1 hoặc single) để logStats in phân bố.
      this.resolvedByTreeCount = 0;
    }
    // §K14-EVIDENCE FIX-1 · trả `null` khi không phân giải được from-file.
    // KHÔNG rơi về `fromId` thô — resolver sẽ khai `unresolved:${fromId}`
    // thay vì đoán sang file khác (vế 1 · MASTER phán 26/08).
    fromFile(fromId, fromType) {
      if (fromType === 'lib' || fromType === 'component' || fromType === 'script') {
        return existsSync(join(ROOT, fromId)) ? fromId : null;
      }
      // §K14-UNRESOLVED · L8 vá hồi quy 28/08: middleware là fromType nhánh riêng.
      // Bug cũ: fromFile trước 28/08 không có nhánh này ⇒ fall-through null ⇒ mọi
      // cạnh from=middleware ĐEM evidence `unresolved:src/middleware.ts` bịa (dù
      // file THẬT tồn tại). Sửa trong scope khối ⑥ (bug thuần, không nới luật).
      if (fromType === 'middleware') {
        return existsSync(join(ROOT, fromId)) ? fromId : null;
      }
      if (fromType === 'page') {
        if (this.pageFileMap.has(fromId)) return this.pageFileMap.get(fromId);
        const f = pageFileFromId(fromId);
        this.pageFileMap.set(fromId, f);
        return f;
      }
      if (fromType === 'api') {
        if (this.apiFileMap.has(fromId)) return this.apiFileMap.get(fromId);
        const f = apiRouteFile(fromId);
        this.apiFileMap.set(fromId, f);
        return f;
      }
      return null;
    }
    tokenFor(to, toType) {
      if (toType === 'model') return to;
      if (toType === 'api') {
        const parts = to.split('/').filter(Boolean);
        return parts[parts.length - 1] || to;
      }
      const parts = to.split('/');
      const last = parts[parts.length - 1] || to;
      const noExt = last.replace(/\.(tsx?|mjs|mts|jsx?)$/, '');
      // §K14-EVIDENCE FIX-2 · `xxx/index.ts` collision: 'index' match hàng loạt
      // `startIndex`/`endIndex`/`this.index`. Dùng parent dir làm token cho barrel
      // import (khớp k14a `if (base==='index') push(parts[parts.length-2])` cũ).
      if (noExt === 'index' && parts.length >= 2) return parts[parts.length - 2];
      return noExt;
    }
    line() { return 1; }
  }

  // ---- resolveEvidence ----
  // §K14-EVIDENCE FIX-1 (MASTER phán 26/08 · main đỏ CI):
  //   ① CẤM rơi sang file khác — không phân giải được ⇒ `unresolved:<fromId>`.
  //   ② Strip comment TRƯỚC khi khớp — dùng lại `stripComments` (D264 · RULE-3).
  //   ③ Chỉ search trong CHÍNH from-file. Bỏ toàn bộ co-located walk (đoán
  //      sang sibling là bệnh cũ, evidence trỏ file lạ tình cờ có token).
  //   ④ Không match trong from-file ⇒ trả `${file}:1` (ở lại file gốc, không
  //      rơi khác). Validator FILE (D176) bắt trùng file; validator TOKEN kiểm
  //      window ±2 dòng.
  function resolveEvidence(edge, cache) {
    const file = cache.fromFile(edge.from, edge.fromType);
    if (!file) return `unresolved:${edge.from}`;
    const abs = join(ROOT, file);
    if (!existsSync(abs)) return `unresolved:${edge.from}`;

    const token = cache.tokenFor(edge.to, edge.toType);
    // HTTP CHỈ dùng URL FULL — bỏ token vì `scan` (last segment) collision với
    // 'metaspy.ads-scanner' trong string literal (không phải comment nên strip
    // không xoá). Không match URL ⇒ trả `unresolved:` (không đoán).
    const tries = edge.kind === 'http' ? [edge.to] : [token, edge.to];
    if (edge.toType === 'model') tries.push(token.charAt(0).toLowerCase() + token.slice(1));

    let src;
    try {
      // ② strip comment: giữ newline (stripComments design) ⇒ line index khớp file gốc.
      src = stripComments(readFileSync(abs, 'utf8')).split(/\r?\n/);
    } catch { return `${file}:1`; }

    const _find = (list) => {
      for (const t of list) {
        let idx = src.findIndex((l) => l.includes(t));
        if (idx >= 0) return idx;
        const tl = t.toLowerCase();
        idx = src.findIndex((l) => l.toLowerCase().includes(tl));
        if (idx >= 0) return idx;
      }
      return -1;
    };
    // HTTP: vòng STRICT chỉ URL FULL (chống collision token).
    if (edge.kind === 'http') {
      const strictIdx = _find([edge.to]);
      if (strictIdx >= 0) return `${file}:${strictIdx + 1}`;
    }
    // Fallback: tries đầy đủ trong from-file.
    const idx = _find(tries);
    if (idx >= 0) return `${file}:${idx + 1}`;

    // §K14-UNRESOLVED (MASTER phán 28/08 · EXECUTOR_PROMPTS.md:16458) — mở rộng
    // ⑥ khối D267: fromType=page KHÔNG match trong page.tsx ⇒ thử bounded walk
    // ROUTE TREE (dirname(from-file) đọc từ atlas · sort tất định · bộ đuôi
    // khớp scanner). ĐÂY LÀ ÁNH-XẠ-NGƯỢC PHÉP CUỘN ATLAS — cạnh atlas gán về
    // page node đại diện cho THÂN route folder; walk NGƯỢC về thân là dùng
    // đúng thông tin atlas đã gộp, KHÔNG phải walk-đoán vế ① cấm (vế ① cấm
    // rơi sang file TÌNH CỜ ngoài ranh giới — đây trong ranh giới atlas-khai).
    // Luật chọn khi ≥2 file match (phán 28/08): TIEBREAK sort-first tất định,
    // log qua cache.multiMatchLog (KHÔNG thêm field vào ndjson — schema đóng).
    if (edge.fromType === 'page') {
      const rfs = routeFileSet(edge.from);
      const matches = [];
      for (const rf of rfs.files) {
        if (rf === rfs.rootFile) continue; // đã search rồi trong vòng trên
        let rSrc;
        try { rSrc = stripComments(readFileSync(join(ROOT, rf), 'utf8')).split(/\r?\n/); } catch { continue; }
        let hit = -1;
        // §K14-UNRESOLVED (28/08) · BOUNDED WALK CHỈ CASE-SENSITIVE.
        // Bệnh nền: case-insensitive fallback trong vòng in-file cũ an toàn vì
        // scope hẹp; bounded walk phạm vi 100+ file mỗi route ⇒ `User` (model
        // PascalCase) sẽ match `useRouter`/`useState` (`.toLowerCase()` chứa
        // 'user'). Đo 28/08: /affiliate-offers/[id] → User bắn nhầm vào
        // AssignEmployeeButton.tsx:15 (`import { useRouter } from 'next/navigation'`)
        // — SAI. `tries` đã có PascalCase model + camelCase (`db|prisma.<x>`),
        // đủ độ phủ mà không đẻ false-match.
        if (edge.kind === 'http') {
          hit = rSrc.findIndex((l) => l.includes(edge.to));
        } else {
          for (const t of tries) {
            const i2 = rSrc.findIndex((l) => l.includes(t));
            if (i2 >= 0) { hit = i2; break; }
          }
        }
        if (hit >= 0) matches.push({ file: rf, line: hit + 1 });
      }
      if (matches.length > 0) {
        const chosen = matches[0]; // sort-first tất định
        if (matches.length >= 2) {
          cache.multiMatchLog.push({ edgeId: `${edge.from}|${edge.kind}|${edge.to}`, matches, chosen });
        }
        cache.resolvedByTreeCount++;
        return `${chosen.file}:${chosen.line}`;
      }
    }

    // KHÔNG match trong from-file (và không giải được qua route tree) ⇒ evidence
    // CHƯA phân giải được token. Trả `unresolved:` khai explicit thay `${file}:1`
    // bịa line không có gì (validator sẽ dương giả).
    return `unresolved:${edge.from}`;
  }

  // ---- classify (thân chung k14b+k14c sau D263+D264) ----
  function classify(edge, evidenceCache, doorsByNode) {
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
      const fromDom = edgeDomainOf(from, fromType);
      const toDom = edgeDomainOf(to, toType);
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
      const fromDom = edgeDomainOf(from, fromType);
      const toDom = edgeDomainOf(to, toType);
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

  return {
    domainFolderHasManyFiles,
    hasDomainEntry,
    readSrc,
    apiRouteFile,
    pageFileFromId,
    listCoLocated,
    EvidenceCache,
    resolveEvidence,
    classify,
  };
}

// ---------------- Rule-pack adapter · MASTER Q2 duyệt 27/08 ----------------
// Khối §K14-A-MERGE: k14-classify-a.mjs khai RULE PACK dữ liệu (bảng thuần
// ưu tiên; hàm chỉ khi matcher không khai nổi bằng data — vd regex extract
// group, downgrade condition, hasDomainEntryV2 gate). Adapter chạy pack:
//   1. LAU candidate flag (§3.2 D189: máy CHỈ flag, KHÔNG verdict)
//   2. TRÁI LUẬT — first-match wins
//   3. ĐẮT — first-match wins, cộng downgrade→hop-le tuỳ chọn (sổ miễn trừ)
//   4. HỢP LỆ — pack.hopLeReason builder (nếu không có → reason cứng)
//
// Adapter KHÔNG mang chữ "rổ A" — nó nhận pack qua config, pack sống ngoài
// (điều kiện Q2). B/c KHÔNG truyền rulePack ⇒ vẫn dùng core.classify cứng ⇒
// 0-delta cho b/c.
function _predicateMatch(edge, pred) {
  for (const key of Object.keys(pred)) {
    const want = pred[key];
    const got = edge[key];
    if (Array.isArray(want)) {
      if (!want.includes(got)) return false;
    } else if (want !== got) {
      return false;
    }
  }
  return true;
}
function _ruleMatch(rule, edge, ctx) {
  if (typeof rule.match === 'function') return rule.match(edge, ctx);
  return _predicateMatch(edge, rule.match) ? {} : null;
}
function _resolveReason(reason, edge, ctx) {
  return typeof reason === 'function' ? reason(edge, ctx) : reason;
}

export function classifyWithRulePack(edge, doorsByNode, pack, ctxHelpers) {
  const { from, fromType, to, toType, kind } = edge;
  const edgeId = `${from}|${kind}|${to}`;
  const fromDom = edgeDomainOf(from, fromType);
  const toDom = edgeDomainOf(to, toType);
  const ctx = { fromDom, toDom, ...ctxHelpers };

  // ①  LẬU CANDIDATE — chỉ FLAG (§3.2 D189)
  let lauCandidate = false;
  if (pack.lauCandidate) {
    const door = doorsByNode.get(to);
    if (pack.lauCandidate.match(edge, door, ctx)) lauCandidate = true;
  }

  // ②  TRÁI LUẬT
  for (const rule of pack.traiLuatRules || []) {
    const m = _ruleMatch(rule, edge, ctx);
    if (m) {
      const mCtx = m === true ? {} : (typeof m === 'object' ? m : {});
      const reason = _resolveReason(rule.reason, edge, { ...ctx, ...mCtx });
      return {
        edgeId, from, fromType, to, toType, kind,
        verdict: 'trai-luat', reason, ruleRef: rule.id, lauCandidate,
      };
    }
  }

  // ③  ĐẮT
  for (const rule of pack.datRules || []) {
    const m = _ruleMatch(rule, edge, ctx);
    if (m) {
      const mCtx = m === true ? {} : (typeof m === 'object' ? m : {});
      const rCtx = { ...ctx, ...mCtx };
      if (rule.downgrade) {
        const dg = rule.downgrade(edge, rCtx);
        if (dg) {
          return {
            edgeId, from, fromType, to, toType, kind,
            verdict: dg.verdict, reason: dg.reason, lauCandidate,
          };
        }
      }
      const reason = _resolveReason(rule.reason, edge, rCtx);
      return {
        edgeId, from, fromType, to, toType, kind,
        verdict: 'dat', reason, lauCandidate,
      };
    }
  }

  // ④  HỢP LỆ
  const reason = pack.hopLeReason
    ? pack.hopLeReason(edge, ctx)
    : `${kind} same-flow — mặc định lành (không match mẫu §5/§6/§3.2)`;
  return {
    edgeId, from, fromType, to, toType, kind,
    verdict: 'hop-le', reason, lauCandidate,
  };
}

// ---------------- buildPaths — path constants cho 3 caller ----------------
// Loại 5 dup-symbol path const (OUT_DIR/EDGES_NDJSON/DOORS_NDJSON/OUT_EDGES/
// OUT_LAU) khi 3 caller inline spread `...buildPaths(ROOT, kind)` vào
// runClassifier config thay khai top-level.
export function buildPaths(ROOT, kind) {
  const outDir = process.env.K14_OUT_DIR || join(ROOT, 'plans/20260814-kien-toan-lkcrm');
  return {
    edgesNdjsonPath: join(ROOT, 'src/lib/pandora/atlas-edges.ndjson'),
    doorsNdjsonPath: join(ROOT, 'plans/20260814-kien-toan-lkcrm/K14_DOORS_VERDICTS.ndjson'),
    outEdges: join(outDir, `K14_EDGES_${kind}.ndjson`),
    outLau:   join(outDir, `K14_LAU_${kind}.md`),
  };
}

// ---------------- logStats — in stats sau khi runClassifier xong ----------------
// Trả 3 script chỉ còn 1 dòng gọi thay vì 12-13 dòng console.log chép nhau.
export function logStats(result, opts) {
  const { scopedLabelSuffix, showDedupe, lauFilename } = opts;
  const label = opts.label || result.label;
  const headLabel = opts.headLabel || result.headLabel;
  const outEdges = opts.outEdges || result.outEdges;
  const outLau = opts.outLau || result.outLau;
  console.log(`${label} classify — ${headLabel}`);
  console.log(`  Total atlas edges: ${result.allEdges.length}`);
  console.log(`  ${label} edges (non-boundary): ${result.scopedEdges.length}${scopedLabelSuffix ? '   ' + scopedLabelSuffix : ''}`);
  if (showDedupe) console.log(`  After dedupe:      ${result.dedupedResults.length}`);
  console.log(`  Distribution:`);
  const distToUse = showDedupe ? result.distDeduped : result.dist;
  for (const k of ['lau', 'trai-luat', 'ngo-cut', 'dat', 'hop-le']) {
    console.log(`    ${k.padEnd(12)}: ${distToUse[k] || 0}`);
  }
  console.log(`  Lau candidates (in ${lauFilename}, NDJSON verdict='dat'): ${result.lauCandidates.length}`);
  console.log(`  Pilot 50 first edges: avg ${result.pilotAvgSec}s/edge`);
  console.log(`  Elapsed total: ${(result.elapsedMs / 1000).toFixed(2)}s`);
  console.log(`  Wrote: ${outEdges}`);
  console.log(`  Wrote: ${outLau}`);
}

// ---------------- Pipeline chung ----------------
// Ba script gọi runClassifier với { ROOT, label, edgesNdjsonPath, doorsNdjsonPath,
// outEdges, outLau, lauTitle, scopeLabel, filterEdge, headLabel }.
export function runClassifier(cfg) {
  const {
    ROOT, label, edgesNdjsonPath, doorsNdjsonPath,
    outEdges, outLau, lauTitle, scopeLabel, scopeMemberDesc,
    filterEdge, headLabel,
    // Hook mở rộng cho §K14-A-MERGE (MASTER Q1+Q2 duyệt 27/08 · D267 GIỮ HÀNH VI A):
    //   rulePack        — nếu truyền, dùng classifyWithRulePack thay core.classify
    //   onLauEmit       — nếu truyền, gọi (lauCandidates, doorsByNode) thay markdown writer
    //   suppressLauFile — nếu true, KHÔNG viết outLau (bảo vệ K14_LAU_a.md bản 19/08 đông cứng)
    rulePack, onLauEmit, suppressLauFile,
  } = cfg;

  const core = makeCore(ROOT);

  const allEdges = readNdjson(edgesNdjsonPath);
  const doorsList = readNdjson(doorsNdjsonPath);
  const doorsByNode = new Map();
  for (const d of doorsList) doorsByNode.set(d.node, d);

  // Filter
  const scopedEdges = [];
  for (const e of allEdges) {
    if (!filterEdge(e, edgeDomainOf)) continue;
    scopedEdges.push(e);
  }

  // Classify
  const t0 = Date.now();
  const cache = new core.EvidenceCache();
  const results = [];
  const pilotTimes = [];
  const ctxHelpers = rulePack
    ? { hasDomainEntryV2: (target, targetType) => hasDomainEntryV2(ROOT, target, targetType) }
    : null;
  for (let i = 0; i < scopedEdges.length; i++) {
    const e = scopedEdges[i];
    const tStart = Date.now();
    let rec;
    if (rulePack) {
      rec = classifyWithRulePack(e, doorsByNode, rulePack, ctxHelpers);
    } else {
      const evCache = { line: () => 1 };
      rec = core.classify(e, evCache, doorsByNode);
    }
    rec.evidence = [core.resolveEvidence(e, cache)];
    results.push(rec);
    if (i < 50) pilotTimes.push(Date.now() - tStart);
  }

  // Dedupe (D153 · Plan A')
  const _seenEdgeIds = new Set();
  const dedupedResults = [];
  for (const r of results) {
    if (_seenEdgeIds.has(r.edgeId)) continue;
    _seenEdgeIds.add(r.edgeId);
    dedupedResults.push(r);
  }
  const _dupeCount = results.length - dedupedResults.length;
  if (_dupeCount > 0) console.log(`  Dedupe: ${results.length} → ${dedupedResults.length} (loại ${_dupeCount} trùng edgeId)`);

  // Write NDJSON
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
  writeFileSync(outEdges, lines.join('\n') + '\n', 'utf8');

  // LAU candidates — rule pack tự khai matcher qua cờ rec.lauCandidate.
  // Nếu không có rulePack ⇒ filter mặc định (b/c) HTTP→api tới helper-under-labeled.
  const lauCandidates = (rulePack && rulePack.lauCandidate)
    ? results.filter((r) => r.lauCandidate)
    : results.filter((r) => {
        if (r.kind !== 'http' || r.toType !== 'api') return false;
        const d = doorsByNode.get(r.to);
        return d && d.verdict === 'helper-under-labeled';
      });

  // Hook onLauEmit — a truyền để in stdout JSON theo format riêng (khối §K14-A-MERGE Q1)
  if (onLauEmit) onLauEmit(lauCandidates, doorsByNode);

  const dedupedByTo = new Map();
  for (const r of lauCandidates) {
    if (!dedupedByTo.has(r.to)) dedupedByTo.set(r.to, []);
    dedupedByTo.get(r.to).push(r);
  }

  const lauMd = [];
  lauMd.push(lauTitle);
  lauMd.push('');
  lauMd.push(`- ${scopeLabel} · ${scopedEdges.length} cạnh scan (kind ≠ boundary)`);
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
      lauMd.push(`- **Số cạnh chỉ vào cửa này (rổ ${label}):** ${entries.length}`);
      lauMd.push(`- **Nguồn (mẫu):**`);
      for (const r of entries.slice(0, 5)) lauMd.push(`  - \`${r.from}\` (${r.fromType}) → \`${to}\` — ${r.evidence[0]}`);
      if (entries.length > 5) lauMd.push(`  - _… + ${entries.length - 5} cạnh nữa_`);
      lauMd.push('');
      lauMd.push('- **Hậu quả cụ thể nếu bị khai thác (§3.2):**');
      lauMd.push(`  - Nếu cửa \`${to}\` là 1 trong 6 lỗ THẬT (K14-doors) mà không gác đủ ${JSON.stringify(door.expectedLocks || [])} ⇒ caller trong ${scopeMemberDesc} có thể gọi thẳng, bỏ qua kiểm role/ws đáng lẽ. Trường hợp xấu nhất: rò rỉ dữ liệu workspace khác, hoặc leo thang từ STAFF sang FOUNDER/SYSTEM.`);
      lauMd.push(`  - Nếu cửa là scanner-nợ (70/76) ⇒ 0 ảnh hưởng runtime; K14z bump \`HELPER_LOCKS\` là đủ.`);
      lauMd.push('');
      lauMd.push('- **Cần MASTER triage — ba lối ra §3.2:**');
      lauMd.push('  - (a) mở hotfix K14-hf-<x>: bổ sung helper cưỡng chế cho cửa');
      lauMd.push('  - (b) ghi vào sổ miễn trừ §2.4 (kèm D-number)');
      lauMd.push('  - (c) hạ cấp: cập nhật `HELPER_LOCKS` scanner (K14z)');
      lauMd.push('');
    }
  }

  // suppressLauFile — a bật để bảo vệ K14_LAU_a.md bản 19/08 đông cứng (LAU sink stdout riêng)
  if (!suppressLauFile) writeFileSync(outLau, lauMd.join('\n'), 'utf8');

  // Stats
  const dist = {};
  for (const r of results) dist[r.verdict] = (dist[r.verdict] || 0) + 1;
  const distDeduped = {};
  for (const r of dedupedResults) distDeduped[r.verdict] = (distDeduped[r.verdict] || 0) + 1;
  const elapsedMs = Date.now() - t0;
  const pilotTotalMs = pilotTimes.reduce((a, b) => a + b, 0);
  const pilotCount = pilotTimes.length;
  const pilotAvgSec = pilotCount ? (pilotTotalMs / pilotCount / 1000).toFixed(4) : 0;

  return {
    allEdges, scopedEdges, results, dedupedResults, dist, distDeduped,
    lauCandidates, elapsedMs, pilotAvgSec, pilotTotalMs, pilotCount,
    headLabel, label,
    outEdges, outLau, // để logStats không cần opts.outEdges/outLau
  };
}
